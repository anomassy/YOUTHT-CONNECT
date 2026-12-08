import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
with patch.dict(os.environ, {"DATABASE_URL": "oracle://", "AUTH_PROVIDER": "clerk"}):
    from fastapi import HTTPException
    from server.routes.chat import QuestionFollowUpRequest, add_question_followup


class QuestionFollowUpTests(unittest.TestCase):
    @patch("server.routes.chat.insert_returning")
    @patch("server.routes.chat.db_cursor")
    def test_owner_can_add_follow_up(self, db_cursor, insert_returning):
        cursor = db_cursor.return_value.__enter__.return_value
        cursor.fetchone.return_value = {"user_id": 42}
        insert_returning.return_value = {
            "id": 6,
            "user_id": 42,
            "content": "Could you explain that further?",
            "created_at": "2026-02-10T12:00:00",
        }

        result = add_question_followup(
            question_id=8,
            body=QuestionFollowUpRequest(content="  Could you explain that further?  "),
            user_id=42,
        )

        self.assertEqual(result["followup"]["content"], "Could you explain that further?")
        self.assertEqual(insert_returning.call_args.args[3], (8, 42, "Could you explain that further?"))

    @patch("server.routes.chat.insert_returning")
    @patch("server.routes.chat.db_cursor")
    def test_follow_up_is_private_to_question_owner(self, db_cursor, insert_returning):
        cursor = db_cursor.return_value.__enter__.return_value
        cursor.fetchone.return_value = {"user_id": 10}

        with self.assertRaises(HTTPException) as error:
            add_question_followup(
                question_id=8,
                body=QuestionFollowUpRequest(content="A follow-up"),
                user_id=42,
            )

        self.assertEqual(error.exception.status_code, 403)
        insert_returning.assert_not_called()


if __name__ == "__main__":
    unittest.main()
