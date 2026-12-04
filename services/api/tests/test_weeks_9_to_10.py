import pytest
from httpx import AsyncClient

from app.core.rate_limit import _check_bucket


class _FakeTranscriber:
    async def transcribe(self, audio_bytes: bytes, mime_type: str) -> str:
        assert audio_bytes == b"fake-audio-bytes"
        assert mime_type == "audio/webm"
        return "What is Newton's second law?"


@pytest.mark.asyncio
async def test_voice_transcribe_and_security_headers(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    reg = await client.post(
        "/auth/register",
        json={"email": "voice@example.com", "password": "Password123!", "name": "Voice User"},
    )
    assert reg.headers.get("x-content-type-options") == "nosniff"
    assert reg.headers.get("x-frame-options") == "DENY"
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    monkeypatch.setattr(
        "app.routers.voice.get_voice_transcriber", lambda: _FakeTranscriber()
    )

    ok_resp = await client.post(
        "/voice/transcribe",
        headers=headers,
        files={"file": ("clip.webm", b"fake-audio-bytes", "audio/webm")},
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["text"] == "What is Newton's second law?"

    bad_type = await client.post(
        "/voice/transcribe",
        headers=headers,
        files={"file": ("clip.txt", b"hello", "text/plain")},
    )
    assert bad_type.status_code == 415


@pytest.mark.asyncio
async def test_rate_limiter_enforces_429(client: AsyncClient) -> None:
    for _ in range(15):
        _check_bucket("ip:login:127.0.0.1", max_requests=15, window_seconds=60)

    resp = await client.post(
        "/auth/login",
        json={"email": "nobody@example.com", "password": "Password123!"},
    )
    assert resp.status_code == 429
    assert "retry-after" in resp.headers


@pytest.mark.asyncio
async def test_agora_session_and_screen_chat(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    reg = await client.post(
        "/auth/register",
        json={"email": "agora@example.com", "password": "Password123!", "name": "Agora User"},
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Unconfigured Agora returns enabled=False cleanly
    monkeypatch.setenv("AGORA_APP_ID", "")
    monkeypatch.setenv("AGORA_APP_CERTIFICATE", "")
    from app.core.config import get_settings

    get_settings.cache_clear()
    agora_off = await client.post("/voice/agora/session", headers=headers)
    assert agora_off.status_code == 200
    assert agora_off.json()["enabled"] is False

    # Configured Agora generates RTC token
    monkeypatch.setenv("AGORA_APP_ID", "0123456789abcdef0123456789abcdef")
    monkeypatch.setenv("AGORA_APP_CERTIFICATE", "fedcba9876543210fedcba9876543210")
    get_settings.cache_clear()
    agora_on = await client.post("/voice/agora/session", headers=headers)
    assert agora_on.status_code == 200
    assert agora_on.json()["enabled"] is True
    assert agora_on.json()["token"].startswith("006")
    get_settings.cache_clear()
