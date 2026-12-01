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


if __name__ == "__main__":
    unittest.main()
