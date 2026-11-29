from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from backend.app.db.database import get_db
from backend.app.models.user import Household, User
from backend.app.routers.auth import get_current_user
from backend.app.schemas.community import (
    CommunityImpactResponse,
    CommunityReportCreate,
    CommunityReportResponse,
)
from backend.app.services.community_service import (
    create_community_report,
    get_pin_collective_impact,
    get_pin_spike_alert,
    get_recent_reports,
)

router = APIRouter(prefix="/community", tags=["Phase 4 Community Layer"])


@router.post("/reports", response_model=CommunityReportResponse, status_code=status.HTTP_201_CREATED)
async def submit_community_report(
    payload: CommunityReportCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Submit a PIN-code hazard report (6-hr TTL, HTML/XSS sanitized)."""
    res = await db.execute(select(Household).where(Household.user_id == current_user.id))
    hh = res.scalar_one_or_none()
    if not hh:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Please complete household onboarding before posting community reports.",
        )

    report = await create_community_report(
        db=db,
        household=hh,
        hazard_type=payload.hazard_type,
        landmark_note=payload.landmark_note,
        pin_code_override=payload.pin_code,
    )
    return CommunityReportResponse(
        id=str(report.id),
        pin_code=report.pin_code,
        hazard_type=report.hazard_type,
        landmark_note=report.landmark_note,
        created_at=report.created_at,
    )


@router.get("/reports", response_model=List[CommunityReportResponse])
async def list_community_reports(
    pin_code: str = Query(..., pattern=r"^\d{6}$"),
    db: AsyncSession = Depends(get_db),
):
    """Fetch active hazard reports for a PIN code within the last 6 hours."""
    try:
        rows = await get_recent_reports(db=db, pin_code=pin_code)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Community reports temporarily unavailable.") from exc
    return [
        CommunityReportResponse(
            id=str(r.id),
            pin_code=r.pin_code,
            hazard_type=r.hazard_type,
            landmark_note=r.landmark_note,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.get("/impact", response_model=CommunityImpactResponse)
async def read_community_impact(
    pin_code: str = Query(..., pattern=r"^\d{6}$"),
    db: AsyncSession = Depends(get_db),
):
    """Return 7-day collective neighborhood impact for a PIN code."""
    try:
        summary = await get_pin_collective_impact(db=db, pin_code=pin_code)
        return CommunityImpactResponse(**summary)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Community impact temporarily unavailable.") from exc


@router.get("/alerts")
async def read_community_spike_alert(
    pin_code: str = Query(..., pattern=r"^\d{6}$"),
    db: AsyncSession = Depends(get_db),
):
    """Return 1-hour neighborhood burning/smog spike alert for a PIN code."""
    try:
        return await get_pin_spike_alert(db=db, pin_code=pin_code)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Community alerts temporarily unavailable.") from exc
