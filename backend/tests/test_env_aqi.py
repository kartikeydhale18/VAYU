from datetime import datetime, timedelta, timezone
from unittest.mock import patch
import httpx
import pytest

from backend.app.services import env_service
from backend.app.services.env_service import (
    calculate_cpcb_naqi,
    get_demo_smog_data,
    get_live_aqi,
)


@pytest.fixture(autouse=True)
def _clear_aqi_memory_cache():
    env_service._memory_aqi_cache.clear()
    yield
    env_service._memory_aqi_cache.clear()


@pytest.mark.parametrize(
    "pm25,pm10,expected_category,expected_severe",
    [
        (15.0, 30.0, "Good", False),
        (45.0, 80.0, "Satisfactory", False),
        (75.0, 140.0, "Moderate", False),
        (105.0, 200.0, "Poor", False),
        (180.0, 300.0, "Very Poor", False),
        (320.0, 460.0, "Severe", True),
    ],
)
def test_calculate_cpcb_naqi_categories(pm25, pm10, expected_category, expected_severe):
    res = calculate_cpcb_naqi(pm25, pm10)
    assert res["category"] == expected_category
    assert res["severe_smog"] is expected_severe
    assert 0 <= res["cpcb_naqi"] <= 500


def test_calculate_cpcb_naqi_dominant_pollutant_and_clamping():
    # High PM10 with low PM2.5 -> PM10 dominates
    res_pm10 = calculate_cpcb_naqi(pm25=10.0, pm10=380.0)
    assert res_pm10["dominant_pollutant"] == "PM10"

    # Extreme values clamp at 500
    res_max = calculate_cpcb_naqi(pm25=999.0, pm10=999.0)
    assert res_max["cpcb_naqi"] == 500
    assert res_max["category"] == "Severe"

    # Zero/negative clamp at 0
    res_min = calculate_cpcb_naqi(pm25=0.0, pm10=-5.0)
    assert res_min["cpcb_naqi"] == 0


def test_get_demo_smog_data_shape():
    data = get_demo_smog_data(18.5204, 73.8567)
    assert data["grid_lat"] == 18.52
    assert data["grid_lon"] == 73.86
    assert data["cpcb_naqi"] == 435
    assert data["category"] == "Severe"
    assert data["severe_smog"] is True
    assert data["is_demo"] is True
    assert len(data["hourly_forecast"]) == 24


@pytest.mark.asyncio
async def test_get_live_aqi_open_meteo_success():
    mock_payload = {
        "current": {"pm2_5": 65.0, "pm10": 110.0, "nitrogen_dioxide": 25.0},
        "hourly": {
            "time": [f"2026-11-27T{h:02d}:00" for h in range(24)],
            "pm2_5": [60.0 + (h % 5) for h in range(24)],
            "pm10": [100.0 + (h % 10) for h in range(24)],
        },
    }
    transport = httpx.MockTransport(
        lambda request: httpx.Response(200, json=mock_payload)
    )
    async with httpx.AsyncClient(transport=transport) as mock_client:
        with patch("backend.app.services.env_service.get_http_client", return_value=mock_client):
            result = await get_live_aqi(lat=18.5204, lon=73.8567, demo_smog=False, db=None)

    assert result["grid_lat"] == 18.52
    assert result["grid_lon"] == 73.86
    assert result["is_stale"] is False
    assert result["is_demo"] is False
    assert result["raw_pollutants"]["pm2_5"] == 65.0
    assert len(result["hourly_forecast"]) == 24


@pytest.mark.asyncio
async def test_get_live_aqi_open_meteo_timeout_fallback():
    def _raise_timeout(request):
        raise httpx.ReadTimeout("Timed out", request=request)

    transport = httpx.MockTransport(_raise_timeout)
    async with httpx.AsyncClient(transport=transport) as mock_client:
        with patch("backend.app.services.env_service.get_http_client", return_value=mock_client):
            result = await get_live_aqi(lat=28.6139, lon=77.2090, demo_smog=False, db=None)

    assert result["is_stale"] is True
    assert result["from_cache"] is False
    assert result["cpcb_naqi"] > 0


@pytest.mark.asyncio
async def test_get_live_aqi_uses_expired_l1_on_timeout():
    expired_ts = datetime.now(timezone.utc) - timedelta(hours=2)
    env_service._memory_aqi_cache[(28.61, 77.21)] = (
        expired_ts,
        {
            "grid_lat": 28.61,
            "grid_lon": 77.21,
            "cpcb_naqi": 420,
            "category": "Severe",
            "dominant_pollutant": "PM2.5",
            "color": "#581C87",
            "badge_class": "bg-purple-900",
            "health_impact": "Severe",
            "severe_smog": True,
            "is_demo": False,
            "is_stale": False,
            "from_cache": False,
            "raw_pollutants": {"pm2_5": 310.0, "pm10": 440.0, "nitrogen_dioxide": 60.0},
            "hourly_forecast": [],
            "updated_at": expired_ts.isoformat(),
        },
    )

    def _raise_timeout(request):
        raise httpx.ReadTimeout("Timed out", request=request)

    transport = httpx.MockTransport(_raise_timeout)
    async with httpx.AsyncClient(transport=transport) as mock_client:
        with patch("backend.app.services.env_service.get_http_client", return_value=mock_client):
            result = await get_live_aqi(lat=28.6139, lon=77.2090, demo_smog=False, db=None)

    assert result["is_stale"] is True
    assert result["from_cache"] is True
    assert result["cpcb_naqi"] == 420


def test_memory_cache_ignores_older_timestamp_and_retains_expired():
    now = datetime.now(timezone.utc)
    older = now - timedelta(hours=2)
    env_service._set_memory_cache((18.52, 73.86), now, {"cpcb_naqi": 150})
    # Attempt to overwrite with an older DB record -> must be ignored
    env_service._set_memory_cache((18.52, 73.86), older, {"cpcb_naqi": 80})
    assert env_service._memory_aqi_cache[(18.52, 73.86)][1]["cpcb_naqi"] == 150

    # Writing another grid must NOT evict expired entries while below capacity
    env_service._set_memory_cache((19.08, 72.88), older, {"cpcb_naqi": 95})
    env_service._set_memory_cache((28.61, 77.21), now, {"cpcb_naqi": 220})
    assert (19.08, 72.88) in env_service._memory_aqi_cache


@pytest.mark.asyncio
async def test_health_and_aqi_endpoints(client):
    health_res = await client.get("/api/health")
    assert health_res.status_code == 200
    assert health_res.json()["status"] == "healthy"

    demo_res = await client.get("/api/v1/env/aqi?lat=18.5204&lon=73.8567&demo_smog=true")
    assert demo_res.status_code == 200
    body = demo_res.json()
    assert body["cpcb_naqi"] == 435
    assert body["severe_smog"] is True

    bad_res = await client.get("/api/v1/env/aqi?lat=999")
    assert bad_res.status_code == 422


@pytest.mark.asyncio
async def test_open_meteo_504_falls_back_gracefully():
    env_service._memory_aqi_cache.clear()
    transport = httpx.MockTransport(
        lambda request: httpx.Response(504, json={"error": "gateway timeout"}, request=request)
    )
    async with httpx.AsyncClient(transport=transport) as mock_client:
        with patch("backend.app.services.env_service.get_http_client", return_value=mock_client):
            result = await get_live_aqi(lat=19.0760, lon=72.8777, demo_smog=False, db=None)

    assert result["is_stale"] is True
    assert result["cpcb_naqi"] >= 0


def test_cpcb_naqi_dominant_pollutant_pm10_and_zero_clamping():
    from backend.app.services.env_service import calculate_cpcb_naqi

    # High PM10 (350 -> NAQI 300) should dominate over low PM2.5 (30 -> NAQI 50)
    res_pm10 = calculate_cpcb_naqi(pm25=30.0, pm10=350.0)
    assert res_pm10["dominant_pollutant"] == "PM10"
    assert res_pm10["cpcb_naqi"] == 300

    # Zero / negative inputs clamp cleanly at 0 (Good)
    res_zero = calculate_cpcb_naqi(pm25=0.0, pm10=-5.0)
    assert res_zero["cpcb_naqi"] == 0
    assert res_zero["category"] == "Good"
    assert res_zero["severe_smog"] is False


@pytest.mark.asyncio
async def test_db_driver_oserror_falls_through_to_live_http():
    from types import SimpleNamespace
    from unittest.mock import AsyncMock

    env_service._memory_aqi_cache.clear()
    failing_db = SimpleNamespace(
        execute=AsyncMock(side_effect=OSError("Connection refused")),
        rollback=AsyncMock(),
    )
    sample_payload = {
        "current": {"pm2_5": 45.0, "pm10": 80.0, "nitrogen_dioxide": 20.0},
        "hourly": {"time": ["2026-11-01T14:00"], "pm2_5": [45.0], "pm10": [80.0]},
    }
    transport = httpx.MockTransport(
        lambda request: httpx.Response(200, json=sample_payload, request=request)
    )
    async with httpx.AsyncClient(transport=transport) as mock_client:
        with patch("backend.app.services.env_service.get_http_client", return_value=mock_client):
            result = await get_live_aqi(lat=18.5204, lon=73.8567, demo_smog=False, db=failing_db)

    assert result["is_stale"] is False
    assert result["cpcb_naqi"] == 80
