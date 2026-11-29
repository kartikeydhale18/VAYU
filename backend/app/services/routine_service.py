"""
Deterministic Routine Engine (DB persistence & impact aggregation):
- Idempotent Base -> Daily routine cloning
- Task completion / swap logging + 7-day & 30-day impact aggregation
"""

from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from backend.app.models.routine import ActionLog, BaseRoutine, DailyRoutine
from backend.app.models.user import Household
from backend.app.services.routine_window_service import (
    apply_smog_overrides,
    build_default_base_tasks,
    find_safest_two_hour_window,
    get_household_today,
)

__all__ = [
    "apply_smog_overrides",
    "build_default_base_tasks",
    "find_safest_two_hour_window",
    "get_household_today",
    "get_or_create_daily_routine",
    "perform_task_action",
    "get_weekly_impact",
    "get_thirty_day_trend",
]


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
