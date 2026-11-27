"""
Deterministic Indoor Air Quality (IAQ) Risk Estimator (0-100) and Indian Home Hacks Mapper.
Pure deterministic calculations — zero LLM calls.
"""

from typing import Any, Dict, List


_COOKING_FUEL_RISK = {
    "solid_biomass": 28.0,
    "kerosene": 22.0,
    "lpg": 10.0,
    "png": 8.0,
    "electric_induction": 2.0,
}

_FLOOR_MULTIPLIER = {
    "ground": 1.15,
    "low": 1.10,
    "mid": 1.0,
    "high": 0.90,
}

_MICRO_ENV_PENALTY = {
    "main_road": 10.0,
    "construction_nearby": 12.0,
    "industrial": 12.0,
    "waste_burning": 14.0,
    "dense_residential": 5.0,
    "green_belt": -4.0,
}


def _risk_band(score: int) -> str:
    if score <= 25:
        return "Low"
    if score <= 50:
        return "Moderate"
    if score <= 75:
        return "High"
    return "Severe"


def _build_indian_hacks(
    outdoor_pm25: float,
    cooking_fuel: str,
    has_exhaust: bool,
    has_air_purifier: bool,
    floor_level: str,
    micro_env_tags: List[str],
) -> List[Dict[str, str]]:
    """Return prioritized, zero/low-cost Indian household hacks based on risk drivers."""
    hacks: List[Dict[str, str]] = []

    if not has_exhaust and cooking_fuel in ("lpg", "png", "kerosene", "solid_biomass"):
        hacks.append({
            "id": "tadka_cross_vent",
            "title": "Cross-ventilate during tadka & frying",
            "impact": "Cuts peak indoor PM2.5 spikes by ~40% without hardware",
            "category": "kitchen",
        })

    if outdoor_pm25 > 60:
        hacks.append({
            "id": "wet_mop",
            "title": "Wet-mop floors instead of dry broom sweeping",
            "impact": "Prevents settled PM2.5/PM10 dust resuspension indoors",
            "category": "cleaning",
        })

    if not has_air_purifier and outdoor_pm25 > 90:
        hacks.append({
            "id": "diy_cr_box",
            "title": "Stop agarbatti/mosquito coils; seal window gaps at night",
            "impact": "Eliminates major indoor smoke sources during inversion hours",
            "category": "source_control",
        })

    if floor_level in ("ground", "low") or "main_road" in micro_env_tags or "construction_nearby" in micro_env_tags:
        hacks.append({
            "id": "door_mat_window",
            "title": "Ventilate only in the 2-hr afternoon window + damp doormat",
            "impact": "Blocks coarse road/construction dust from entering lower floors",
            "category": "ventilation",
        })

    if not hacks:
        hacks.append({
            "id": "afternoon_vent",
            "title": "Open windows during the lowest-PM2.5 afternoon window",
            "impact": "Refreshes indoor oxygen while keeping particulate infiltration low",
            "category": "ventilation",
        })

    return hacks[:4]


def calculate_iaq_risk(
    outdoor_pm25: float,
    floor_level: str = "mid",
    cooking_fuel: str = "lpg",
    has_exhaust: bool = True,
    cooling_type: str = "ceiling_fan",
    has_air_purifier: bool = False,
    purifier_cadr: float = 0.0,
    room_volume_m3: float = 45.0,
    micro_env_tags: List[str] | None = None,
) -> Dict[str, Any]:
    """
    Calculate deterministic 0-100 Indoor Air Quality Risk Score (clamped).
    Higher score = higher indoor health risk.
    """
    tags = micro_env_tags or []
    safe_pm25 = max(0.0, outdoor_pm25)

    # 1. Outdoor infiltration baseline (0 - 50 pts)
    infiltration = min(50.0, (safe_pm25 / 250.0) * 50.0)
    infiltration *= _FLOOR_MULTIPLIER.get(floor_level, 1.0)

    # 2. Micro-environment modifiers
    env_delta = sum(_MICRO_ENV_PENALTY.get(tag, 0.0) for tag in tags)

    # 3. Cooking & exhaust contribution
    cooking_risk = _COOKING_FUEL_RISK.get(cooking_fuel, 10.0)
    if not has_exhaust:
        cooking_risk += 12.0

    # 4. Cooling infiltration modifier
    cooling_delta = 5.0 if cooling_type in ("window_open", "evaporative_cooler") else 0.0

    # 5. HEPA Purifier ACH mitigation
    purifier_reduction = 0.0
    ach = 0.0
    if has_air_purifier and purifier_cadr > 0 and room_volume_m3 > 0:
        ach = round(purifier_cadr / room_volume_m3, 2)
        purifier_reduction = min(35.0, ach * 6.5)

    raw_score = infiltration + env_delta + cooking_risk + cooling_delta - purifier_reduction
    score = int(round(max(0.0, min(100.0, raw_score))))
    hacks = _build_indian_hacks(
        outdoor_pm25=safe_pm25,
        cooking_fuel=cooking_fuel,
        has_exhaust=has_exhaust,
        has_air_purifier=has_air_purifier,
        floor_level=floor_level,
        micro_env_tags=tags,
    )

    return {
        "iaq_risk_score": score,
        "risk_band": _risk_band(score),
        "purifier_ach": ach,
        "top_hacks": hacks[:2],
        "all_hacks": hacks,
    }
