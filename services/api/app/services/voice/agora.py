import base64
import hashlib
import hmac
import struct
import time
import uuid
import zlib

from pydantic import BaseModel

from app.core.config import get_settings


class AgoraSessionOut(BaseModel):
    enabled: bool
    provider: str
    app_id: str | None = None
    channel: str
    uid: int
    token: str | None = None
    expires_at: int | None = None
    message: str


def _pack_string(value: bytes) -> bytes:
    return struct.pack("<H", len(value)) + value


def _pack_map_uint32(mapping: dict[int, int]) -> bytes:
    out = struct.pack("<H", len(mapping))
    for k, v in sorted(mapping.items()):
        out += struct.pack("<HI", k, v)
    return out


def build_agora_rtc_token(
    app_id: str,
    app_certificate: str,
    channel_name: str,
    uid: int,
    ttl_seconds: int = 3600,
) -> tuple[str, int]:
    """Build an Agora RTC AccessToken v006 for a channel + integer UID."""
    issue_ts = int(time.time())
    expire_ts = issue_ts + ttl_seconds
    salt = int.from_bytes(uuid.uuid4().bytes[:4], "little")
    uid_bytes = str(uid).encode("utf-8")
    channel_bytes = channel_name.encode("utf-8")

    # Privileges: 1=JoinChannel, 2=PublishAudio, 3=PublishVideo, 4=PublishData
    privileges = {1: expire_ts, 2: expire_ts, 3: expire_ts, 4: expire_ts}
    msg = (
        struct.pack("<II", salt, issue_ts)
        + _pack_map_uint32(privileges)
    )

    to_sign = app_id.encode("utf-8") + channel_bytes + uid_bytes + msg
    signature = hmac.new(
        app_certificate.encode("utf-8"),
        to_sign,
        hashlib.sha256,
    ).digest()

    crc_channel = zlib.crc32(channel_bytes) & 0xFFFFFFFF
    crc_uid = zlib.crc32(uid_bytes) & 0xFFFFFFFF

    content = (
        _pack_string(signature)
        + struct.pack("<II", crc_channel, crc_uid)
        + _pack_string(msg)
    )
    version = "006"
    token = f"{version}{app_id}{base64.b64encode(content).decode('utf-8')}"
    return token, expire_ts


def create_agora_voice_session(user_id: uuid.UUID) -> AgoraSessionOut:
    """Create an Agora RTC voice session if Agora credentials are configured."""
    settings = get_settings()
    channel = f"pathwise-{str(user_id).replace('-', '')[:12]}"
    uid = int.from_bytes(user_id.bytes[:4], "big") & 0x7FFFFFFF

    if not settings.AGORA_APP_ID or not settings.AGORA_APP_CERTIFICATE:
        return AgoraSessionOut(
            enabled=False,
            provider="agora",
            channel=channel,
            uid=uid,
            message=(
                "Agora credentials (AGORA_APP_ID / AGORA_APP_CERTIFICATE) are not set yet. "
                "Using free-tier Gemini audio + browser speech in the meantime."
            ),
        )

    token, expires_at = build_agora_rtc_token(
        app_id=settings.AGORA_APP_ID,
        app_certificate=settings.AGORA_APP_CERTIFICATE,
        channel_name=channel,
        uid=uid,
    )
    return AgoraSessionOut(
        enabled=True,
        provider="agora",
        app_id=settings.AGORA_APP_ID,
        channel=channel,
        uid=uid,
        token=token,
        expires_at=expires_at,
        message="Agora RTC voice session ready.",
    )
