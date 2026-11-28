import pytest

from backend.app.services.iaq_service import calculate_iaq_risk
from backend.app.services.impact_service import (
    calculate_inhaled_pm25_dose,
    calculate_cigarette_equivalents,
    calculate_commute_co2_saved_kg,
    calculate_purifier_ach,
    calculate_inr_saved,
    preview_choice_impact,
)


def test_iaq_risk_clamped_0_to_100():
    low = calculate_iaq_risk(
        outdoor_pm25=5.0,
        floor_level="high",
        cooking_fuel="electric_induction",
        has_exhaust=True,
        has_air_purifier=True,
        purifier_cadr=400.0,
        room_volume_m3=40.0,
        micro_env_tags=["green_belt"],
    )
    assert low["iaq_risk_score"] == 0
    assert low["risk_band"] == "Low"
    assert low["purifier_ach"] == 10.0

    severe = calculate_iaq_risk(
        outdoor_pm25=400.0,
        floor_level="ground",
        cooking_fuel="solid_biomass",
        has_exhaust=False,
        cooling_type="window_open",
        has_air_purifier=False,
        micro_env_tags=["main_road", "construction_nearby", "waste_burning"],
    )
    assert severe["iaq_risk_score"] == 100
    assert severe["risk_band"] == "Severe"
    assert len(severe["top_hacks"]) == 2

    # High outdoor PM2.5 (500) must NOT advise opening windows
    high_ground = calculate_iaq_risk(
        outdoor_pm25=500.0,
        floor_level="ground",
        cooking_fuel="electric_induction",
        has_exhaust=True,
        has_air_purifier=True,
        purifier_cadr=300.0,
        room_volume_m3=45.0,
    )
    titles = " ".join(h["title"].lower() for h in high_ground["all_hacks"])
    assert "ventilate only" not in titles
    assert "sealed" in titles or "closed" in titles

    # Duplicate micro_env_tags must only be counted once
    single_tag = calculate_iaq_risk(outdoor_pm25=250.0, micro_env_tags=["green_belt"])
    dup_tags = calculate_iaq_risk(outdoor_pm25=250.0, micro_env_tags=["green_belt"] * 10)
    assert single_tag["iaq_risk_score"] == dup_tags["iaq_risk_score"]

    # Overflow ACH in calculate_iaq_risk must raise ValueError rather than returning inf
    with pytest.raises(ValueError):
        calculate_iaq_risk(
            outdoor_pm25=100.0,
            has_air_purifier=True,
            purifier_cadr=1e308,
            room_volume_m3=1e-308,
        )


def test_all_five_impact_formulas():
    # 1. Inhaled PM2.5 Dose (ug)
    dose_none = calculate_inhaled_pm25_dose(100.0, 1.0, "walking_light_commute", "none")
    dose_n95 = calculate_inhaled_pm25_dose(100.0, 1.0, "walking_light_commute", "fitted_n95_ffp2")
    assert dose_none == 120.0
    assert dose_n95 == 18.0

    # 2. Cigarette Equivalents (22 ug/m3 = 1 cig)
    assert calculate_cigarette_equivalents(110.0, "none") == 5.0
    assert calculate_cigarette_equivalents(110.0, "fitted_n95_ffp2") == 0.75

    # 3. Occupancy-adjusted WRI India CO2 (petrol_car 150 g/km vs metro 8 g/pkm over 10 km)
    assert calculate_commute_co2_saved_kg("petrol_car", "metro_per_pkm", 10.0, occupancy=1) == 1.42
    # Carpool with 2 occupants halves per-person car emission (75 - 8) * 10 / 1000 = 0.67
    assert calculate_commute_co2_saved_kg("petrol_car", "metro_per_pkm", 10.0, occupancy=2) == 0.67

    # 4. Purifier ACH
    assert calculate_purifier_ach(270.0, 45.0) == 6.0
    assert calculate_purifier_ach(270.0, 0.0) == 0.0
    with pytest.raises(ValueError):
        calculate_purifier_ach(1e308, 1e-308)

    # 5. INR Saved (with occupancy adjustment for vehicle-level modes)
    assert calculate_inr_saved("petrol_car", "metro_per_pkm", 10.0) == 70.0
    assert calculate_inr_saved("petrol_car", "metro_per_pkm", 10.0, occupancy=2) == 22.5


def test_preview_choice_impact_bundle():
    # 24-hour exposure equals full daily cigarette equivalence (5.0 - 0.75 = 4.25)
    res_24h = preview_choice_impact(
        pm25_ug_m3=110.0,
        duration_hours=24.0,
        distance_km=10.0,
        purifier_cadr=225.0,
        room_volume_m3=45.0,
    )
    assert res_24h["dose_avoided_ug"] > 0
    assert res_24h["cigarettes_avoided"] == 4.25
    assert res_24h["co2_saved_kg"] == 1.42
    assert res_24h["inr_saved"] == 70.0
    assert res_24h["purifier_ach"] == 5.0

    # 1-hour exposure scales cigarettes by 1 / 24 (4.25 / 24 = 0.18)
    res_1h = preview_choice_impact(
        pm25_ug_m3=110.0,
        duration_hours=1.0,
        distance_km=10.0,
        purifier_cadr=225.0,
        room_volume_m3=45.0,
    )
    assert res_1h["cigarettes_before"] == 0.21
    assert res_1h["cigarettes_after"] == 0.03
    assert res_1h["cigarettes_avoided"] == 0.18

    # 0-hour exposure avoids 0.0 cigarettes
    res_0h = preview_choice_impact(pm25_ug_m3=110.0, duration_hours=0.0)
    assert res_0h["cigarettes_before"] == 0.0
    assert res_0h["cigarettes_after"] == 0.0
    assert res_0h["cigarettes_avoided"] == 0.0


@pytest.mark.asyncio
async def test_iaq_endpoints(client):
    # Auth required for household estimate
    unauth = await client.get("/api/v1/iaq/estimate")
    assert unauth.status_code == 401

    # Public impact preview
    preview = await client.post(
        "/api/v1/iaq/impact-preview",
        json={"pm25_ug_m3": 110.0, "distance_km": 10.0},
    )
    assert preview.status_code == 200
    body = preview.json()
    assert body["co2_saved_kg"] == 1.42
    assert body["inr_saved"] == 70.0

    # Unsupported commute mode typo must be rejected with 422
    bad_commute = await client.post(
        "/api/v1/iaq/impact-preview",
        json={"from_commute": "petrol_car", "to_commute": "metor_per_pkm", "distance_km": 10.0},
    )
    assert bad_commute.status_code == 422

    # Overflow inputs must be rejected with 422
    overflow = await client.post(
        "/api/v1/iaq/impact-preview",
        json={"purifier_cadr": 1e308, "room_volume_m3": 1e-308},
    )
    assert overflow.status_code == 422
