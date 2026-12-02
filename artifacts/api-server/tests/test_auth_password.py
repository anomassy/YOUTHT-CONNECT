import os
import sys
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
with patch.dict(os.environ, {"DATABASE_URL": "oracle://", "AUTH_PROVIDER": "clerk"}):
    from fastapi import HTTPException
    from server.routes import auth as auth_routes


@contextmanager
def cursor_scope(cursor):
    yield cursor


class ChangePasswordTests(unittest.TestCase):
    def setUp(self):
        self.select_cursor = Mock()
        self.update_cursor = Mock()
        self.select_cursor.fetchone.return_value = {
            "password_hash": auth_routes._hash_password("current-password"),
        }
        self.db_cursor = patch.object(
            auth_routes,
            "db_cursor",
            side_effect=lambda commit=False: cursor_scope(
                self.update_cursor if commit else self.select_cursor
            ),
        )
        self.db_cursor.start()
        self.auth_provider = patch.object(auth_routes, "AUTH_PROVIDER", "local")
        self.auth_provider.start()

    def tearDown(self):
        self.db_cursor.stop()
        self.auth_provider.stop()

    def test_password_change_verifies_current_password_and_saves_new_hash(self):
        response = auth_routes.change_password(
            auth_routes.ChangePasswordRequest(
                currentPassword="current-password",
                newPassword="updated-password",
            ),
            user_id=42,
        )

        self.assertEqual(response["message"], "Password updated successfully.")
        stored_hash = self.update_cursor.execute.call_args.args[1][0]
        self.assertTrue(auth_routes._verify_password("updated-password", stored_hash))
        self.assertEqual(
            self.update_cursor.execute.call_args.args[1],
            (stored_hash, 42),
        )

    def test_password_change_rejects_an_incorrect_current_password(self):
        with self.assertRaises(HTTPException) as error:
            auth_routes.change_password(
                auth_routes.ChangePasswordRequest(
                    currentPassword="wrong-password",
                    newPassword="updated-password",
                ),
                user_id=42,
            )

        self.assertEqual(error.exception.status_code, 400)
        self.update_cursor.execute.assert_not_called()


class UpdateProfileTests(unittest.TestCase):
    def setUp(self):
        self.select_cursor = Mock()
        self.update_cursor = Mock()
        self.select_cursor.fetchone.return_value = None
        self.update_cursor.fetchone.return_value = {
            "id": 42,
            "first_name": "Ari",
            "last_name": "Example",
            "username": "new_member",
            "email": "ari@example.com",
            "bio": "Hello there",
            "created_at": "2026-01-01",
            "avatar_path": "",
        }
        self.db_cursor = patch.object(
            auth_routes,
            "db_cursor",
            side_effect=lambda commit=False: cursor_scope(
                self.update_cursor if commit else self.select_cursor
            ),
        )
        self.db_cursor.start()

    def tearDown(self):
        self.db_cursor.stop()

    def test_profile_update_normalizes_username_and_trims_about(self):
        response = auth_routes.update_me(
            auth_routes.UpdateProfileRequest(
                username=" New_Member ",
                bio=" Hello there ",
            ),
            user_id=42,
        )

        self.assertEqual(response["user"]["username"], "new_member")
        self.assertEqual(response["user"]["bio"], "Hello there")
        self.assertEqual(
            self.update_cursor.execute.call_args_list[0].args[1],
            ("Hello there", "new_member", 42),
        )

    def test_profile_update_rejects_invalid_username(self):
        with self.assertRaises(HTTPException) as error:
            auth_routes.update_me(
                auth_routes.UpdateProfileRequest(username="ab"),
                user_id=42,
            )

        self.assertEqual(error.exception.status_code, 400)
        self.update_cursor.execute.assert_not_called()

    def test_profile_update_rejects_username_owned_by_another_user(self):
        self.select_cursor.fetchone.return_value = {"id": 7}
        with self.assertRaises(HTTPException) as error:
            auth_routes.update_me(
                auth_routes.UpdateProfileRequest(username="taken_name"),
                user_id=42,
            )

        self.assertEqual(error.exception.status_code, 409)
        self.update_cursor.execute.assert_not_called()


if __name__ == "__main__":
    unittest.main()
