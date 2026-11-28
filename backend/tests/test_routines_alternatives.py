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

    # 25+ points must search all pairs including indices 23-24 within waking hours
    long_hourly = [{"time": f"{(6 + h) % 24:02d}:00", "pm25": 100.0} for h in range(23)]
    long_hourly.extend([{"time": "14:00", "pm25": 1.0}, {"time": "15:00", "pm25": 1.0}])
    long_best = find_safest_two_hour_window(long_hourly)
    assert long_best is not None
    assert long_best["avg_pm25"] == 1.0

    # Midnight low (02:00 - 04:00) must be ignored in favor of waking hours (06:00 - 21:00)
    waking_test = [
        {"time": "02:00", "pm25": 5.0},
        {"time": "03:00", "pm25": 5.0},
        {"time": "14:00", "pm25": 25.0},
        {"time": "15:00", "pm25": 25.0},
    ]
    waking_best = find_safest_two_hour_window(waking_test)
    assert waking_best is not None
    assert waking_best["start_time"] == "14:00"

    # Non-consecutive forecast hours must never form a window
    non_consecutive = [
        {"time": "06:00", "pm25": 20.0},
        {"time": "08:00", "pm25": 20.0},
        {"time": "10:00", "pm25": 20.0},
    ]
    assert find_safest_two_hour_window(non_consecutive) is None

    # Gap after consecutive pair must derive end_time from last included hour (+1h), not next array item
    gap_after = [
        {"time": "06:00", "pm25": 20.0},
        {"time": "07:00", "pm25": 20.0},
        {"time": "10:00", "pm25": 20.0},
    ]
    gap_res = find_safest_two_hour_window(gap_after)
    assert gap_res is not None
    assert gap_res["duration_hours"] == 2
    assert gap_res["end_time"] == "08:00"
    assert gap_res["label"] == "06:00 – 08:00"

    # Equally clean afternoon hours (1 PM - 4 PM at ~22-23 ug/m3) expand beyond 2 hrs
    flat_clean = [
        {"time": "12:00", "pm25": 48.0},
        {"time": "13:00", "pm25": 22.0},
        {"time": "14:00", "pm25": 23.0},
        {"time": "15:00", "pm25": 22.0},
        {"time": "16:00", "pm25": 23.0},
        {"time": "17:00", "pm25": 45.0},
    ]
    expanded = find_safest_two_hour_window(flat_clean)
    assert expanded is not None
    assert expanded["duration_hours"] == 4
    assert expanded["label"] == "13:00 – 17:00"


def test_apply_smog_overrides_and_recovery():
    tasks = build_default_base_tasks()
    safest = {"start_time": "14:00", "end_time": "16:00", "label": "14:00 – 16:00", "avg_pm25": 300.0}

    # Adapted under severe smog
    adapted = apply_smog_overrides(tasks, naqi=435, safest_window=safest)
    walk = next(t for t in adapted if t["task_id"] == "morning_walk")
    commute = next(t for t in adapted if t["task_id"] == "daily_commute")
    vent = next(t for t in adapted if t["task_id"] == "home_ventilation")

    assert walk["is_smog_adapted"] is True
    assert walk["is_indoor"] is True
    assert "SEVERE SMOG NAQI 435" in commute["default_alternative"]
    assert vent["is_smog_adapted"] is True
    assert "Sealed" in vent["task_title"]

    # When NAQI recovers to 80 with clean window, rebuilding from base tasks restores defaults
    clean_window = {"start_time": "14:00", "end_time": "16:00", "label": "14:00 – 16:00", "avg_pm25": 35.0}
    recovered = apply_smog_overrides(build_default_base_tasks(), naqi=80, safest_window=clean_window)
    walk_rec = next(t for t in recovered if t["task_id"] == "morning_walk")
    vent_rec = next(t for t in recovered if t["task_id"] == "home_ventilation")
    assert walk_rec["is_smog_adapted"] is False
    assert walk_rec["is_indoor"] is False
    assert vent_rec["is_smog_adapted"] is False
    assert "Cross-Ventilate" in vent_rec["task_title"]

    # Window averaging <= 120 (avg 110) but containing a 200 ug/m3 hour must still block ventilation
    mixed_window = find_safest_two_hour_window([
        {"time": "06:00", "pm25": 20.0},
        {"time": "07:00", "pm25": 200.0},
    ])
    assert mixed_window is not None
    assert mixed_window["avg_pm25"] == 110.0
    assert mixed_window["max_pm25"] == 200.0
    blocked_mixed = apply_smog_overrides(build_default_base_tasks(), naqi=200, safest_window=mixed_window)
    vent_mixed = next(t for t in blocked_mixed if t["task_id"] == "home_ventilation")
    assert vent_mixed["is_smog_adapted"] is True
    assert "Sealed" in vent_mixed["task_title"]

    # Single-point forecast returns None for safest_window, but outdoor_pm25 > 120 must still seal windows
    single_point = [{"time": "14:00", "pm25": 200.0}]
    assert find_safest_two_hour_window(single_point) is None
    blocked_no_win = apply_smog_overrides(
        build_default_base_tasks(),
        naqi=400,
        safest_window=None,
        outdoor_pm25=200.0,
    )
    vent_no_win = next(t for t in blocked_no_win if t["task_id"] == "home_ventilation")
    assert vent_no_win["is_smog_adapted"] is True
    assert "Sealed" in vent_no_win["task_title"]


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


def test_build_default_base_tasks_for_vulnerable_household():
    from types import SimpleNamespace

    hh = SimpleNamespace(
        city="Delhi",
        family_members=[
            SimpleNamespace(sensitivities=["asthma"], primary_commute="petrol_car")
        ]
    )
    tasks = build_default_base_tasks(hh)
    task_ids = {t["task_id"] for t in tasks}
    assert {"morning_walk", "daily_commute", "kitchen_tadka", "home_ventilation", "evening_indoor_sweep"} <= task_ids
    assert all(t["status"] == "pending" for t in tasks)
