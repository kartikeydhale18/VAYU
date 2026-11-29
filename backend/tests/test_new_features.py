import base64
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
import httpx
import pytest

from backend.app.jobs.daily_briefing import build_briefing_email
from backend.app.services.community_service import get_pin_spike_alert
from backend.app.services.grap_service import get_grap_status
from backend.app.services.routine_service import get_thirty_day_trend
from backend.app.services.sky_service import analyze_sky_image


def test_grap_stages_and_vulnerability_tailoring():
    s0 = get_grap_status(90, [])
    assert s0["stage"] == 0
    s1 = get_grap_status(250, [])
    assert s1["stage"] == 1
    s2 = get_grap_status(350, ["asthma"])
    assert s2["stage"] == 2
    assert any("sensitive" in a.lower() for a in s2["actions"])
    s3 = get_grap_status(425, ["asthma"])
    assert s3["stage"] == 3
    s4 = get_grap_status(480, ["copd_heart"])
    assert s4["stage"] == 4


@pytest.mark.asyncio
async def test_sky_check_physics_override_and_fallback(client):
    tiny_png_b64 = base64.b64encode(b"\x89PNG\r\n\x1a\nfakepng").decode("ascii")

    # 1. Even if Gemini says "clean_fog", high live PM2.5 (180) must override to smog_mixed_fog
    high_aqi = {"cpcb_naqi": 340, "raw_pollutants": {"pm2_5": 180.0}}
    gem_resp = httpx.Response(
        200,
        json={"candidates": [{"content": {"parts": [{"text": '{"label": "clean_fog", "note": "White mist visible."}'}]}}]},
        request=httpx.Request("POST", "https://generativelanguage.googleapis.com"),
    )
    with patch("backend.app.services.sky_service.get_live_aqi", AsyncMock(return_value=high_aqi)), \
         patch("backend.app.services.sky_service.settings.GEMINI_API_KEY", "test-key"), \
         patch("httpx.AsyncClient.post", AsyncMock(return_value=gem_resp)):
        verdict = await analyze_sky_image(tiny_png_b64, "image/png", 28.61, 77.21)
    assert verdict["classification"] == "smog_mixed_fog"
    assert verdict["is_safe_air"] is False
    assert verdict["used_ai"] is True

    # 2. If Gemini returns 429, deterministic PM2.5 fallback still works
    clean_aqi = {"cpcb_naqi": 55, "raw_pollutants": {"pm2_5": 32.0}}
    with patch("backend.app.services.sky_service.get_live_aqi", AsyncMock(return_value=clean_aqi)), \
         patch("backend.app.services.sky_service.settings.GEMINI_API_KEY", "test-key"), \
         patch("httpx.AsyncClient.post", AsyncMock(return_value=httpx.Response(429, request=httpx.Request("POST", "https://example.com")))):
        fallback = await analyze_sky_image(tiny_png_b64, "image/png", 18.52, 73.85)
    assert fallback["classification"] == "clean_fog"
    assert fallback["is_safe_air"] is True
    assert fallback["used_ai"] is False

    # 3. Invalid base64 rejected with 422 on endpoint
    bad_res = await client.post(
        "/api/v1/env/sky-check",
        json={"image_base64": "!!!not-base64!!!", "mime_type": "image/jpeg", "lat": 18.52, "lon": 73.85},
    )
    assert bad_res.status_code == 422


@pytest.mark.asyncio
async def test_grap_endpoint_and_community_spike_alert(client):
    grap_res = await client.get("/api/v1/env/grap?naqi=435&vulnerabilities=asthma")
    assert grap_res.status_code == 200
    assert grap_res.json()["stage"] == 3

    mock_db_spike = SimpleNamespace(execute=AsyncMock(return_value=MagicMock(scalar_one=MagicMock(return_value=2))))
    spike = await get_pin_spike_alert(mock_db_spike, "110001")
    assert spike["spike_active"] is True
    assert spike["recent_spike_count_1h"] == 2

    mock_db_calm = SimpleNamespace(execute=AsyncMock(return_value=MagicMock(scalar_one=MagicMock(return_value=1))))
    calm = await get_pin_spike_alert(mock_db_calm, "110001")
    assert calm["spike_active"] is False

    with patch("backend.app.routers.community.get_pin_spike_alert", AsyncMock(return_value=spike)):
        alert_res = await client.get("/api/v1/community/alerts?pin_code=110001")
    assert alert_res.status_code == 200
    assert alert_res.json()["spike_active"] is True


@pytest.mark.asyncio
async def test_daily_briefing_email_and_thirty_day_trend(client):
    msg = build_briefing_email(
        recipient_email="family@example.com",
        city="Delhi",
        pin_code="110001",
        naqi=420,
        category="Severe",
        safest_window=None,
        vulnerabilities=["asthma"],
    )
    assert "GRAP Stage III" in msg["Subject"]
    assert "Keep windows sealed today" in msg.get_content()

    # Trend endpoint requires auth
    unauth = await client.get("/api/v1/routines/trend")
    assert unauth.status_code == 401

    now = datetime.now(timezone.utc)
    fake_logs = [
        SimpleNamespace(created_at=now, co2_saved_kg=1.4, inr_saved=70.0, cigarettes_avoided=1.5),
        SimpleNamespace(created_at=now, co2_saved_kg=0.6, inr_saved=30.0, cigarettes_avoided=0.5),
    ]
    mock_db = SimpleNamespace(
        execute=AsyncMock(return_value=MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=fake_logs)))))
    )
    trend = await get_thirty_day_trend(mock_db, "hh-1")
    assert trend["total_actions"] == 2
    assert trend["total_co2_saved_kg"] == 2.0
    assert trend["total_inr_saved"] == 100.0
    assert trend["total_cigarettes_avoided"] == 2.0
    assert len(trend["days"]) == 1
