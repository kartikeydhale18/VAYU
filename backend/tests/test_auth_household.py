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
