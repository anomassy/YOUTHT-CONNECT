import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
with patch.dict(os.environ, {"DATABASE_URL": "oracle://", "AUTH_PROVIDER": "clerk"}):
    from server.routes.chat import list_message_notifications


class ChatNotificationTests(unittest.TestCase):
    @patch("server.routes.chat.db_cursor")
    def test_lists_only_new_messages_and_returns_latest_cursor(self, db_cursor):
        cursor = db_cursor.return_value.__enter__.return_value
        cursor.fetchone.return_value = {"latest_id": 29}
        cursor.fetchall.return_value = [
            {
                "id": 27,
                "room": "friends",
                "display_name": "Member",
                "content": "Hello",
            },
        ]

        result = list_message_notifications(after_id=14, user_id=42)

        self.assertEqual(result["latestMessageId"], 29)
        self.assertEqual(result["messages"][0]["id"], 27)
        self.assertEqual(result["messages"][0]["content"], "Hello")
        query_parameters = cursor.execute.call_args_list[1].args[1]
        self.assertEqual(
            query_parameters,
            (14, 29, 42, "friends", "anonymous", "dm:42:%", "dm:%:42"),
        )

    @patch("server.routes.chat.db_cursor")
    def test_paginates_message_notifications_without_skipping_older_results(self, db_cursor):
        cursor = db_cursor.return_value.__enter__.return_value
        cursor.fetchone.return_value = {"latest_id": 120}
        cursor.fetchall.return_value = [
            {
                "id": message_id,
                "room": "friends",
                "display_name": "Member",
                "content": "Hello",
            }
            for message_id in range(20, 70)
        ]

        result = list_message_notifications(after_id=10, user_id=42)

        self.assertEqual(result["latestMessageId"], 120)
        self.assertEqual(result["nextMessageId"], 69)
        self.assertEqual(len(result["messages"]), 50)


if __name__ == "__main__":
    unittest.main()
