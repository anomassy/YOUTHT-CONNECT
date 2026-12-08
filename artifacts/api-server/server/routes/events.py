from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from datetime import datetime

from ..database import db_cursor, insert_returning
from ..auth import require_auth, require_auth_or_admin, require_admin

router = APIRouter()


class CreateEventRequest(BaseModel):
    title: str
    description: str = ""
    location: str = ""
    startsAt: str  # ISO datetime string
    endsAt: str | None = None
    timeUnspecified: bool = False
    details: str = Field(default="", max_length=4000)


def _event_datetime(value: str, field_name: str) -> datetime:
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(400, f"Invalid {field_name} date format.") from exc


def _event_boolean(value) -> bool:
    return value in (True, "Y", "y", 1)


@router.get("/events")
def list_events(user_id: int = Depends(require_auth_or_admin)):
    with db_cursor() as cur:
        cur.execute("SELECT * FROM events ORDER BY starts_at ASC")
        rows = [dict(r) for r in cur.fetchall()]

        cur.execute("SELECT event_id FROM event_rsvps WHERE user_id = %s", (user_id,))
        rsvp_ids = {r["event_id"] for r in cur.fetchall()}
        cur.execute(
            """SELECT event_id, COUNT(*) AS rsvp_count
               FROM event_rsvps GROUP BY event_id"""
        )
        rsvp_counts = {r["event_id"]: int(r["rsvp_count"]) for r in cur.fetchall()}

    events = []
    for r in rows:
        events.append({
            "id": r["id"],
            "title": r["title"],
            "description": r["description"],
            "location": r["location"],
            "startsAt": r["starts_at"],
            "endsAt": r.get("ends_at"),
            "timeUnspecified": _event_boolean(r.get("time_unspecified", False)),
            "details": r.get("details") or "",
            "createdAt": r["created_at"],
            "isRsvped": r["id"] in rsvp_ids,
            "rsvpCount": rsvp_counts.get(r["id"], 0),
        })
    return {"events": events}


@router.post("/events", status_code=201)
def create_event(body: CreateEventRequest, user_id: int = Depends(require_admin)):
    title = body.title.strip()
    if not title or not body.startsAt:
        raise HTTPException(400, "Title and start date are required.")
    starts_at = _event_datetime(body.startsAt, "startsAt")
    ends_at = _event_datetime(body.endsAt, "endsAt") if body.endsAt else None
    if ends_at and ends_at.date() <= starts_at.date():
        raise HTTPException(400, "The event end date must be after the start date.")
    with db_cursor(commit=True) as cur:
        row = dict(insert_returning(
            cur,
            "events",
            """INSERT INTO events
               (title, description, location, starts_at, ends_at,
                time_unspecified, details)
               VALUES (%s, %s, %s, %s, %s, %s, %s)""",
            (
                title,
                body.description.strip(),
                body.location.strip(),
                starts_at,
                ends_at,
                body.timeUnspecified,
                body.details.strip(),
            ),
        ))
    return {"event": {
        "id": row["id"],
        "title": row["title"],
        "description": row["description"],
        "location": row["location"],
        "startsAt": row["starts_at"],
        "endsAt": row.get("ends_at"),
        "timeUnspecified": _event_boolean(row.get("time_unspecified", False)),
        "details": row.get("details") or "",
        "createdAt": row["created_at"],
        "isRsvped": False,
        "rsvpCount": 0,
    }}


@router.post("/events/{event_id}/rsvp")
def toggle_rsvp(event_id: int, user_id: int = Depends(require_auth)):
    with db_cursor() as cur:
        cur.execute(
            "SELECT id FROM event_rsvps WHERE event_id = %s AND user_id = %s LIMIT 1",
            (event_id, user_id),
        )
        existing = cur.fetchone()

    if existing:
        with db_cursor(commit=True) as cur:
            cur.execute("DELETE FROM event_rsvps WHERE id = %s", (existing["id"],))
        return {"isRsvped": False}

    with db_cursor(commit=True) as cur:
        cur.execute(
            "INSERT INTO event_rsvps (event_id, user_id) VALUES (%s, %s)",
            (event_id, user_id),
        )
    return {"isRsvped": True}
