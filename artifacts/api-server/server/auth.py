import os
import hmac
import logging
from functools import lru_cache
from typing import Optional
from uuid import uuid4

import jwt
from fastapi import Depends, HTTPException, Security, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

JWT_SECRET = os.environ.get("SESSION_SECRET")
AUTH_PROVIDER = os.environ.get("AUTH_PROVIDER", "local").strip().lower()
if AUTH_PROVIDER not in {"local", "clerk"}:
    raise RuntimeError("AUTH_PROVIDER must be either local or clerk.")
if not JWT_SECRET and AUTH_PROVIDER == "local":
    raise RuntimeError("SESSION_SECRET must be set to sign auth tokens.")

JWT_ALGORITHM = "HS256"
CLERK_CLOCK_SKEW_LEEWAY_SECONDS = 60
logger = logging.getLogger(__name__)

bearer_scheme = HTTPBearer(auto_error=False)


@lru_cache(maxsize=2)
def _clerk_jwks_client(url: str):
    return jwt.PyJWKClient(url)


def clerk_identity(
    credentials: HTTPAuthorizationCredentials = Security(bearer_scheme),
) -> dict:
    if AUTH_PROVIDER != "clerk":
        raise HTTPException(404, "Clerk authentication is not enabled.")
    if not credentials:
        raise HTTPException(status_code=401, detail="Missing authorization token")

    jwks_url = os.environ.get("CLERK_JWKS_URL", "").strip()
    issuer = os.environ.get("CLERK_ISSUER", "").strip()
    if not jwks_url or not issuer:
        raise HTTPException(
            503,
            "Clerk is not configured. Set CLERK_JWKS_URL and CLERK_ISSUER.",
        )
    try:
        signing_key = _clerk_jwks_client(jwks_url).get_signing_key_from_jwt(
            credentials.credentials
        )
        claims = jwt.decode(
            credentials.credentials,
            signing_key.key,
            algorithms=["RS256"],
            issuer=issuer,
            leeway=CLERK_CLOCK_SKEW_LEEWAY_SECONDS,
            options={"verify_aud": False},
        )
    except (jwt.PyJWTError, jwt.PyJWKClientError) as exc:
        logger.warning("Clerk session verification failed: %s", exc)
        raise HTTPException(401, "Invalid or expired Clerk session.") from exc

    allowed_origins = {
        origin.strip()
        for origin in os.environ.get("CLERK_ALLOWED_ORIGINS", "").split(",")
        if origin.strip()
    }
    authorized_party = claims.get("azp")
    if not allowed_origins:
        raise HTTPException(
            503,
            "Clerk is not fully configured. Set CLERK_ALLOWED_ORIGINS.",
        )
    if not isinstance(authorized_party, str) or authorized_party not in allowed_origins:
        raise HTTPException(401, "Clerk session is not from an allowed application origin.")
    if not isinstance(claims.get("sub"), str) or not claims["sub"]:
        raise HTTPException(401, "Clerk session does not identify a user.")
    return claims


def sign_token(user_id: int | None, is_admin: bool = False) -> str:
    if not JWT_SECRET:
        raise RuntimeError("SESSION_SECRET is required for local authentication.")
    session_id = str(uuid4())
    from .database import db_cursor

    with db_cursor(commit=True) as cur:
        cur.execute(
            """INSERT INTO auth_sessions (session_id, user_id, is_admin)
               VALUES (%s, %s, %s)""",
            (session_id, user_id, is_admin),
        )
    payload = {
        "userId": user_id,
        "isAdmin": is_admin,
        "sid": session_id,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def verify_token_payload(token: str) -> Optional[dict]:
    if not JWT_SECRET:
        return None
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        return None


def verify_token(token: str) -> Optional[int]:
    payload = verify_token_payload(token)
    if not payload or not _session_is_active(payload):
        return None
    user_id = payload.get("userId")
    return int(user_id) if user_id is not None else None


def _session_is_active(payload: dict) -> bool:
    session_id = payload.get("sid")
    if session_id is None:
        return True
    if not isinstance(session_id, str):
        return False
    from .database import db_cursor

    with db_cursor() as cur:
        cur.execute(
            """SELECT session_id FROM auth_sessions
               WHERE session_id = %s AND revoked_at IS NULL LIMIT 1""",
            (session_id,),
        )
        return cur.fetchone() is not None


def revoke_session(token: str) -> None:
    payload = verify_token_payload(token)
    session_id = payload.get("sid") if payload else None
    if not isinstance(session_id, str):
        return
    from .database import db_cursor

    with db_cursor(commit=True) as cur:
        cur.execute(
            """UPDATE auth_sessions SET revoked_at = NOW()
               WHERE session_id = %s AND revoked_at IS NULL""",
            (session_id,),
        )


def require_auth(
    credentials: HTTPAuthorizationCredentials = Security(bearer_scheme),
) -> int:
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authorization token",
        )
    if AUTH_PROVIDER == "clerk":
        payload = clerk_identity(credentials)
        clerk_id = payload["sub"]
        from .database import db_cursor

        with db_cursor() as cur:
            cur.execute("SELECT id FROM users WHERE clerk_id = %s LIMIT 1", (clerk_id,))
            row = cur.fetchone()
        if not row:
            raise HTTPException(
                403,
                "Your Clerk account is not linked yet. Complete account setup or contact the administrator.",
            )
        return int(row["id"])

    payload = verify_token_payload(credentials.credentials)
    if (
        payload is None
        or (payload.get("userId") is None and not payload.get("isAdmin"))
        or not _session_is_active(payload)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )
    return int(payload.get("userId") or 0)


def require_auth_or_admin(
    credentials: HTTPAuthorizationCredentials = Security(bearer_scheme),
) -> int:
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authorization token",
        )
    payload = verify_token_payload(credentials.credentials)
    if payload and not _session_is_active(payload):
        payload = None
    if payload and payload.get("isAdmin") and payload.get("userId") in (None, 0):
        return 0
    return require_auth(credentials)


def require_admin(
    credentials: HTTPAuthorizationCredentials = Security(bearer_scheme),
) -> int:
    if not credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing authorization token")
    if AUTH_PROVIDER == "clerk":
        payload = verify_token_payload(credentials.credentials)
        if payload and not _session_is_active(payload):
            payload = None
        if payload and payload.get("isAdmin") and payload.get("userId") in (None, 0):
            return 0
        payload = clerk_identity(credentials)
        admin_ids = {
            clerk_id.strip()
            for clerk_id in os.environ.get("ADMIN_CLERK_IDS", "").split(",")
            if clerk_id.strip()
        }
        if payload["sub"] not in admin_ids:
            raise HTTPException(status_code=403, detail="Administrator access required")
        from .database import db_cursor

        with db_cursor() as cur:
            cur.execute("SELECT id FROM users WHERE clerk_id = %s LIMIT 1", (payload["sub"],))
            row = cur.fetchone()
        if not row:
            raise HTTPException(
                status_code=403,
                detail="Administrator account must be linked to a local profile.",
            )
        return int(row["id"])

    payload = verify_token_payload(credentials.credentials)
    if payload is None or not _session_is_active(payload):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    if not payload.get("isAdmin"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrator access required")
    return int(payload.get("userId") or 0)
