from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient

from app.services.diagrams.generator import validate_markmap, validate_mermaid
from app.services.planner.scheduler import sm2_next


def test_diagram_validators_and_sm2() -> None:
    assert validate_mermaid('flowchart TD\n  A["Start"] --> B["End"]') is True
    assert validate_mermaid("not a mermaid diagram") is False

    assert validate_markmap("# Physics\n## Mechanics\n- Newton") is True
    assert validate_markmap("Plain text without headings") is False

    reps1, ef1, int1 = sm2_next(repetitions=0, ease_factor=2.5, interval_days=1, quality=5)
    assert (reps1, int1) == (1, 1)
    assert ef1 >= 2.5

    reps2, ef2, int2 = sm2_next(repetitions=reps1, ease_factor=ef1, interval_days=int1, quality=4)
    assert (reps2, int2) == (2, 6)

    # Low quality resets repetitions
    reps_fail, _, int_fail = sm2_next(
        repetitions=reps2, ease_factor=ef2, interval_days=int2, quality=2
    )
    assert (reps_fail, int_fail) == (0, 1)


@pytest.mark.asyncio
async def test_recommendations_and_interactions(client: AsyncClient) -> None:
    reg = await client.post(
        "/auth/register",
        json={"email": "rec@example.com", "password": "Password123!", "name": "Rec Student"},
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Free filter returns only free curated courses
    free_resp = await client.get("/recommendations?topic=python&free=free", headers=headers)
    assert free_resp.status_code == 200
    free_items = free_resp.json()
    assert len(free_items) > 0
    assert all(item["is_free"] is True for item in free_items)

    # Paid filter returns only paid courses
    paid_resp = await client.get("/recommendations?free=paid", headers=headers)
    assert paid_resp.status_code == 200
    paid_items = paid_resp.json()
    assert len(paid_items) > 0
    assert all(item["is_free"] is False for item in paid_items)

    # Record interaction
    target_id = free_items[0]["id"]
    inter_resp = await client.post(
        "/interactions",
        headers=headers,
        json={"resource_id": target_id, "action": "like"},
    )
    assert inter_resp.status_code == 201
    assert inter_resp.json()["action"] == "like"


@pytest.mark.asyncio
async def test_diagrams_generation_and_user_isolation(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    reg_a = await client.post(
        "/auth/register",
        json={"email": "diag_a@example.com", "password": "Password123!", "name": "Diag A"},
    )
    headers_a = {"Authorization": f"Bearer {reg_a.json()['access_token']}"}

    reg_b = await client.post(
        "/auth/register",
        json={"email": "diag_b@example.com", "password": "Password123!", "name": "Diag B"},
    )
    headers_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}

    async def fake_diagram(kind: str, context_text: str) -> tuple[str, str]:
        if kind == "flowchart":
            return "Binary Search Flow", 'flowchart TD\n  A["Mid"] --> B["Compare"]'
        return "Binary Search Map", "# Binary Search\n## Complexity\n- O(log n)"

    monkeypatch.setattr("app.routers.diagrams.generate_diagram_source", fake_diagram)

    fc_resp = await client.post(
        "/diagrams/flowchart",
        headers=headers_a,
        json={"topic": "Binary search algorithm"},
    )
    assert fc_resp.status_code == 201
    assert fc_resp.json()["type"] == "flowchart"

    mm_resp = await client.post(
        "/diagrams/mindmap",
        headers=headers_a,
        json={"topic": "Binary search algorithm"},
    )
    assert mm_resp.status_code == 201
    assert mm_resp.json()["type"] == "mindmap"

    # User A sees 2 diagrams; User B sees 0
    assert len((await client.get("/diagrams", headers=headers_a)).json()) == 2
    assert (await client.get("/diagrams", headers=headers_b)).json() == []


@pytest.mark.asyncio
async def test_planner_sm2_reschedule_and_ics(client: AsyncClient) -> None:
    reg_a = await client.post(
        "/auth/register",
        json={"email": "plan_a@example.com", "password": "Password123!", "name": "Plan A"},
    )
    headers_a = {"Authorization": f"Bearer {reg_a.json()['access_token']}"}

    reg_b = await client.post(
        "/auth/register",
        json={"email": "plan_b@example.com", "password": "Password123!", "name": "Plan B"},
    )
    headers_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}

    exam_date = (datetime.now(UTC).date() + timedelta(days=5)).isoformat()
    gen_resp = await client.post(
        "/plans/generate",
        headers=headers_a,
        json={
            "goal": "Master Graph Algorithms",
            "exam_date": exam_date,
            "daily_hours": 2.0,
            "weak_topics": ["Dijkstra"],
        },
    )
    assert gen_resp.status_code == 201
    plan = gen_resp.json()
    assert len(plan["items"]) >= 4

    today_resp = await client.get("/plans/today", headers=headers_a)
    assert today_resp.status_code == 200
    assert len(today_resp.json()) >= 1

    first_item_id = plan["items"][0]["id"]
    second_item_id = plan["items"][1]["id"]

    # Complete first item -> schedules SM-2 revision
    comp_resp = await client.patch(
        f"/plan-items/{first_item_id}",
        headers=headers_a,
        json={"status": "completed", "quality": 5},
    )
    assert comp_resp.status_code == 200
    assert comp_resp.json()["status"] == "completed"
    assert comp_resp.json()["repetitions"] == 1
    assert comp_resp.json()["next_review_at"] is not None

    # Miss second item -> auto-reschedules to pending tomorrow
    miss_resp = await client.patch(
        f"/plan-items/{second_item_id}",
        headers=headers_a,
        json={"status": "missed"},
    )
    assert miss_resp.status_code == 200
    assert miss_resp.json()["status"] == "pending"

    # Export .ics
    ics_resp = await client.get(f"/plans/{plan['id']}/ics", headers=headers_a)
    assert ics_resp.status_code == 200
    assert "BEGIN:VCALENDAR" in ics_resp.text
    assert "BEGIN:VEVENT" in ics_resp.text

    # User B cannot access User A's plan
    assert (await client.get(f"/plans/{plan['id']}/ics", headers=headers_b)).status_code == 404
