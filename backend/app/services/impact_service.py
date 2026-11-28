"""
Deterministic Impact Math Engine:
1. Inhaled PM2.5 Dose (ug)
2. Cigarette Equivalents (Berkeley Earth 22 ug/m3 = 1 cig/day)
3. Occupancy-Adjusted WRI India CO2 Savings (kg)
4. Purifier Air Changes per Hour (ACH)
5. INR (Rs.) Cost Savings
"""

import math
from typing import Any, Dict
from backend.app.core.constants import (
    BERKELEY_EARTH_CIGARETTE_PM25_FACTOR,
    COMMUTE_EMISSION_FACTORS_G_KM,
    INHALATION_RATES_M3_HR,
    MASK_EFFICIENCY,
)

# Approximate variable cost per km in INR for Indian urban commutes
_COMMUTE_INR_PER_KM = {
    "petrol_car": 9.5,
    "diesel_car": 8.0,
    "cng_auto": 12.0,
    "petrol_2w": 3.0,
    "ev_car_grid": 2.2,
    "ev_2w_grid": 0.6,
    "city_bus_per_pkm": 2.0,
    "metro_per_pkm": 2.5,
    "walk_bicycle": 0.0,
}


def calculate_inhaled_pm25_dose(
    pm25_ug_m3: float,
    duration_hours: float,
    activity: str = "walking_light_commute",
    mask_type: str = "none",
) -> float:
    """Formula 1: Inhaled PM2.5 dose in micrograms (ug)."""
    safe_pm25 = max(0.0, pm25_ug_m3)
    safe_hours = max(0.0, duration_hours)
    rate = INHALATION_RATES_M3_HR.get(activity, INHALATION_RATES_M3_HR["walking_light_commute"])
    filtration = MASK_EFFICIENCY.get(mask_type, 0.0)
    dose = safe_pm25 * safe_hours * rate * (1.0 - filtration)
    return round(dose, 2)


def calculate_cigarette_equivalents(
    pm25_ug_m3: float,
    mask_type: str = "none",
) -> float:
    """Formula 2: Berkeley Earth cigarette equivalents per 24h exposure."""
    safe_pm25 = max(0.0, pm25_ug_m3)
    filtration = MASK_EFFICIENCY.get(mask_type, 0.0)
    effective_pm25 = safe_pm25 * (1.0 - filtration)
    return round(effective_pm25 / BERKELEY_EARTH_CIGARETTE_PM25_FACTOR, 2)


def calculate_commute_co2_saved_kg(
    from_mode: str,
    to_mode: str,
    distance_km: float,
    occupancy: int = 1,
) -> float:
    """Formula 3: Occupancy-adjusted WRI India CO2 savings in kg (clamped >= 0)."""
    safe_dist = max(0.0, distance_km)
    safe_occ = max(1, occupancy)

    from_factor = COMMUTE_EMISSION_FACTORS_G_KM.get(from_mode, 0.0)
    to_factor = COMMUTE_EMISSION_FACTORS_G_KM.get(to_mode, 0.0)

    # Vehicle-level modes divide emissions across occupants; per-pkm modes are already per person
    if not from_mode.endswith("_per_pkm"):
        from_factor = from_factor / safe_occ
    if not to_mode.endswith("_per_pkm"):
        to_factor = to_factor / safe_occ

    saved_grams = max(0.0, (from_factor - to_factor) * safe_dist)
    return round(saved_grams / 1000.0, 3)


def calculate_purifier_ach(purifier_cadr_m3_hr: float, room_volume_m3: float) -> float:
    """Formula 4: Air Changes per Hour (ACH) = CADR / room volume."""
    if not (math.isfinite(purifier_cadr_m3_hr) and math.isfinite(room_volume_m3)):
        raise ValueError("Purifier CADR and room volume must be finite numbers.")
    if purifier_cadr_m3_hr <= 0 or room_volume_m3 <= 0:
        return 0.0
    ach = purifier_cadr_m3_hr / room_volume_m3
    if not math.isfinite(ach):
        raise ValueError("Calculated ACH overflows finite JSON range.")
    return round(ach, 2)


def calculate_inr_saved(
    from_mode: str,
    to_mode: str,
    distance_km: float,
    extra_savings_inr: float = 0.0,
    occupancy: int = 1,
) -> float:
    """Formula 5: Estimated direct INR savings from commute or habit swap (occupancy-adjusted)."""
    safe_dist = max(0.0, distance_km)
    safe_occ = max(1, occupancy)
    from_cost = _COMMUTE_INR_PER_KM.get(from_mode, 0.0)
    to_cost = _COMMUTE_INR_PER_KM.get(to_mode, 0.0)
    if not from_mode.endswith("_per_pkm") and from_mode != "walking_cycling":
        from_cost = from_cost / safe_occ
    if not to_mode.endswith("_per_pkm") and to_mode != "walking_cycling":
        to_cost = to_cost / safe_occ
    commute_delta = max(0.0, (from_cost - to_cost) * safe_dist)
    return round(commute_delta + max(0.0, extra_savings_inr), 2)


def preview_choice_impact(
    pm25_ug_m3: float,
    from_commute: str = "petrol_car",
    to_commute: str = "metro_per_pkm",
    distance_km: float = 10.0,
    duration_hours: float = 1.0,
    mask_before: str = "none",
    mask_after: str = "fitted_n95_ffp2",
    occupancy: int = 1,
    purifier_cadr: float = 0.0,
    room_volume_m3: float = 45.0,
) -> Dict[str, Any]:
    """Compute all 5 impact metrics in a single deterministic payload."""
    safe_hours = max(0.0, duration_hours)
    dose_before = calculate_inhaled_pm25_dose(pm25_ug_m3, safe_hours, "walking_light_commute", mask_before)
    dose_after = calculate_inhaled_pm25_dose(pm25_ug_m3, safe_hours, "walking_light_commute", mask_after)
    scale = safe_hours / 24.0
    raw_cig_before = calculate_cigarette_equivalents(pm25_ug_m3, mask_before) * scale
    raw_cig_after = calculate_cigarette_equivalents(pm25_ug_m3, mask_after) * scale

    return {
        "inhaled_dose_before_ug": dose_before,
        "inhaled_dose_after_ug": dose_after,
        "dose_avoided_ug": round(max(0.0, dose_before - dose_after), 2),
        "cigarettes_before": round(raw_cig_before, 2),
        "cigarettes_after": round(raw_cig_after, 2),
        "cigarettes_avoided": round(max(0.0, raw_cig_before - raw_cig_after), 2),
        "co2_saved_kg": calculate_commute_co2_saved_kg(from_commute, to_commute, distance_km, occupancy),
        "inr_saved": calculate_inr_saved(from_commute, to_commute, distance_km, occupancy=occupancy),
        "purifier_ach": calculate_purifier_ach(purifier_cadr, room_volume_m3),
    }
