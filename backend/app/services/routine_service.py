"""
Deterministic Routine Engine:
- Lowest-PM2.5 2-hour window finder
- Idempotent Base -> Daily routine cloning
- Severe Smog (NAQI > 400) automatic task overrides
- Task completion / swap logging + 7-day weekly impact aggregation
"""

from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

try:
    _IST_ZONE = ZoneInfo("Asia/Kolkata")
except ZoneInfoNotFoundError:
    _IST_ZONE = timezone(timedelta(hours=5, minutes=30))


def get_household_today() -> date:
    """Return today's calendar date in Indian Standard Time (Asia/Kolkata)."""
    return datetime.now(_IST_ZONE).date()

from backend.app.models.routine import ActionLog, BaseRoutine, DailyRoutine
from backend.app.models.user import Household
from backend.app.services.impact_service import (
    calculate_cigarette_equivalents,
    calculate_commute_co2_saved_kg,
    calculate_inr_saved,
)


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


def find_safest_two_hour_window(hourly_forecast: List[Dict[str, Any]] | None) -> Optional[Dict[str, Any]]:
    """
    Find the cleanest consecutive window (>= 2 hours) within waking hours (06:00 - 21:00),
    expanding to adjacent consecutive waking hours within 15% (or 5 ug/m3) and CPCB safe limit (<= 60 ug/m3).
    Returns None when no consecutive 2-hour pair exists.
    """
    if not hourly_forecast or len(hourly_forecast) < 2:
        return None

    best_idx = -1
    best_avg = float("inf")
    limit = len(hourly_forecast) - 1

    for idx in range(limit):
        t1 = str(hourly_forecast[idx].get("time", ""))
        t2 = str(hourly_forecast[idx + 1].get("time", ""))
        if not _are_consecutive_hours(t1, t2):
            continue
        if not (_is_waking_hour(t1) and _is_waking_hour(t2)):
            continue
        p1 = float(hourly_forecast[idx].get("pm25", 0.0))
        p2 = float(hourly_forecast[idx + 1].get("pm25", 0.0))
        avg = (p1 + p2) / 2.0
        if avg < best_avg:
            best_avg = avg
            best_idx = idx

    restrict_waking = best_idx != -1
    if best_idx == -1:
        for idx in range(limit):
            t1 = str(hourly_forecast[idx].get("time", ""))
            t2 = str(hourly_forecast[idx + 1].get("time", ""))
            if not _are_consecutive_hours(t1, t2):
                continue
            p1 = float(hourly_forecast[idx].get("pm25", 0.0))
            p2 = float(hourly_forecast[idx + 1].get("pm25", 0.0))
            avg = (p1 + p2) / 2.0
            if avg < best_avg:
                best_avg = avg
                best_idx = idx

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
    walk_cig = round(daily_n95_cig_diff * (1.0 / 24.0), 2)     # 1.0 hr morning walk
    commute_cig = round(daily_n95_cig_diff * (0.75 / 24.0), 2) # 45 min commute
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


async def get_or_create_daily_routine(
    db: AsyncSession,
    household: Household,
    routine_date: date,
    naqi: int,
    hourly_forecast: List[Dict[str, Any]] | None = None,
) -> DailyRoutine:
    """Idempotently clone base_routines into daily_routines and apply current smog overrides."""
    safest = find_safest_two_hour_window(hourly_forecast)

    base_res = await db.execute(
        select(BaseRoutine).where(BaseRoutine.household_id == household.id)
    )
    base_rows = base_res.scalars().all()

    if not base_rows:
        default_tasks = build_default_base_tasks(household)
        for t in default_tasks:
            db.add(
                BaseRoutine(
                    household_id=household.id,
                    time_slot=t["time_slot"],
                    task_title=t["task_title"],
                    is_indoor=t["is_indoor"],
                    default_alternative=t["default_alternative"],
                    impact_factor={**t["impact_factor"], "task_key": t["task_id"]},
                )
            )
        await db.flush()
        tasks_to_clone = default_tasks
    else:
        tasks_to_clone = [
            {
                "task_id": str((row.impact_factor or {}).get("task_key") or row.id),
                "time_slot": row.time_slot,
                "task_title": row.task_title,
                "is_indoor": row.is_indoor,
                "default_alternative": row.default_alternative,
                "status": "pending",
                "is_smog_adapted": False,
                "impact_factor": {
                    k: v for k, v in (row.impact_factor or {}).items() if k != "task_key"
                },
            }
            for row in base_rows
        ]

    available_pm25 = (
        max((float(p.get("pm25", 0.0)) for p in hourly_forecast), default=None)
        if hourly_forecast
        else None
    )
    adapted_tasks = apply_smog_overrides(
        tasks_to_clone,
        naqi=naqi,
        safest_window=safest,
        outdoor_pm25=available_pm25,
    )

    existing_res = await db.execute(
        select(DailyRoutine)
        .where(
            DailyRoutine.household_id == household.id,
            DailyRoutine.date == routine_date,
        )
        .with_for_update()
    )
    existing = existing_res.scalar_one_or_none()
    if existing:
        prev_by_id = {t.get("task_id"): t for t in (existing.tasks or []) if t.get("task_id")}
        for task in adapted_tasks:
            prev = prev_by_id.get(task.get("task_id"))
            if prev:
                task["status"] = prev.get("status", "pending")
                if prev.get("chosen_alternative") is not None:
                    task["chosen_alternative"] = prev["chosen_alternative"]
        if adapted_tasks != (existing.tasks or []):
            existing.tasks = adapted_tasks
            await db.commit()
            await db.refresh(existing)
        return existing

    daily = DailyRoutine(
        household_id=household.id,
        date=routine_date,
        tasks=adapted_tasks,
    )
    db.add(daily)
    try:
        await db.commit()
        await db.refresh(daily)
        return daily
    except IntegrityError:
        await db.rollback()
        conflict_res = await db.execute(
            select(DailyRoutine).where(
                DailyRoutine.household_id == household.id,
                DailyRoutine.date == routine_date,
            )
        )
        return conflict_res.scalar_one()


async def perform_task_action(
    db: AsyncSession,
    household_id: str,
    routine_date: date,
    task_id: str,
    action: str,
    chosen_alternative: Optional[str] = None,
) -> Optional[DailyRoutine]:
    """Mark a task 'done' or 'swapped' in daily_routines and record an ActionLog entry."""
    res = await db.execute(
        select(DailyRoutine)
        .where(
            DailyRoutine.household_id == household_id,
            DailyRoutine.date == routine_date,
        )
        .with_for_update()
    )
    daily = res.scalar_one_or_none()
    if not daily:
        return None

    updated_tasks = deepcopy(daily.tasks or [])
    matched_task: Optional[Dict[str, Any]] = None
    new_status = "done" if action == "done" else "swapped"
    prev_status = "pending"

    for task in updated_tasks:
        if task.get("task_id") == task_id:
            prev_status = task.get("status", "pending")
            if prev_status == new_status and (
                new_status != "swapped" or task.get("chosen_alternative") == chosen_alternative
            ):
                return daily
            task["status"] = new_status
            if chosen_alternative:
                task["chosen_alternative"] = chosen_alternative
            matched_task = task
            break

    if not matched_task:
        return None

    daily.tasks = updated_tasks
    # Award ActionLog credit only once when transitioning from pending -> done/swapped
    if prev_status == "pending":
        impact = matched_task.get("impact_factor") or {}
        log = ActionLog(
            household_id=household_id,
            task_title=matched_task.get("task_title", task_id),
            chosen_alternative=chosen_alternative or matched_task.get("default_alternative"),
            co2_saved_kg=float(impact.get("co2_saved_kg", 0.0)),
            inr_saved=float(impact.get("inr_saved", 0.0)),
            cigarettes_avoided=float(impact.get("cigarettes_avoided", 0.0)),
        )
        db.add(log)
    await db.commit()
    await db.refresh(daily)
    return daily


async def get_weekly_impact(db: AsyncSession, household_id: str) -> Dict[str, Any]:
    """Aggregate 7-day CO2, INR savings, cigarettes avoided, and action count."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=7)
    res = await db.execute(
        select(
            func.coalesce(func.sum(ActionLog.co2_saved_kg), 0.0),
            func.coalesce(func.sum(ActionLog.inr_saved), 0.0),
            func.coalesce(func.sum(ActionLog.cigarettes_avoided), 0.0),
            func.count(ActionLog.id),
        ).where(ActionLog.household_id == household_id, ActionLog.created_at >= cutoff)
    )
    co2, inr, cigs, count = res.one()
    return {
        "co2_saved_kg": round(float(co2), 2),
        "inr_saved": round(float(inr), 2),
        "cigarettes_avoided": round(float(cigs), 2),
        "total_actions": int(count),
    }


async def get_thirty_day_trend(db: AsyncSession, household_id: str) -> Dict[str, Any]:
    """Aggregate 30-day daily CO2, INR, cigarettes avoided, and action counts from ActionLog."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    res = await db.execute(
        select(ActionLog)
        .where(ActionLog.household_id == household_id, ActionLog.created_at >= cutoff)
        .order_by(ActionLog.created_at.asc())
    )
    rows = res.scalars().all()
    by_day: Dict[str, Dict[str, Any]] = {}
    total_co2 = 0.0
    total_inr = 0.0
    total_cigs = 0.0

    ist_tz = timezone(timedelta(hours=5, minutes=30))
    for row in rows:
        day_str = (
            row.created_at.astimezone(ist_tz).date().isoformat()
            if row.created_at
            else get_household_today().isoformat()
        )
        entry = by_day.setdefault(
            day_str,
            {"date": day_str, "co2_saved_kg": 0.0, "inr_saved": 0.0, "cigarettes_avoided": 0.0, "actions": 0},
        )
        co2 = float(row.co2_saved_kg or 0.0)
        inr = float(row.inr_saved or 0.0)
        cigs = float(row.cigarettes_avoided or 0.0)
        entry["co2_saved_kg"] = round(entry["co2_saved_kg"] + co2, 2)
        entry["inr_saved"] = round(entry["inr_saved"] + inr, 2)
        entry["cigarettes_avoided"] = round(entry["cigarettes_avoided"] + cigs, 2)
        entry["actions"] += 1
        total_co2 += co2
        total_inr += inr
        total_cigs += cigs

    return {
        "days": list(by_day.values()),
        "total_co2_saved_kg": round(total_co2, 2),
        "total_inr_saved": round(total_inr, 2),
        "total_cigarettes_avoided": round(total_cigs, 2),
        "total_actions": len(rows),
    }
