"""
Pure deterministic routine helpers:
- IST household calendar date
- Lowest-PM2.5 consecutive 2-hour+ waking window finder
- Default Indian household base tasks & Severe Smog (NAQI > 400) overrides
"""

from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from backend.app.models.user import Household
from backend.app.services.impact_service import (
    calculate_cigarette_equivalents,
    calculate_commute_co2_saved_kg,
    calculate_inr_saved,
)

try:
    _IST_ZONE = ZoneInfo("Asia/Kolkata")
except ZoneInfoNotFoundError:
    _IST_ZONE = timezone(timedelta(hours=5, minutes=30))


def get_household_today() -> date:
    """Return today's calendar date in Indian Standard Time (Asia/Kolkata)."""
    return datetime.now(_IST_ZONE).date()


def _add_one_hour(time_str: str) -> str:
    parts = time_str.strip().split(":")
    if len(parts) != 2 or not parts[0].isdigit():
        return time_str
    next_hr = (int(parts[0]) + 1) % 24
    return f"{next_hr:02d}:{parts[1]}"


def _is_waking_hour(time_str: str) -> bool:
    parts = time_str.strip().split(":")
    if len(parts) != 2 or not parts[0].isdigit():
        return True
    hr = int(parts[0])
    return 6 <= hr < 21


def _are_consecutive_hours(t1: str, t2: str) -> bool:
    p1, p2 = t1.strip().split(":"), t2.strip().split(":")
    if len(p1) != 2 or len(p2) != 2 or not (p1[0].isdigit() and p2[0].isdigit()):
        return False
    return p1[1] == p2[1] and ((int(p2[0]) - int(p1[0])) % 24 == 1)


def _find_best_pair_index(
    hourly_forecast: List[Dict[str, Any]],
    require_waking: bool,
) -> tuple[int, float]:
    best_idx = -1
    best_avg = float("inf")
    for idx in range(len(hourly_forecast) - 1):
        t1 = str(hourly_forecast[idx].get("time", ""))
        t2 = str(hourly_forecast[idx + 1].get("time", ""))
        if not _are_consecutive_hours(t1, t2):
            continue
        if require_waking and not (_is_waking_hour(t1) and _is_waking_hour(t2)):
            continue
        p1 = float(hourly_forecast[idx].get("pm25", 0.0))
        p2 = float(hourly_forecast[idx + 1].get("pm25", 0.0))
        avg = (p1 + p2) / 2.0
        if avg < best_avg:
            best_avg = avg
            best_idx = idx
    return best_idx, best_avg


def find_safest_two_hour_window(hourly_forecast: List[Dict[str, Any]] | None) -> Optional[Dict[str, Any]]:
    """
    Find the cleanest consecutive window (>= 2 hours) within waking hours (06:00 - 21:00),
    expanding to adjacent consecutive waking hours within 15% (or 5 ug/m3) and CPCB safe limit (<= 60 ug/m3).
    Returns None when no consecutive 2-hour pair exists.
    """
    if not hourly_forecast or len(hourly_forecast) < 2:
        return None

    best_idx, best_avg = _find_best_pair_index(hourly_forecast, require_waking=True)
    restrict_waking = best_idx != -1
    if best_idx == -1:
        best_idx, best_avg = _find_best_pair_index(hourly_forecast, require_waking=False)

    if best_idx == -1:
        return None

    start_idx = best_idx
    end_idx = best_idx + 1
    tolerance = max(5.0, best_avg * 0.15)
    # CPCB India 24-hr NAAQS safe threshold for PM2.5 is 60 ug/m3
    cpcb_safe_pm25 = 60.0

    while True:
        left_t = str(hourly_forecast[start_idx - 1].get("time", "")) if start_idx > 0 else ""
        right_t = str(hourly_forecast[end_idx + 1].get("time", "")) if end_idx < len(hourly_forecast) - 1 else ""
        left_pm = float(hourly_forecast[start_idx - 1].get("pm25", 999.0)) if start_idx > 0 else None
        right_pm = float(hourly_forecast[end_idx + 1].get("pm25", 999.0)) if end_idx < len(hourly_forecast) - 1 else None
        can_left = (
            left_pm is not None
            and _are_consecutive_hours(left_t, str(hourly_forecast[start_idx].get("time", "")))
            and (not restrict_waking or _is_waking_hour(left_t))
            and left_pm <= cpcb_safe_pm25
            and left_pm <= best_avg + tolerance
        )
        can_right = (
            right_pm is not None
            and _are_consecutive_hours(str(hourly_forecast[end_idx].get("time", "")), right_t)
            and (not restrict_waking or _is_waking_hour(right_t))
            and right_pm <= cpcb_safe_pm25
            and right_pm <= best_avg + tolerance
        )
        if not can_left and not can_right:
            break
        if can_left and (not can_right or left_pm <= right_pm):  # type: ignore[operator]
            start_idx -= 1
        else:
            end_idx += 1

    duration_hours = end_idx - start_idx + 1
    window_pms = [float(hourly_forecast[i].get("pm25", 0.0)) for i in range(start_idx, end_idx + 1)]
    avg_pm = sum(window_pms) / duration_hours
    max_pm = max(window_pms)

    start_time = str(hourly_forecast[start_idx].get("time", "14:00"))
    end_time = _add_one_hour(str(hourly_forecast[end_idx].get("time", "15:00")))

    return {
        "start_time": start_time,
        "end_time": end_time,
        "duration_hours": duration_hours,
        "label": f"{start_time} – {end_time}",
        "avg_pm25": round(avg_pm, 1),
        "max_pm25": round(max_pm, 1),
    }


def build_default_base_tasks(household: Optional[Household] = None) -> List[Dict[str, Any]]:
    """Generate default Indian household base tasks with deterministic impact estimates."""
    commute_co2 = calculate_commute_co2_saved_kg("petrol_car", "metro_per_pkm", 10.0, occupancy=1)
    commute_inr = calculate_inr_saved("petrol_car", "metro_per_pkm", 10.0)
    daily_n95_cig_diff = max(
        0.0,
        calculate_cigarette_equivalents(120.0, "none") - calculate_cigarette_equivalents(120.0, "fitted_n95_ffp2"),
    )
    walk_cig = round(daily_n95_cig_diff * (1.0 / 24.0), 2)
    commute_cig = round(daily_n95_cig_diff * (0.75 / 24.0), 2)
    city_label = household.city if household else "Home"

    return [
        {
            "task_id": "morning_walk",
            "time_slot": "06:30 – 07:30",
            "task_title": "Morning Walk / Outdoor Exercise",
            "is_indoor": False,
            "default_alternative": "Shift to afternoon dispersion window or indoor stretching",
            "status": "pending",
            "is_smog_adapted": False,
            "impact_factor": {"co2_saved_kg": 0.0, "inr_saved": 0.0, "cigarettes_avoided": walk_cig},
        },
        {
            "task_id": "daily_commute",
            "time_slot": "08:45 – 09:30",
            "task_title": f"{city_label} Daily Commute (10 km)",
            "is_indoor": False,
            "default_alternative": "Metro / AC Bus + Fitted N95 mask",
            "status": "pending",
            "is_smog_adapted": False,
            "impact_factor": {"co2_saved_kg": commute_co2, "inr_saved": commute_inr, "cigarettes_avoided": commute_cig},
        },
        {
            "task_id": "kitchen_tadka",
            "time_slot": "12:30 – 13:15",
            "task_title": "Lunch Cooking & Tadka",
            "is_indoor": True,
            "default_alternative": "Run kitchen exhaust fan + cover pan during tadka",
            "status": "pending",
            "is_smog_adapted": False,
            "impact_factor": {"co2_saved_kg": 0.15, "inr_saved": 10.0, "cigarettes_avoided": 0.12},
        },
        {
            "task_id": "home_ventilation",
            "time_slot": "14:00 – 16:00",
            "task_title": "Cross-Ventilate Living Room",
            "is_indoor": True,
            "default_alternative": "Open windows only during lowest-PM2.5 2-hr window",
            "status": "pending",
            "is_smog_adapted": False,
            "impact_factor": {"co2_saved_kg": 0.0, "inr_saved": 25.0, "cigarettes_avoided": 0.15},
        },
        {
            "task_id": "evening_indoor_sweep",
            "time_slot": "19:30 – 20:00",
            "task_title": "Floor Cleaning & Evening Air Check",
            "is_indoor": True,
            "default_alternative": "Wet-mop floors instead of dry broom; skip mosquito coils",
            "status": "pending",
            "is_smog_adapted": False,
            "impact_factor": {"co2_saved_kg": 0.0, "inr_saved": 15.0, "cigarettes_avoided": 0.25},
        },
    ]


def apply_smog_overrides(
    tasks: List[Dict[str, Any]],
    naqi: int,
    safest_window: Optional[Dict[str, Any]] = None,
    outdoor_pm25: Optional[float] = None,
) -> List[Dict[str, Any]]:
    """
    Deterministically adapt tasks when Severe Smog (NAQI > 400) or poor air hits,
    shifting ventilation to the safest 2-hr window and adapting outdoor exercise.
    """
    adapted = deepcopy(tasks)
    is_severe = naqi > 400

    for task in adapted:
        if task.get("task_id") == "home_ventilation":
            window_max_pm25 = (
                float(safest_window.get("max_pm25", safest_window.get("avg_pm25", 0.0)))
                if safest_window
                else None
            )
            effective_pm25 = window_max_pm25 if window_max_pm25 is not None else outdoor_pm25
            if is_severe or (effective_pm25 is not None and effective_pm25 > 120.0):
                task["is_smog_adapted"] = True
                task["task_title"] = "Keep Windows Sealed (High Outdoor PM2.5)"
                task["default_alternative"] = (
                    "Avoid opening windows while outdoor PM2.5 > 120 µg/m³; run HEPA purifier or wet-mop indoors"
                )
            elif safest_window:
                task["time_slot"] = safest_window["label"]

        if is_severe and not task.get("is_indoor", False):
            task["is_smog_adapted"] = True
            if task.get("task_id") == "morning_walk":
                task["task_title"] = "Indoor Yoga / Stretching (Smog Override)"
                task["is_indoor"] = True
                task["time_slot"] = safest_window["label"] if safest_window else "Indoors"
            else:
                task["default_alternative"] = (
                    f"[SEVERE SMOG NAQI {naqi}] Mandatory fitted N95 + shift to {safest_window['label']}"
                    if safest_window
                    else f"[SEVERE SMOG NAQI {naqi}] Mandatory fitted N95 or WFH swap"
                )

    return adapted
