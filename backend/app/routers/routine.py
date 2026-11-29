from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from backend.app.db.database import get_db
from backend.app.models.user import Household, User
from backend.app.routers.auth import get_current_user
from backend.app.schemas.routine import (
    AlternativeItem,
    DailyRoutineResponse,
    RoutineActionRequest,
    WeeklyImpactResponse,
)
from backend.app.services.alternatives_service import search_alternatives
from backend.app.services.env_service import get_live_aqi
from backend.app.services.routine_service import (
    find_safest_two_hour_window,
    get_household_today,
    get_or_create_daily_routine,
    get_thirty_day_trend,
    get_weekly_impact,
    perform_task_action,
)

router = APIRouter(tags=["Routines & Indian Alternatives"])


async def _get_household_or_404(user: User, db: AsyncSession) -> Household:
    res = await db.execute(select(Household).where(Household.user_id == user.id))
    hh = res.scalar_one_or_none()
    if not hh:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Please complete household onboarding first",
        )
    return hh


@router.get("/routines/today", response_model=DailyRoutineResponse)
async def get_today_routine(
    demo_smog: bool = Query(False, description="Apply Severe Smog override preview"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Idempotently clone today's routine from base_routines with live AQI & smog overrides."""
    hh = await _get_household_or_404(current_user, db)
    aqi = await get_live_aqi(lat=hh.latitude, lon=hh.longitude, demo_smog=demo_smog, db=db)
    hourly = aqi.get("hourly_forecast", [])
    daily = await get_or_create_daily_routine(
        db=db,
        household=hh,
        routine_date=get_household_today(),
        naqi=int(aqi.get("cpcb_naqi", 100)),
        hourly_forecast=hourly,
    )
    return DailyRoutineResponse(
        id=str(daily.id),
        household_id=str(daily.household_id),
        date=daily.date,
        tasks=daily.tasks or [],
        safest_window=find_safest_two_hour_window(hourly),
    )


@router.post("/routines/today/action", response_model=DailyRoutineResponse)
async def update_today_routine_action(
    payload: RoutineActionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark a daily routine task as 'done' or 'swap' and log its impact."""
    hh = await _get_household_or_404(current_user, db)
    daily = await perform_task_action(
        db=db,
        household_id=str(hh.id),
        routine_date=get_household_today(),
        task_id=payload.task_id,
        action=payload.action,
        chosen_alternative=payload.chosen_alternative,
    )
    if not daily:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Today's routine or task not found",
        )
    return DailyRoutineResponse(
        id=str(daily.id),
        household_id=str(daily.household_id),
        date=daily.date,
        tasks=daily.tasks or [],
    )


@router.get("/routines/weekly-impact", response_model=WeeklyImpactResponse)
async def read_weekly_impact(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return 7-day aggregated CO2 saved, INR saved, and cigarettes avoided."""
    hh = await _get_household_or_404(current_user, db)
    summary = await get_weekly_impact(db=db, household_id=str(hh.id))
    return WeeklyImpactResponse(**summary)


@router.get("/routines/trend")
async def read_thirty_day_trend(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return 30-day daily CO2, INR, and cigarette-equivalent exposure savings trend."""
    hh = await _get_household_or_404(current_user, db)
    return await get_thirty_day_trend(db=db, household_id=str(hh.id))


@router.get("/alternatives", response_model=List[AlternativeItem])
async def list_alternatives(
    budget_tier: Optional[str] = Query(None, pattern="^(budget|mid|premium)$"),
    category: Optional[str] = Query(None),
    q: Optional[str] = Query(None, max_length=100),
):
    """Browse grounded Indian clean-air alternatives filtered by budget, category, and query."""
    return search_alternatives(budget_tier=budget_tier, category=category, query=q)
