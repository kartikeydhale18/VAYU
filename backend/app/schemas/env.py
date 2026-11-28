from typing import Dict, List, Optional, Any
from pydantic import BaseModel, Field


class HourlyAQIPoint(BaseModel):
    time: str
    pm25: float
    pm10: float
    predicted_naqi: int


class AQIResponse(BaseModel):
    grid_lat: float
    grid_lon: float
    cpcb_naqi: int = Field(..., ge=0, le=500, description="Indian CPCB National AQI (0-500)")
    category: str = Field(..., json_schema_extra={"example": "Very Poor"})
    dominant_pollutant: str = Field(..., json_schema_extra={"example": "PM2.5"})
    color: str = Field(..., json_schema_extra={"example": "#EF4444"})
    badge_class: str
    health_impact: str
    severe_smog: bool = False
    is_demo: bool = False
    is_stale: bool = False
    from_cache: bool = False
    raw_pollutants: Dict[str, Any]
    hourly_forecast: List[HourlyAQIPoint] = Field(default_factory=list)
    updated_at: str
