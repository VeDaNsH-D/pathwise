import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_quiz_generate_submit_and_user_isolation(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    reg_a = await client.post(
        "/auth/register",
        json={"email": "quiz_a@example.com", "password": "Password123!", "name": "Quiz A"},
    )
    headers_a = {"Authorization": f"Bearer {reg_a.json()['access_token']}"}

    reg_b = await client.post(
        "/auth/register",
        json={"email": "quiz_b@example.com", "password": "Password123!", "name": "Quiz B"},
    )
    headers_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}

    async def fake_embed_query(text: str) -> list[float]:
        return [0.2] * 768

    async def fake_generate_quiz(**kwargs: object) -> tuple[str, list[dict[str, object]]]:
        return (
            "Binary Trees Quiz",
            [
                {
                    "id": "q1",
                    "question": "What is the root of a tree?",
                    "options": ["Top node", "Leaf node", "Edge", "Cycle"],
                    "correct_index": 0,
                    "hint": "Every tree starts from one designated node.",
                    "explanation": "The root is the topmost node with no parent.",
                    "source_citation": "notes.pdf, p.1",
                },
                {
                    "id": "q2",
                    "question": "Max children of a binary tree node?",
                    "options": ["1", "2", "3", "Unlimited"],
                    "correct_index": 1,
                    "hint": "Binary means two.",
                    "explanation": "Each node in a binary tree has at most 2 children.",
                    "source_citation": None,
                },
            ],
        )

    monkeypatch.setattr("app.routers.quiz.embed_query", fake_embed_query)
    monkeypatch.setattr("app.routers.quiz.generate_quiz_questions", fake_generate_quiz)

    gen_resp = await client.post(
        "/quizzes/generate",
        headers=headers_a,
        json={"topic": "Binary Trees", "difficulty": "medium", "num_questions": 3},
    )
    assert gen_resp.status_code == 201
    quiz = gen_resp.json()
    assert quiz["title"] == "Binary Trees Quiz"
    assert len(quiz["questions"]) == 2
    quiz_id = quiz["id"]

    # User A sees quiz; User B gets 404
    assert len((await client.get("/quizzes", headers=headers_a)).json()) == 1
    assert (await client.get("/quizzes", headers=headers_b)).json() == []
    assert (await client.get(f"/quizzes/{quiz_id}", headers=headers_b)).status_code == 404

    # Submit answers (1 right, 1 wrong -> score 1/2 = 50%)
    sub_resp = await client.post(
        f"/quizzes/{quiz_id}/submit",
        headers=headers_a,
        json={"answers": {"q1": 0, "q2": 3}},
    )
    assert sub_resp.status_code == 200
    sub_data = sub_resp.json()
    assert sub_data["score"] == 1
    assert sub_data["total_questions"] == 2
    assert sub_data["percentage"] == 50
