from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.db.database import get_db
from backend.app.schemas.env import AQIResponse
from backend.app.services.env_service import get_live_aqi

router = APIRouter(prefix="/env", tags=["Environmental & CPCB NAQI Engine"])


@router.get("/aqi", response_model=AQIResponse)
async def get_aqi(
    lat: float = Query(18.5204, ge=-90.0, le=90.0, description="Latitude (default: Pune)"),
    lon: float = Query(73.8567, ge=-180.0, le=180.0, description="Longitude (default: Pune)"),
    demo_smog: bool = Query(False, description="Simulate Severe Smog Mode (NAQI > 400) for testing"),
    db: AsyncSession = Depends(get_db)
):
    """
    Get live Indian CPCB National AQI, dominant pollutant, health severity,
    and 24-hour hourly forecast cached on a 2-decimal grid.
    """
    data = await get_live_aqi(lat=lat, lon=lon, demo_smog=demo_smog, db=db)
    return AQIResponse(**data)
