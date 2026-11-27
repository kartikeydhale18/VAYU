import pytest

from backend.app.services.alternatives_service import search_alternatives
from backend.app.services.routine_service import (
    apply_smog_overrides,
    build_default_base_tasks,
    find_safest_two_hour_window,
)


def test_alternatives_catalog_size_and_filters():
    all_items = search_alternatives()
    assert 25 <= len(all_items) <= 40

    budget_masks = search_alternatives(budget_tier="budget", category="masks")
    assert len(budget_masks) >= 1
    assert all(i["budget_tier"] == "budget" and i["category"] == "masks" for i in budget_masks)

    n95_search = search_alternatives(query="N95")
    assert len(n95_search) >= 1


def test_safest_two_hour_window_logic():
    # Insufficient data returns None (never invents a window)
    assert find_safest_two_hour_window([]) is None
    assert find_safest_two_hour_window([{"time": "14:00", "pm25": 50.0}]) is None

    hourly = [
        {"time": "13:00", "pm25": 90.0},
        {"time": "14:00", "pm25": 40.0},
        {"time": "15:00", "pm25": 42.0},
        {"time": "16:00", "pm25": 80.0},
    ]
    best = find_safest_two_hour_window(hourly)
    assert best is not None
    assert best["start_time"] == "14:00"
    assert best["end_time"] == "16:00"
    assert best["label"] == "14:00 – 16:00"
    assert best["avg_pm25"] == 41.0


def test_apply_smog_overrides_when_naqi_over_400():
    tasks = build_default_base_tasks()
    safest = {"start_time": "14:00", "end_time": "16:00", "label": "14:00 – 16:00", "avg_pm25": 180.0}

    adapted = apply_smog_overrides(tasks, naqi=435, safest_window=safest)
    walk = next(t for t in adapted if t["task_id"] == "morning_walk")
    commute = next(t for t in adapted if t["task_id"] == "daily_commute")
    vent = next(t for t in adapted if t["task_id"] == "home_ventilation")

    assert walk["is_smog_adapted"] is True
    assert walk["is_indoor"] is True
    assert "SEVERE SMOG NAQI 435" in commute["default_alternative"]
    assert vent["time_slot"] == "14:00 – 16:00"


@pytest.mark.asyncio
async def test_routine_and_alternatives_endpoints(client):
    alt_res = await client.get("/api/v1/alternatives?budget_tier=budget")
    assert alt_res.status_code == 200
    items = alt_res.json()
    assert len(items) >= 5
    assert all(i["budget_tier"] == "budget" for i in items)

    bad_tier = await client.get("/api/v1/alternatives?budget_tier=invalid")
    assert bad_tier.status_code == 422

    unauth_routine = await client.get("/api/v1/routines/today")
    assert unauth_routine.status_code == 401
