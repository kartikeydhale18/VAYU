from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from backend.app.db.database import get_db
from backend.app.models.user import Household, User
from backend.app.routers.auth import get_current_user
from backend.app.schemas.iaq import (
    IAQEstimateResponse,
    ImpactPreviewRequest,
    ImpactPreviewResponse,
)
from backend.app.services.iaq_service import calculate_iaq_risk
from backend.app.services.impact_service import preview_choice_impact

router = APIRouter(prefix="/iaq", tags=["Indoor Air Quality & Impact Math"])


@router.get("/estimate", response_model=IAQEstimateResponse)
async def estimate_household_iaq(
    outdoor_pm25: float = Query(90.0, ge=0.0, description="Current outdoor PM2.5 (ug/m3)"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Calculate deterministic 0-100 IAQ risk score for the authenticated household."""
    result = await db.execute(select(Household).where(Household.user_id == current_user.id))
    hh = result.scalar_one_or_none()

    if hh is None:
        return IAQEstimateResponse(**calculate_iaq_risk(outdoor_pm25=outdoor_pm25))

    return IAQEstimateResponse(
        **calculate_iaq_risk(
            outdoor_pm25=outdoor_pm25,
            floor_level=hh.floor_level,
            cooking_fuel=hh.cooking_fuel,
            has_exhaust=hh.has_exhaust,
            cooling_type=hh.cooling_type,
            has_air_purifier=hh.has_air_purifier,
            purifier_cadr=hh.purifier_cadr or 0.0,
            room_volume_m3=hh.room_volume_m3 or 45.0,
            micro_env_tags=hh.micro_env_tags or [],
        )
    )


@router.post("/impact-preview", response_model=ImpactPreviewResponse)
async def compute_impact_preview(payload: ImpactPreviewRequest):
    """Compute all 5 deterministic impact formulas for a proposed commute/mask swap."""
    return ImpactPreviewResponse(**preview_choice_impact(**payload.model_dump()))
