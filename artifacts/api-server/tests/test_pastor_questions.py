import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
with patch.dict(os.environ, {"DATABASE_URL": "oracle://", "AUTH_PROVIDER": "clerk"}):
    from fastapi import HTTPException
    from server.routes.chat import SubmitQuestionRequest, submit_question


class PastorQuestionTests(unittest.TestCase):
    @patch("server.routes.chat.insert_returning")
    @patch("server.routes.chat.db_cursor")
    def test_submit_question_saves_a_valid_topic(self, db_cursor, insert_returning):
        insert_returning.return_value = {
            "id": 12,
            "user_id": 42,
            "ticket_code": "YC-1234",
            "content": "How can I handle this?",
            "topic": "Mental Wellbeing",
            "answer": None,
            "created_at": "2026-12-01",
            "answered_at": None,
        }

        result = submit_question(
            SubmitQuestionRequest(content=" How can I handle this? ", topic="Mental Wellbeing"),
            user_id=42,
        )

        self.assertEqual(result["question"]["topic"], "Mental Wellbeing")
        self.assertEqual(insert_returning.call_args.args[3][-1], "Mental Wellbeing")
        db_cursor.assert_called_once_with(commit=True)

    @patch("server.routes.chat.db_cursor")
    def test_submit_question_rejects_an_unknown_topic(self, db_cursor):
        with self.assertRaises(HTTPException) as error:
            submit_question(
                SubmitQuestionRequest(content="A question", topic="Unmoderated category"),
                user_id=42,
            )

        self.assertEqual(error.exception.status_code, 400)
        db_cursor.assert_not_called()


if __name__ == "__main__":
    unittest.main()
