import random
import re
from urllib.parse import quote
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Depends, File, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field

from ..database import db_cursor, insert_returning, update_returning
from ..auth import require_auth, require_admin
from ..storage import (
    CHAT_ATTACHMENT_CONTENT_TYPES,
    MAX_CHAT_ATTACHMENT_SIZE,
    delete_chat_attachment_object,
    read_chat_attachment_object,
    save_chat_attachment_object,
)
router = APIRouter()

VALID_ROOMS = {"friends", "anonymous"}
QUESTION_TOPICS = {
    "Faith & Doubt",
    "Relationships",
    "School / Career",
    "Mental Wellbeing",
    "Bible Study",
    "Other",
}
MAX_CHAT_ATTACHMENTS = 5


class SendMessageRequest(BaseModel):
    content: str = ""
    displayName: str
    replyToId: int | None = None
    attachments: list[int] = Field(default_factory=list)


def _attachment_out(row: dict) -> dict:
    return {
        "id": row["id"],
        "fileName": row["file_name"],
        "contentType": row["content_type"],
        "fileSize": row["file_size"],
        "url": f"/api/chat/attachments/{row['id']}",
    }


def _add_chat_attachments(cur, rows: list[dict]) -> None:
    message_ids = [row["id"] for row in rows]
    if not message_ids:
        return
    placeholders = ", ".join(["%s"] * len(message_ids))
    cur.execute(
        f"""SELECT id, message_id, file_name, content_type, file_size
            FROM chat_attachments WHERE message_id IN ({placeholders})
            ORDER BY id""",
        tuple(message_ids),
    )
    attachments_by_message: dict[int, list[dict]] = {}
    for attachment in cur.fetchall():
        attachments_by_message.setdefault(attachment["message_id"], []).append(
            _attachment_out(dict(attachment))
        )
    for row in rows:
        row["attachments"] = attachments_by_message.get(row["id"], [])


def _validate_attachment_ids(attachment_ids: list[int]) -> list[int]:
    if len(attachment_ids) > MAX_CHAT_ATTACHMENTS:
        raise HTTPException(400, f"Attach no more than {MAX_CHAT_ATTACHMENTS} files.")
    if len(attachment_ids) != len(set(attachment_ids)):
        raise HTTPException(400, "An attachment can only be added once.")
    return attachment_ids


def _link_chat_attachments(cur, message_id: int, user_id: int, attachment_ids: list[int]) -> None:
    if not attachment_ids:
        return
    placeholders = ", ".join(["%s"] * len(attachment_ids))
    cur.execute(
        f"""UPDATE chat_attachments SET message_id = %s
            WHERE uploaded_by = %s AND message_id IS NULL
              AND id IN ({placeholders})""",
        (message_id, user_id, *attachment_ids),
    )
    if cur.rowcount != len(attachment_ids):
        raise HTTPException(400, "One or more attachments are unavailable.")


class SubmitQuestionRequest(BaseModel):
    content: str
    topic: str = "Other"


class AnswerQuestionRequest(BaseModel):
    answer: str


class QuestionFollowUpRequest(BaseModel):
    content: str


class PinMessageRequest(BaseModel):
    visibility: str


class StarMessageRequest(BaseModel):
    starred: bool


class ReportMessageRequest(BaseModel):
    reason: str


class UpdateMessageReportRequest(BaseModel):
    status: str


@router.get("/chat/users")
def list_chat_users(user_id: int = Depends(require_auth)):
    with db_cursor() as cur:
        cur.execute(
            """SELECT id, first_name, last_name, username FROM users
               WHERE id != %s ORDER BY first_name, last_name""",
            (user_id,),
        )
        users = [dict(row) for row in cur.fetchall()]
    return {
        "users": [
            {
                "id": row["id"],
                "firstName": row["first_name"],
                "lastName": row["last_name"],
                "username": row["username"],
            }
            for row in users
        ]
    }


@router.get("/chat/reports")
def list_chat_reports(user_id: int = Depends(require_admin)):
    with db_cursor() as cur:
        cur.execute(
            """SELECT r.*, COALESCE(u.username, 'admin') AS reporter_username
               FROM chat_message_reports r
               LEFT JOIN users u ON u.id = r.reported_by
               ORDER BY r.created_at DESC LIMIT 500"""
        )
        rows = [dict(row) for row in cur.fetchall()]
    return {
        "reports": [
            {
                "id": row["id"],
                "messageId": row["message_id"],
                "reportedBy": row["reported_by"],
                "reporterUsername": row["reporter_username"],
                "room": row["room"],
                "messageContent": row["message_content"],
                "messageAuthorId": row["message_author_id"],
                "reason": row["reason"],
                "status": row["status"],
                "createdAt": row["created_at"],
            }
            for row in rows
        ]
    }


@router.get("/chat/conversations")
def list_chat_conversations(user_id: int = Depends(require_auth)):
    with db_cursor() as cur:
        cur.execute(
            """SELECT id, username FROM users
               WHERE id != %s ORDER BY username""",
            (user_id,),
        )
        users = [dict(row) for row in cur.fetchall()]

        rooms_by_user = {
            row["id"]: _direct_room(user_id, row["id"])
            for row in users
        }
        latest_by_room = {}
        if rooms_by_user:
            placeholders = ", ".join(["%s"] * len(rooms_by_user))
            cur.execute(
                f"""SELECT room, user_id, display_name, content, created_at
                    FROM (
                        SELECT room, user_id, display_name, content, created_at,
                               ROW_NUMBER() OVER (
                                   PARTITION BY room
                                   ORDER BY created_at DESC, id DESC
                               ) AS message_rank
                        FROM chat_messages
                        WHERE room IN ({placeholders})
                    ) ranked
                    WHERE message_rank = 1""",
                tuple(rooms_by_user.values()),
            )
            latest_by_room = {
                row["room"]: dict(row) for row in cur.fetchall()
            }

    conversations = []
    for row in users:
        latest = latest_by_room.get(rooms_by_user[row["id"]])
        conversations.append({
            "id": row["id"],
            "username": row["username"],
            "lastMessage": (
                {
                    "userId": latest["user_id"],
                    "displayName": latest["display_name"],
                    "content": latest["content"],
                    "createdAt": latest["created_at"],
                }
                if latest
                else None
            ),
        })

    conversations.sort(
        key=lambda item: (
            item["lastMessage"] is not None,
            item["lastMessage"]["createdAt"] if item["lastMessage"] else "",
        ),
        reverse=True,
    )
    return {"users": conversations}


@router.get("/chat/notifications")
def list_message_notifications(
    after_id: int = Query(default=0, ge=0),
    user_id: int = Depends(require_auth),
):
    with db_cursor() as cur:
        cur.execute("SELECT COALESCE(MAX(id), 0) AS latest_id FROM chat_messages")
        latest_id = int(cur.fetchone()["latest_id"])
        cur.execute(
            """SELECT id, room, display_name, content
               FROM chat_messages
               WHERE id > %s AND id <= %s AND user_id != %s
                 AND (
                   room IN (%s, %s)
                   OR room LIKE %s
                   OR room LIKE %s
                 )
               ORDER BY id ASC LIMIT 50""",
            (
                after_id,
                latest_id,
                user_id,
                "friends",
                "anonymous",
                f"dm:{user_id}:%",
                f"dm:%:{user_id}",
            ),
        )
        rows = [dict(row) for row in cur.fetchall()]
    return {
        "latestMessageId": latest_id,
        "nextMessageId": rows[-1]["id"] if len(rows) == 50 else latest_id,
        "messages": [
            {
                "id": row["id"],
                "room": row["room"],
                "displayName": row["display_name"],
                "content": row["content"],
            }
            for row in rows
        ],
    }


@router.post("/chat/attachments", status_code=201)
async def upload_chat_attachment(
    file: UploadFile = File(...),
    user_id: int = Depends(require_auth),
):
    content_type = (file.content_type or "").split(";", 1)[0].strip().lower()
    if content_type not in CHAT_ATTACHMENT_CONTENT_TYPES:
        raise HTTPException(400, "This file type cannot be attached.")
    file_name = (file.filename or "attachment").replace("\\", "/").rsplit("/", 1)[-1]
    file_name = re.sub(r"[\x00-\x1f\x7f]", "", file_name).strip()[:255]
    if not file_name:
        raise HTTPException(400, "A file name is required.")
    content = await file.read(MAX_CHAT_ATTACHMENT_SIZE + 1)
    if not content:
        raise HTTPException(400, "The attachment is empty.")
    if len(content) > MAX_CHAT_ATTACHMENT_SIZE:
        raise HTTPException(400, "Attachments must be 25 MB or smaller.")

    object_id = str(uuid4())
    with db_cursor(commit=True) as cur:
        row = dict(insert_returning(
            cur,
            "chat_attachments",
            """INSERT INTO chat_attachments
               (uploaded_by, object_id, file_name, content_type, file_size)
               VALUES (%s, %s, %s, %s, %s)""",
            (user_id, object_id, file_name, content_type, len(content)),
        ))
    try:
        save_chat_attachment_object(object_id, content_type, content)
    except Exception:
        with db_cursor(commit=True) as cur:
            cur.execute("DELETE FROM chat_attachments WHERE id = %s", (row["id"],))
        raise
    finally:
        await file.close()
    return {"attachment": _attachment_out(row)}


@router.delete("/chat/attachments/{attachment_id}", status_code=204)
def delete_pending_chat_attachment(
    attachment_id: int,
    user_id: int = Depends(require_auth),
):
    with db_cursor(commit=True) as cur:
        cur.execute(
            """SELECT object_id FROM chat_attachments
               WHERE id = %s AND uploaded_by = %s AND message_id IS NULL""",
            (attachment_id, user_id),
        )
        attachment = cur.fetchone()
        if not attachment:
            raise HTTPException(404, "Pending attachment not found.")
        cur.execute(
            """DELETE FROM chat_attachments
               WHERE id = %s AND uploaded_by = %s AND message_id IS NULL""",
            (attachment_id, user_id),
        )
    delete_chat_attachment_object(attachment["object_id"])


@router.get("/chat/{room}")
def list_messages(room: str, user_id: int = Depends(require_auth)):
    if room not in VALID_ROOMS:
        raise HTTPException(400, "Unknown chat room.")
    with db_cursor() as cur:
        cur.execute(
            """SELECT m.*, r.content AS reply_content,
                      r.display_name AS reply_display_name,
                      r_user.username AS reply_username,
                      CASE WHEN m.room = 'anonymous' THEN NULL
                           ELSE sender.username END AS username,
                      CASE WHEN m.room = 'anonymous' THEN NULL
                           ELSE sender.avatar_path END AS avatar_path
               FROM chat_messages m
               LEFT JOIN chat_messages r ON r.id = m.reply_to_id
               LEFT JOIN users sender ON sender.id = m.user_id
               LEFT JOIN users r_user ON r_user.id = r.user_id
               WHERE m.room = %s ORDER BY m.created_at ASC LIMIT 200""",
            (room,),
        )
        rows = [dict(r) for r in cur.fetchall()]
        _add_message_metadata(cur, rows, user_id, room)
        _add_chat_attachments(cur, rows)
    return {"messages": [_message_out(r) for r in rows]}


@router.post("/chat/{room}", status_code=201)
def send_message(room: str, body: SendMessageRequest, user_id: int = Depends(require_auth)):
    if room not in VALID_ROOMS:
        raise HTTPException(400, "Unknown chat room.")
    attachment_ids = _validate_attachment_ids(body.attachments)
    if not (body.content or "").strip() and not attachment_ids:
        raise HTTPException(400, "Message content is required.")
    if not body.displayName:
        raise HTTPException(400, "Display name is required.")
    with db_cursor(commit=True) as cur:
        row = dict(insert_returning(
            cur,
            "chat_messages",
            """INSERT INTO chat_messages
               (room, user_id, display_name, content, reply_to_id)
               VALUES (%s, %s, %s, %s, %s)""",
            (room, user_id, body.displayName, body.content.strip(), body.replyToId),
        ))
        _link_chat_attachments(cur, row["id"], user_id, attachment_ids)
        cur.execute(
            "SELECT username, avatar_path FROM users WHERE id = %s",
            (user_id,),
        )
        user_row = cur.fetchone()
        row["username"] = (
            None if room == "anonymous" else user_row["username"] if user_row else None
        )
        row["avatar_path"] = (
            None if room == "anonymous" else user_row["avatar_path"] if user_row else None
        )
        if body.replyToId:
            cur.execute(
                """SELECT r.content, r.display_name, u.username
                   FROM chat_messages r LEFT JOIN users u ON u.id = r.user_id
                   WHERE r.id = %s AND r.room = %s""",
                (body.replyToId, room),
            )
            reply = cur.fetchone()
            if not reply:
                raise HTTPException(404, "Message being replied to was not found.")
            row["reply_content"] = reply["content"]
            row["reply_display_name"] = reply["display_name"]
            row["reply_username"] = (
                None if room == "anonymous" else reply["username"]
            )
        _add_chat_attachments(cur, [row])
    return {"message": _message_out(row)}


def _direct_room(user_id: int, other_user_id: int) -> str:
    if other_user_id == user_id:
        raise HTTPException(400, "You cannot start a conversation with yourself.")
    return f"dm:{min(user_id, other_user_id)}:{max(user_id, other_user_id)}"


def _message_out(row: dict) -> dict:
    return {
        "id": row["id"],
        "room": row["room"],
        "userId": row["user_id"],
        "displayName": row["display_name"],
        "username": row.get("username"),
        "avatarUrl": (
            f"/api/storage{row['avatar_path']}"
            if row.get("avatar_path") and row["room"] != "anonymous"
            else None
        ),
        "content": row["content"],
        "attachments": row.get("attachments", []),
        "replyToId": row.get("reply_to_id"),
        "replyTo": (
            {
                "displayName": row["reply_display_name"],
                "username": row.get("reply_username"),
                "content": row["reply_content"],
            }
            if row.get("reply_to_id") and row.get("reply_content") is not None
            else None
        ),
        "createdAt": row["created_at"],
        "isStarred": bool(row.get("is_starred", False)),
        "isPinned": bool(row.get("is_pinned", False)),
        "isPinnedByMe": bool(row.get("is_pinned_by_me", False)),
    }


def _add_message_metadata(cur, rows: list[dict], user_id: int, room: str):
    cur.execute(
        """SELECT s.message_id FROM chat_message_stars s
           JOIN chat_messages m ON m.id = s.message_id
           WHERE s.user_id = %s AND m.room = %s""",
        (user_id, room),
    )
    starred_ids = {row["message_id"] for row in cur.fetchall()}
    cur.execute(
        """SELECT p.message_id, p.pinned_by FROM chat_message_pins p
           JOIN chat_messages m ON m.id = p.message_id
           WHERE m.room = %s AND (p.visibility = %s OR p.pinned_by = %s)""",
        (room, "everyone", user_id),
    )
    pins_by_message = {}
    for pin in cur.fetchall():
        pins_by_message.setdefault(pin["message_id"], set()).add(pin["pinned_by"])
    for row in rows:
        pins = pins_by_message.get(row["id"], set())
        row["is_starred"] = row["id"] in starred_ids
        row["is_pinned"] = bool(pins)
        row["is_pinned_by_me"] = user_id in pins


@router.get("/chat/dm/{other_user_id}")
def list_direct_messages(other_user_id: int, user_id: int = Depends(require_auth)):
    room = _direct_room(user_id, other_user_id)
    with db_cursor() as cur:
        cur.execute("SELECT id FROM users WHERE id = %s", (other_user_id,))
        if not cur.fetchone():
            raise HTTPException(404, "User not found.")
        cur.execute(
            """SELECT m.*, r.content AS reply_content,
                      r.display_name AS reply_display_name,
                      r_user.username AS reply_username,
                      sender.username AS username
               FROM chat_messages m
               LEFT JOIN chat_messages r ON r.id = m.reply_to_id
               LEFT JOIN users sender ON sender.id = m.user_id
               LEFT JOIN users r_user ON r_user.id = r.user_id
               WHERE m.room = %s ORDER BY m.created_at ASC LIMIT 200""",
            (room,),
        )
        rows = [dict(row) for row in cur.fetchall()]
        _add_message_metadata(cur, rows, user_id, room)
        _add_chat_attachments(cur, rows)
        messages = [_message_out(row) for row in rows]
    return {"messages": messages}


@router.post("/chat/dm/{other_user_id}", status_code=201)
def send_direct_message(
    other_user_id: int,
    body: SendMessageRequest,
    user_id: int = Depends(require_auth),
):
    room = _direct_room(user_id, other_user_id)
    attachment_ids = _validate_attachment_ids(body.attachments)
    if not body.content.strip() and not attachment_ids:
        raise HTTPException(400, "Message content is required.")
    with db_cursor(commit=True) as cur:
        cur.execute("SELECT id FROM users WHERE id = %s", (other_user_id,))
        if not cur.fetchone():
            raise HTTPException(404, "User not found.")
        row = dict(insert_returning(
            cur,
            "chat_messages",
            """INSERT INTO chat_messages
               (room, user_id, display_name, content, reply_to_id)
               VALUES (%s, %s, %s, %s, %s)""",
            (room, user_id, body.displayName, body.content.strip(), body.replyToId),
        ))
        _link_chat_attachments(cur, row["id"], user_id, attachment_ids)
        cur.execute("SELECT username FROM users WHERE id = %s", (user_id,))
        user_row = cur.fetchone()
        row["username"] = user_row["username"] if user_row else None
        if body.replyToId:
            cur.execute(
                """SELECT r.content, r.display_name, u.username
                   FROM chat_messages r LEFT JOIN users u ON u.id = r.user_id
                   WHERE r.id = %s AND r.room = %s""",
                (body.replyToId, room),
            )
            reply = cur.fetchone()
            if not reply:
                raise HTTPException(404, "Message being replied to was not found.")
            row["reply_content"] = reply["content"]
            row["reply_display_name"] = reply["display_name"]
            row["reply_username"] = reply["username"]
        _add_chat_attachments(cur, [row])
    return {"message": _message_out(row)}


def _get_message_for_user(cur, message_id: int, user_id: int) -> dict:
    cur.execute("SELECT * FROM chat_messages WHERE id = %s", (message_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(404, "Message not found.")
    room = row["room"]
    if room.startswith("dm:"):
        participants = room.split(":")
        if len(participants) != 3 or str(user_id) not in participants[1:]:
            raise HTTPException(403, "You cannot access this conversation.")
    elif room not in VALID_ROOMS:
        raise HTTPException(403, "You cannot access this conversation.")
    return dict(row)


@router.get("/chat/attachments/{attachment_id}")
def download_chat_attachment(
    attachment_id: int,
    user_id: int = Depends(require_auth),
):
    with db_cursor() as cur:
        cur.execute(
            """SELECT a.*, m.room
               FROM chat_attachments a
               LEFT JOIN chat_messages m ON m.id = a.message_id
               WHERE a.id = %s""",
            (attachment_id,),
        )
        attachment = cur.fetchone()
        if not attachment or not attachment["message_id"]:
            raise HTTPException(404, "Chat attachment not found.")
        _get_message_for_user(cur, attachment["message_id"], user_id)
        attachment = dict(attachment)

    content, _ = read_chat_attachment_object(
        attachment["object_id"], attachment["content_type"]
    )
    disposition_name = quote(attachment["file_name"], safe="")
    return Response(
        content=content,
        media_type=attachment["content_type"],
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{disposition_name}",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/chat/messages/{message_id}/star")
def star_chat_message(
    message_id: int,
    body: StarMessageRequest,
    user_id: int = Depends(require_auth),
):
    starred = body.starred
    with db_cursor(commit=True) as cur:
        _get_message_for_user(cur, message_id, user_id)
        if starred:
            cur.execute(
                """SELECT message_id FROM chat_message_stars
                   WHERE message_id = %s AND user_id = %s""",
                (message_id, user_id),
            )
            if not cur.fetchone():
                cur.execute(
                    """INSERT INTO chat_message_stars (message_id, user_id)
                       VALUES (%s, %s)""",
                    (message_id, user_id),
                )
        else:
            cur.execute(
                """DELETE FROM chat_message_stars
                   WHERE message_id = %s AND user_id = %s""",
                (message_id, user_id),
            )
    return {"isStarred": starred}


@router.post("/chat/messages/{message_id}/pin")
def pin_chat_message(
    message_id: int,
    body: PinMessageRequest,
    user_id: int = Depends(require_auth),
):
    if body.visibility not in {"me", "everyone"}:
        raise HTTPException(400, "Pin visibility must be 'me' or 'everyone'.")
    with db_cursor(commit=True) as cur:
        _get_message_for_user(cur, message_id, user_id)
        cur.execute(
            """DELETE FROM chat_message_pins
               WHERE message_id = %s AND pinned_by = %s""",
            (message_id, user_id),
        )
        cur.execute(
            """INSERT INTO chat_message_pins (message_id, pinned_by, visibility)
               VALUES (%s, %s, %s)""",
            (message_id, user_id, body.visibility),
        )
    return {"isPinned": True, "visibility": body.visibility}


@router.delete("/chat/messages/{message_id}/pin")
def unpin_chat_message(message_id: int, user_id: int = Depends(require_auth)):
    with db_cursor(commit=True) as cur:
        _get_message_for_user(cur, message_id, user_id)
        cur.execute(
            """DELETE FROM chat_message_pins
               WHERE message_id = %s AND pinned_by = %s""",
            (message_id, user_id),
        )
    return {"isPinnedByMe": False}


@router.post("/chat/messages/{message_id}/report", status_code=201)
def report_chat_message(
    message_id: int,
    body: ReportMessageRequest,
    user_id: int = Depends(require_auth),
):
    reason = body.reason.strip()
    if not reason or len(reason) > 1000:
        raise HTTPException(400, "Provide a report reason of up to 1000 characters.")
    with db_cursor(commit=True) as cur:
        message = _get_message_for_user(cur, message_id, user_id)
        report = dict(insert_returning(
            cur,
            "chat_message_reports",
            """INSERT INTO chat_message_reports
               (message_id, reported_by, room, message_content, message_author_id, reason)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (
                message_id,
                user_id,
                message["room"],
                message["content"],
                message["user_id"],
                reason,
            ),
        ))
    return {"reportId": report["id"], "status": report["status"]}


@router.patch("/chat/reports/{report_id}")
def update_chat_report(
    report_id: int,
    body: UpdateMessageReportRequest,
    user_id: int = Depends(require_admin),
):
    if body.status not in {"resolved", "dismissed"}:
        raise HTTPException(400, "Report status must be 'resolved' or 'dismissed'.")
    with db_cursor(commit=True) as cur:
        cur.execute(
            """UPDATE chat_message_reports SET status = %s
               WHERE id = %s AND status = %s""",
            (body.status, report_id, "open"),
        )
        if cur.rowcount == 0:
            raise HTTPException(404, "Open report not found.")
    return {"id": report_id, "status": body.status}


@router.delete("/chat/messages/{message_id}", status_code=204)
def delete_chat_message(message_id: int, user_id: int = Depends(require_auth)):
    object_ids = []
    with db_cursor(commit=True) as cur:
        cur.execute(
            """SELECT a.object_id FROM chat_attachments a
               JOIN chat_messages m ON m.id = a.message_id
               WHERE m.id = %s AND m.user_id = %s""",
            (message_id, user_id),
        )
        object_ids = [row["object_id"] for row in cur.fetchall()]
        cur.execute(
            "DELETE FROM chat_messages WHERE id = %s AND user_id = %s",
            (message_id, user_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(404, "Message not found or you do not own it.")
        cur.execute("DELETE FROM chat_attachments WHERE message_id = %s", (message_id,))
        cur.execute("DELETE FROM chat_message_stars WHERE message_id = %s", (message_id,))
        cur.execute("DELETE FROM chat_message_pins WHERE message_id = %s", (message_id,))
    for object_id in object_ids:
        delete_chat_attachment_object(object_id)


@router.get("/questions")
def list_my_questions(user_id: int = Depends(require_auth)):
    with db_cursor() as cur:
        cur.execute(
            "SELECT * FROM questions WHERE user_id = %s ORDER BY created_at DESC",
            (user_id,),
        )
        rows = [dict(r) for r in cur.fetchall()]
        _add_question_followups(cur, rows)
    return {"questions": [_camel_q(r) for r in rows]}


@router.get("/questions/all")
def list_all_questions(user_id: int = Depends(require_admin)):
    with db_cursor() as cur:
        cur.execute("SELECT * FROM questions ORDER BY created_at DESC")
        rows = [dict(r) for r in cur.fetchall()]
        _add_question_followups(cur, rows)
    return {"questions": [_camel_q(r) for r in rows]}


@router.post("/questions", status_code=201)
def submit_question(body: SubmitQuestionRequest, user_id: int = Depends(require_auth)):
    if not body.content or not body.content.strip():
        raise HTTPException(400, "Question content is required.")
    if body.topic not in QUESTION_TOPICS:
        raise HTTPException(400, "Choose a valid question topic.")
    ticket_code = f"YC-{random.randint(1000, 9999)}"
    with db_cursor(commit=True) as cur:
        row = dict(insert_returning(
            cur,
            "questions",
            """INSERT INTO questions (user_id, ticket_code, content, topic)
               VALUES (%s, %s, %s, %s)""",
            (user_id, ticket_code, body.content.strip(), body.topic),
        ))
    return {"question": _camel_q(row)}


@router.patch("/questions/{question_id}/answer")
def answer_question(question_id: int, body: AnswerQuestionRequest, user_id: int = Depends(require_admin)):
    if not body.answer:
        raise HTTPException(400, "Answer is required.")
    with db_cursor(commit=True) as cur:
        row = update_returning(
            cur,
            "questions",
            """UPDATE questions SET answer = %s, answered_at = NOW()
               WHERE id = %s""",
            (body.answer, question_id),
            question_id,
        )
    if not row:
        raise HTTPException(404, "Question not found.")
    return {"question": _camel_q(dict(row))}


@router.post("/questions/{question_id}/followups", status_code=201)
def add_question_followup(
    question_id: int,
    body: QuestionFollowUpRequest,
    user_id: int = Depends(require_auth),
):
    content = body.content.strip()
    if not content:
        raise HTTPException(400, "Follow-up content is required.")
    if len(content) > 4000:
        raise HTTPException(400, "Follow-up content must be 4,000 characters or fewer.")
    with db_cursor(commit=True) as cur:
        cur.execute(
            "SELECT user_id FROM questions WHERE id = %s",
            (question_id,),
        )
        question = cur.fetchone()
        if not question:
            raise HTTPException(404, "Question not found.")
        if question["user_id"] != user_id:
            raise HTTPException(403, "You can only add follow-ups to your own question.")
        row = dict(insert_returning(
            cur,
            "question_followups",
            """INSERT INTO question_followups (question_id, user_id, content)
               VALUES (%s, %s, %s)""",
            (question_id, user_id, content),
        ))
    return {"followup": _camel_followup(row)}


def _add_question_followups(cur, rows: list[dict]) -> None:
    question_ids = [row["id"] for row in rows]
    if not question_ids:
        return
    placeholders = ", ".join(["%s"] * len(question_ids))
    cur.execute(
        f"""SELECT id, question_id, user_id, content, created_at
            FROM question_followups
            WHERE question_id IN ({placeholders})
            ORDER BY created_at ASC""",
        tuple(question_ids),
    )
    followups_by_question: dict[int, list[dict]] = {}
    for followup in cur.fetchall():
        followups_by_question.setdefault(followup["question_id"], []).append(
            _camel_followup(dict(followup))
        )
    for row in rows:
        row["followups"] = followups_by_question.get(row["id"], [])


def _camel_followup(row: dict) -> dict:
    return {
        "id": row["id"],
        "userId": row["user_id"],
        "content": row["content"],
        "createdAt": row["created_at"],
    }


def _camel_q(r: dict) -> dict:
    return {
        "id": r["id"],
        "userId": r["user_id"],
        "ticketCode": r["ticket_code"],
        "content": r["content"],
        "topic": r.get("topic") or "Other",
        "answer": r["answer"],
        "createdAt": r["created_at"],
        "answeredAt": r["answered_at"],
        "followups": r.get("followups", []),
    }
