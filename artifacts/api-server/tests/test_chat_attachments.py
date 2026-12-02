import asyncio
import io
import os
import sys
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import ANY, Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
with patch.dict(os.environ, {"DATABASE_URL": "oracle://", "AUTH_PROVIDER": "clerk"}):
    from fastapi import HTTPException, UploadFile
    from starlette.datastructures import Headers
    from server.routes import chat as chat_routes


@contextmanager
def cursor_scope(cursor):
    yield cursor


class ChatAttachmentUploadTests(unittest.TestCase):
    def test_upload_stores_supported_file_with_sanitized_name(self):
        cursor = Mock()
        row = {
            "id": 8,
            "file_name": "notes.pdf",
            "content_type": "application/pdf",
            "file_size": 4,
        }
        upload = UploadFile(
            filename=r"C:\fakepath\notes.pdf",
            file=io.BytesIO(b"data"),
            headers=Headers({"content-type": "application/pdf"}),
        )

        with (
            patch.object(chat_routes, "db_cursor", return_value=cursor_scope(cursor)),
            patch.object(chat_routes, "insert_returning", return_value=row),
            patch.object(chat_routes, "save_chat_attachment_object") as save_object,
        ):
            result = asyncio.run(
                chat_routes.upload_chat_attachment(file=upload, user_id=42)
            )

        self.assertEqual(result["attachment"]["fileName"], "notes.pdf")
        self.assertEqual(result["attachment"]["url"], "/api/chat/attachments/8")
        save_object.assert_called_once_with(ANY, "application/pdf", b"data")

    def test_upload_rejects_unsupported_content_type_before_storing(self):
        upload = UploadFile(
            filename="page.html",
            file=io.BytesIO(b"<html></html>"),
            headers=Headers({"content-type": "text/html"}),
        )

        with (
            patch.object(chat_routes, "db_cursor") as open_cursor,
            patch.object(chat_routes, "save_chat_attachment_object") as save_object,
        ):
            with self.assertRaises(HTTPException) as error:
                asyncio.run(
                    chat_routes.upload_chat_attachment(file=upload, user_id=42)
                )

        self.assertEqual(error.exception.status_code, 400)
        open_cursor.assert_not_called()
        save_object.assert_not_called()


if __name__ == "__main__":
    unittest.main()
