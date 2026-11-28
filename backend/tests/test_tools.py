from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
import pytest
from pydantic import ValidationError

from backend.app.agents.tools import TOOL_DECLARATIONS, execute_tool


def _dummy_household():
    return SimpleNamespace(
        id="hh-tool-1",
        city="Pune",
        pin_code="411001",
        latitude=18.52,
        longitude=73.86,
    )


def test_tool_declarations_include_duration_hours():
    impact_decl = next(t for t in TOOL_DECLARATIONS if t["name"] == "calculate_choice_impact")
    props = impact_decl["parameters"]["properties"]
    assert "duration_hours" in props
    assert "pm25_ug_m3" in props
    assert "distance_km" in props


@pytest.mark.asyncio
async def test_execute_tool_get_aqi_forecast_and_search_and_impact():
    hh = _dummy_household()
    fake_aqi = {
        "cpcb_naqi": 185,
        "category": "Moderate",
        "severe_smog": False,
        "raw_pollutants": {"pm2_5": 85.0, "pm10": 140.0},
        "hourly_forecast": [
            {"time": "14:00", "pm25": 40.0},
            {"time": "15:00", "pm25": 42.0},
        ],
    }

    with patch("backend.app.agents.tools.get_live_aqi", AsyncMock(return_value=fake_aqi)):
        out, mutated = await execute_tool("get_aqi_forecast", {"demo_smog": False}, hh, db=None)
    assert mutated is False
    assert out["cpcb_naqi"] == 185
    assert out["safest_window"]["start_time"] == "14:00"

    impact_out, impact_mut = await execute_tool(
        "calculate_choice_impact",
        {"pm25_ug_m3": 110.0, "duration_hours": 2.0, "distance_km": 10.0},
        hh,
        db=None,
    )
    assert impact_mut is False
    assert impact_out["dose_avoided_ug"] > 0
    assert impact_out["co2_saved_kg"] == 1.42

    alt_out, alt_mut = await execute_tool(
        "search_alternatives",
        {"budget_tier": "budget", "category": "masks"},
        hh,
        db=None,
    )
    assert alt_mut is False
    assert 1 <= alt_out["count"] <= 5
    assert all(item["budget_tier"] == "budget" for item in alt_out["items"])


@pytest.mark.asyncio
async def test_execute_tool_update_daily_routine_and_validation_errors():
    hh = _dummy_household()

    with patch("backend.app.agents.tools.get_or_create_daily_routine", AsyncMock(return_value=None)), \
         patch("backend.app.agents.tools.perform_task_action", AsyncMock(return_value={"task_id": "morning_walk"})):
        out, mutated = await execute_tool(
            "update_daily_routine",
            {"task_id": "morning_walk", "action": "swap", "chosen_alternative": "Indoor yoga"},
            hh,
            db=None,
        )
    assert mutated is True
    assert out["updated"] is True
    assert out["chosen_alternative"] == "Indoor yoga"

    with patch("backend.app.agents.tools.get_or_create_daily_routine", AsyncMock(return_value=None)), \
         patch("backend.app.agents.tools.perform_task_action", AsyncMock(return_value=None)):
        missing_out, missing_mut = await execute_tool(
            "update_daily_routine",
            {"task_id": "nonexistent_task", "action": "done"},
            hh,
            db=None,
        )
    assert missing_mut is False
    assert missing_out["updated"] is False

    with pytest.raises(ValidationError):
        await execute_tool("calculate_choice_impact", {"pm25_ug_m3": -5.0}, hh, db=None)

    with pytest.raises(ValueError, match="Unsupported tool"):
        await execute_tool("unknown_tool", {}, hh, db=None)
