import base64
import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from app.core.config import get_settings

_password_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against an Argon2id hash."""
    try:
        return _password_hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def create_access_token(user_id: uuid.UUID) -> tuple[str, int]:
    """Create a short-lived JWT access token and return (token, expires_in_seconds)."""
    settings = get_settings()
    now = datetime.now(UTC)
    expires_delta = timedelta(minutes=settings.JWT_ACCESS_EXPIRE_MINUTES)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "type": "access",
        "iat": now,
        "exp": now + expires_delta,
    }
    token = jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)
    return token, int(expires_delta.total_seconds())


def decode_access_token(token: str) -> uuid.UUID | None:
    """Decode and validate an access JWT, returning the user UUID or None."""
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except jwt.PyJWTError:
        return None

    if payload.get("type") != "access":
        return None

    sub = payload.get("sub")
    if not isinstance(sub, str):
        return None

    try:
        return uuid.UUID(sub)
    except ValueError:
        return None


def generate_refresh_token() -> str:
    """Generate a high-entropy opaque refresh token."""
    return secrets.token_urlsafe(48)


def hash_refresh_token(token: str) -> str:
    """Hash a refresh token with SHA-256 for database storage."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def generate_pkce_pair() -> tuple[str, str]:
    """Return (code_verifier, code_challenge) using S256 for OAuth 2.0 PKCE."""
    code_verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    code_challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return code_verifier, code_challenge


def create_oauth_state_token(state: str, code_verifier: str) -> str:
    """Sign short-lived OAuth state + PKCE code_verifier in a JWT for cookie storage."""
    settings = get_settings()
    now = datetime.now(UTC)
    payload = {
        "state": state,
        "code_verifier": code_verifier,
        "type": "oauth_state",
        "iat": now,
        "exp": now + timedelta(minutes=10),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_oauth_state_token(token: str) -> tuple[str, str] | None:
    """Verify OAuth state cookie JWT and return (state, code_verifier) or None."""
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except jwt.PyJWTError:
        return None

    if payload.get("type") != "oauth_state":
        return None
    state = payload.get("state")
    code_verifier = payload.get("code_verifier")
    if not isinstance(state, str) or not isinstance(code_verifier, str):
        return None
    return state, code_verifier


def create_oauth_exchange_code(user_id: uuid.UUID) -> str:
    """Create a 60-second single-purpose code for OAuth callback token exchange."""
    settings = get_settings()
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "type": "oauth_exchange",
        "iat": now,
        "exp": now + timedelta(seconds=60),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_oauth_exchange_code(code: str) -> uuid.UUID | None:
    """Validate a 60-second OAuth exchange code and return the user UUID."""
    settings = get_settings()
    try:
        payload = jwt.decode(
            code,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except jwt.PyJWTError:
        return None

    if payload.get("type") != "oauth_exchange":
        return None
    sub = payload.get("sub")
    if not isinstance(sub, str):
        return None
    try:
        return uuid.UUID(sub)
    except ValueError:
        return None
