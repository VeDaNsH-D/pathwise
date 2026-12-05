from urllib.parse import parse_qs, urlparse

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_register_login_refresh_and_logout_flow(client: AsyncClient) -> None:
    # 1. Register
    reg_resp = await client.post(
        "/auth/register",
        json={
            "email": "student@example.com",
            "password": "StrongPassword123!",
            "name": "Ada Lovelace",
        },
    )
    assert reg_resp.status_code == 201
    reg_data = reg_resp.json()
    assert reg_data["token_type"] == "bearer"
    assert reg_data["access_token"]
    first_refresh_cookie = client.cookies.get("pathwise_refresh_token")
    assert first_refresh_cookie

    # Duplicate email fails with 409
    dup_resp = await client.post(
        "/auth/register",
        json={
            "email": "student@example.com",
            "password": "StrongPassword123!",
            "name": "Ada",
        },
    )
    assert dup_resp.status_code == 409

    # 2. Access protected /me
    me_resp = await client.get(
        "/me",
        headers={"Authorization": f"Bearer {reg_data['access_token']}"},
    )
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "student@example.com"
    assert me_resp.json()["profile"]["onboarding_completed"] is False

    # 3. Refresh rotates cookie
    refresh_resp = await client.post("/auth/refresh")
    assert refresh_resp.status_code == 200
    second_refresh_cookie = client.cookies.get("pathwise_refresh_token")
    assert second_refresh_cookie
    assert second_refresh_cookie != first_refresh_cookie

    # 4. Reusing old refresh token triggers reuse detection (401)
    client.cookies.set("pathwise_refresh_token", first_refresh_cookie)
    reuse_resp = await client.post("/auth/refresh")
    assert reuse_resp.status_code == 401

    # 5. Login works and issues new tokens
    login_resp = await client.post(
        "/auth/login",
        json={"email": "student@example.com", "password": "StrongPassword123!"},
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["access_token"]

    # Wrong password rejected
    bad_login = await client.post(
        "/auth/login",
        json={"email": "student@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # 6. Logout clears cookie and revokes refresh token
    logout_resp = await client.post("/auth/logout")
    assert logout_resp.status_code == 204
    after_logout_refresh = await client.post("/auth/refresh")
    assert after_logout_refresh.status_code == 401


@pytest.mark.asyncio
async def test_onboarding_update_and_delete_me(client: AsyncClient) -> None:
    reg_resp = await client.post(
        "/auth/register",
        json={
            "email": "learner@example.com",
            "password": "StrongPassword123!",
            "name": "Grace Hopper",
        },
    )
    token = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Unauthenticated /me rejected
    assert (await client.get("/me")).status_code == 401

    # Complete onboarding
    onboard_resp = await client.post(
        "/me/onboarding",
        headers=headers,
        json={
            "level": "Undergraduate",
            "subjects": ["Algorithms", "Linear Algebra"],
            "goals": "Ace midterm exams",
            "preferred_format": "practice",
            "daily_hours": 2.5,
        },
    )
    assert onboard_resp.status_code == 200
    profile = onboard_resp.json()["profile"]
    assert profile["onboarding_completed"] is True
    assert profile["subjects"] == ["Algorithms", "Linear Algebra"]
    assert profile["daily_hours"] == 2.5

    # Update /me
    put_resp = await client.put(
        "/me",
        headers=headers,
        json={"name": "Rear Admiral Hopper", "daily_hours": 3.0},
    )
    assert put_resp.status_code == 200
    assert put_resp.json()["name"] == "Rear Admiral Hopper"
    assert put_resp.json()["profile"]["daily_hours"] == 3.0

    # Delete /me
    del_resp = await client.delete("/me", headers=headers)
    assert del_resp.status_code == 204
    assert (await client.get("/me", headers=headers)).status_code == 401


@pytest.mark.asyncio
async def test_google_oauth_pkce_flow(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    login_resp = await client.get("/auth/google/login", follow_redirects=False)
    assert login_resp.status_code == 302
    location = login_resp.headers["location"]
    parsed = urlparse(location)
    query = parse_qs(parsed.query)
    assert parsed.netloc == "accounts.google.com"
    assert query["code_challenge_method"] == ["S256"]
    assert "state" in query
    state = query["state"][0]

    async def fake_fetch_userinfo(code: str, code_verifier: str) -> dict[str, object]:
        assert code == "mock-code"
        assert code_verifier
        return {
            "sub": "google-sub-12345",
            "email": "oauth.student@example.com",
            "email_verified": True,
            "name": "OAuth Student",
        }

    monkeypatch.setattr("app.routers.auth._fetch_google_userinfo", fake_fetch_userinfo)

    cb_resp = await client.get(
        f"/auth/google/callback?code=mock-code&state={state}",
        follow_redirects=False,
    )
    assert cb_resp.status_code == 302
    cb_location = cb_resp.headers["location"]
    assert cb_location.startswith("http://localhost:3000/auth/callback?code=")
    assert client.cookies.get("pathwise_refresh_token")

    # Frontend callback exchanges one-time code for access token
    exchange_code = parse_qs(urlparse(cb_location).query)["code"][0]
    ex_resp = await client.post("/auth/exchange", json={"code": exchange_code})
    assert ex_resp.status_code == 200
    token = ex_resp.json()["access_token"]
    me_resp = await client.get("/me", headers={"Authorization": f"Bearer {token}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "oauth.student@example.com"
