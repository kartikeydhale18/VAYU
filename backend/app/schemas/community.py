from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field

HazardType = Literal[
    "garbage_burning",
    "heavy_smog",
    "construction_dust",
    "traffic_choke",
]


class CommunityReportCreate(BaseModel):
    hazard_type: HazardType
    landmark_note: Optional[str] = Field(default=None, max_length=200)
    pin_code: Optional[str] = Field(default=None, pattern=r"^\d{6}$")


class CommunityReportResponse(BaseModel):
    id: str
    pin_code: str
    hazard_type: str
    landmark_note: Optional[str] = None
    created_at: datetime


class CommunityImpactResponse(BaseModel):
    pin_code: str
    co2_saved_kg: float
    inr_saved: float
    total_actions: int
    active_reports_6h: int
