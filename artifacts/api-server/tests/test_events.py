import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
with patch.dict(os.environ, {"DATABASE_URL": "oracle://", "AUTH_PROVIDER": "clerk"}):
    from fastapi import HTTPException
    from fastapi.security import HTTPAuthorizationCredentials
    from server.auth import require_auth_or_admin
    from server.routes.events import CreateEventRequest, create_event, list_events


class EventRouteTests(unittest.TestCase):
    @patch("server.routes.events.db_cursor")
    def test_list_events_includes_rsvp_headcount(self, db_cursor):
        cursor = db_cursor.return_value.__enter__.return_value
        cursor.fetchall.side_effect = [
            [{
                "id": 8,
                "title": "Community retreat",
                "description": "",
                "location": "Youth centre",
                "starts_at": "2026-12-02T09:00:00",
                "ends_at": None,
                "time_unspecified": False,
                "details": "",
                "created_at": "2026-12-01T10:00:00",
            }],
            [{"event_id": 8}],
            [{"event_id": 8, "rsvp_count": 3}],
        ]

        result = list_events(user_id=42)

        self.assertTrue(result["events"][0]["isRsvped"])
        self.assertEqual(result["events"][0]["rsvpCount"], 3)

    @patch("server.routes.events.insert_returning")
    @patch("server.routes.events.db_cursor")
    def test_create_event_persists_optional_time_end_date_and_details(
        self, db_cursor, insert_returning,
    ):
        created_at = "2026-12-01T10:00:00"
        row = {
            "id": 8,
            "title": "Community retreat",
            "description": "A weekend together.",
            "location": "Youth centre",
            "starts_at": "2026-12-02T09:00:00-05:00",
            "ends_at": "2026-12-03T23:59:59",
            "time_unspecified": True,
            "details": "Bring a notebook.",
            "created_at": created_at,
        }
        insert_returning.return_value = row

        result = create_event(
            CreateEventRequest(
                title=" Community retreat ",
                description=" A weekend together. ",
                location=" Youth centre ",
                startsAt="2026-12-02T09:00:00-05:00",
                endsAt="2026-12-03T23:59:59",
                timeUnspecified=True,
                details=" Bring a notebook. ",
            ),
            user_id=0,
        )

        parameters = insert_returning.call_args.args[3]
        self.assertEqual(parameters[0], "Community retreat")
        self.assertEqual(parameters[4].date().isoformat(), "2026-12-03")
        self.assertTrue(parameters[5])
        self.assertEqual(parameters[6], "Bring a notebook.")
        self.assertEqual(result["event"]["endsAt"], row["ends_at"])
        self.assertTrue(result["event"]["timeUnspecified"])
        self.assertEqual(result["event"]["details"], "Bring a notebook.")
        db_cursor.assert_called_once_with(commit=True)

    @patch("server.routes.events.db_cursor")
    def test_create_event_rejects_end_date_not_after_start(self, db_cursor):
        with self.assertRaises(HTTPException) as error:
            create_event(
                CreateEventRequest(
                    title="Single-day event",
                    startsAt="2026-12-02T09:00:00",
                    endsAt="2026-12-02T23:59:59",
                ),
                user_id=0,
            )

        self.assertEqual(error.exception.status_code, 400)
        db_cursor.assert_not_called()

    def test_admin_token_is_accepted_for_authenticated_reads(self):
        credentials = HTTPAuthorizationCredentials(
            scheme="Bearer",
            credentials="signed-admin-token",
        )
        with patch(
            "server.auth.verify_token_payload",
            return_value={"userId": None, "isAdmin": True},
        ):
            self.assertEqual(require_auth_or_admin(credentials), 0)


if __name__ == "__main__":
    unittest.main()
