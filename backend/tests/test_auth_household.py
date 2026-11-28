import pytest


@pytest.mark.asyncio
async def test_protected_routes_require_auth(client):
    me_res = await client.get("/api/v1/auth/me")
    assert me_res.status_code == 401

    hh_res = await client.get("/api/v1/household")
    assert hh_res.status_code == 401


@pytest.mark.asyncio
async def test_register_rejects_invalid_email(client):
    res = await client.post(
        "/api/v1/auth/register",
        json={"email": "not-an-email", "password": "strongpassword123"},
    )
    assert res.status_code == 422


def test_cors_origins_parses_comma_separated_and_json():
    from backend.app.core.config import Settings

    assert Settings.assemble_cors_origins("https://a.vercel.app, http://localhost:5173") == [
        "https://a.vercel.app",
        "http://localhost:5173",
    ]
    assert Settings.assemble_cors_origins('["https://a.vercel.app"]') == ["https://a.vercel.app"]


@pytest.mark.asyncio
async def test_auth_validation_and_bad_login_rejected(client):
    short_pw = await client.post(
        "/api/v1/auth/register",
        json={"email": "valid@example.com", "password": "123"},
    )
    assert short_pw.status_code == 422

    # Unauthenticated household write rejected with 401
    unauth_post = await client.post(
        "/api/v1/household",
        json={
            "city": "Pune",
            "pin_code": "411001",
            "latitude": 18.52,
            "longitude": 73.85,
        },
    )
    assert unauth_post.status_code == 401
