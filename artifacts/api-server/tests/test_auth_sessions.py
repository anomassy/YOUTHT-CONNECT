import os
import sys
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
with patch.dict(os.environ, {"DATABASE_URL": "oracle://", "AUTH_PROVIDER": "clerk"}):
    from fastapi import HTTPException
    from fastapi.security import HTTPAuthorizationCredentials
    from server import auth


@contextmanager
def cursor_scope(cursor):
    yield cursor


class PersistentAuthSessionTests(unittest.TestCase):
    def test_signing_creates_a_revocable_session_without_a_fixed_expiry(self):
        cursor = Mock()
        with (
            patch.object(auth, "JWT_SECRET", "test-secret-with-at-least-32-bytes"),
            patch("server.database.db_cursor", side_effect=lambda commit=False: cursor_scope(cursor)),
        ):
            token = auth.sign_token(42)
            payload = auth.verify_token_payload(token)

        self.assertEqual(payload["userId"], 42)
        self.assertTrue(payload["sid"])
        self.assertNotIn("exp", payload)
        self.assertEqual(
            cursor.execute.call_args.args[1],
            (payload["sid"], 42, False),
        )

    def test_revoked_sessions_are_rejected(self):
        cursor = Mock()
        cursor.fetchone.return_value = None
        credentials = HTTPAuthorizationCredentials(
            scheme="Bearer",
            credentials="signed-token",
        )
        with (
            patch.object(
                auth,
                "verify_token_payload",
                return_value={"userId": 42, "isAdmin": False, "sid": "revoked"},
            ),
            patch.object(auth, "AUTH_PROVIDER", "local"),
            patch("server.database.db_cursor", side_effect=lambda commit=False: cursor_scope(cursor)),
        ):
            with self.assertRaises(HTTPException) as error:
                auth.require_auth(credentials)

        self.assertEqual(error.exception.status_code, 401)

    def test_logout_revokes_the_current_session(self):
        cursor = Mock()
        token = "signed-token"
        with (
            patch.object(
                auth,
                "verify_token_payload",
                return_value={"userId": 42, "isAdmin": False, "sid": "active"},
            ),
            patch("server.database.db_cursor", side_effect=lambda commit=False: cursor_scope(cursor)),
        ):
            auth.revoke_session(token)

        self.assertIn("UPDATE auth_sessions SET revoked_at = NOW()", cursor.execute.call_args.args[0])
        self.assertEqual(cursor.execute.call_args.args[1], ("active",))


if __name__ == "__main__":
    unittest.main()
