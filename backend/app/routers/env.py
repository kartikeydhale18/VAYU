from typing import List, Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.db.database import get_db
from backend.app.schemas.env import AQIResponse
from backend.app.services.env_service import get_live_aqi
from backend.app.services.grap_service import get_grap_status
from backend.app.services.sky_service import analyze_sky_image

router = APIRouter(prefix="/env", tags=["Environmental & CPCB NAQI Engine"])


class SkyCheckRequest(BaseModel):
    image_base64: str = Field(..., min_length=8, max_length=900_000)
    mime_type: Literal["image/jpeg", "image/png", "image/webp"] = "image/jpeg"
    lat: float = Field(18.5204, ge=-90.0, le=90.0)
    lon: float = Field(73.8567, ge=-180.0, le=180.0)


@router.get("/grap")
async def get_grap_advisory(
    naqi: int = Query(..., ge=0, le=500),
    vulnerabilities: Optional[List[str]] = Query(default=None),
):
    """Return CPCB GRAP Stage (0-4) and household-tailored actions."""
    return get_grap_status(naqi=naqi, vulnerabilities=vulnerabilities)


@router.post("/sky-check")
async def check_my_sky(
    payload: SkyCheckRequest,
    db: AsyncSession = Depends(get_db),
):
    """Cross-check an outdoor sky photo with live Open-Meteo PM2.5 and Gemini Vision."""
    try:
        return await analyze_sky_image(
            image_base64=payload.image_base64,
            mime_type=payload.mime_type,
            lat=payload.lat,
            lon=payload.lon,
            db=db,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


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
