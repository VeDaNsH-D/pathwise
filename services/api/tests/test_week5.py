from collections.abc import AsyncGenerator

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.routers.dashboard import clear_dashboard_cache
from app.services.export.pdf import _clean_latex_math


@pytest.mark.asyncio
async def test_dashboard_feedback_and_pdf_export(
    client: AsyncClient,
    db_session: AsyncSession,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    clear_dashboard_cache()

    reg_a = await client.post(
        "/auth/register",
        json={"email": "w5_a@example.com", "password": "Password123!", "name": "Student A"},
    )
    headers_a = {"Authorization": f"Bearer {reg_a.json()['access_token']}"}

    reg_b = await client.post(
        "/auth/register",
        json={"email": "w5_b@example.com", "password": "Password123!", "name": "Student B"},
    )
    headers_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}

    async def fake_embed_query(text: str) -> list[float]:
        return [0.1] * 768

    async def fake_stream(**kwargs: object) -> AsyncGenerator[str, None]:
        yield "Here is a step-by-step explanation."

    async def fake_notes(title: str, messages: list[object]) -> str:
        return "Key Concepts:\n- Step-by-step explanation."

    monkeypatch.setattr("app.routers.chat.embed_query", fake_embed_query)
    monkeypatch.setattr("app.routers.chat.stream_tutor_response", fake_stream)
    monkeypatch.setattr("app.routers.chat.generate_study_notes_summary", fake_notes)

    # Create a conversation via /chat
    chat_resp = await client.post(
        "/chat",
        headers=headers_a,
        json={"message": "Explain recursion"},
    )
    assert chat_resp.status_code == 200

    convs = (await client.get("/conversations", headers=headers_a)).json()
    conv_id = convs[0]["id"]
    detail = (await client.get(f"/conversations/{conv_id}", headers=headers_a)).json()
    assistant_msg_id = detail["messages"][1]["id"]

    # 1. Dashboard summary
    dash_resp = await client.get("/dashboard/summary", headers=headers_a)
    assert dash_resp.status_code == 200
    dash = dash_resp.json()
    assert dash["learning_streak"] >= 1
    assert len(dash["recent_chats"]) == 1
    assert len(dash["weekly_activity"]) == 7

    # 2. Feedback on message (User A succeeds, User B gets 404)
    fb_b = await client.post(
        "/feedback",
        headers=headers_b,
        json={"target_type": "message", "target_id": assistant_msg_id, "rating": -1},
    )
    assert fb_b.status_code == 404

    fb_a = await client.post(
        "/feedback",
        headers=headers_a,
        json={
            "target_type": "message",
            "target_id": assistant_msg_id,
            "rating": -1,
            "tags": ["too_hard"],
            "comment": "Need simpler example",
        },
    )
    assert fb_a.status_code == 201
    assert fb_a.json()["tags"] == ["too_hard"]

    # Global product feedback
    fb_prod = await client.post(
        "/feedback",
        headers=headers_a,
        json={"target_type": "product", "rating": 5, "comment": "Very helpful!"},
    )
    assert fb_prod.status_code == 201
    assert len((await client.get("/feedback", headers=headers_a)).json()) == 2

    # 3. Export PDF (full + summary + user isolation)
    exp_full = await client.post(
        f"/conversations/{conv_id}/export",
        headers=headers_a,
        json={"mode": "full"},
    )
    assert exp_full.status_code == 200
    assert exp_full.headers["content-type"] == "application/pdf"
    assert exp_full.content.startswith(b"%PDF-")

    exp_summary = await client.post(
        f"/conversations/{conv_id}/export",
        headers=headers_a,
        json={"mode": "summary"},
    )
    assert exp_summary.status_code == 200
    assert exp_summary.content.startswith(b"%PDF-")

    exp_b = await client.post(
        f"/conversations/{conv_id}/export",
        headers=headers_b,
        json={"mode": "full"},
    )
    assert exp_b.status_code == 404

    assert _clean_latex_math("Height ($h$), $n \\ge 0$, ($T_1, ..., T_n$)") == (
        "Height (h), n ≥ 0, (T1, ..., Tn)"
    )
