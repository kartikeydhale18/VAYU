from typing import List
from pydantic import BaseModel, Field


class HackItem(BaseModel):
    id: str
    title: str
    impact: str
    category: str


class IAQEstimateResponse(BaseModel):
    iaq_risk_score: int = Field(..., ge=0, le=100)
    risk_band: str
    purifier_ach: float
    top_hacks: List[HackItem]
    all_hacks: List[HackItem]


class ImpactPreviewRequest(BaseModel):
    pm25_ug_m3: float = Field(default=120.0, ge=0.0)
    from_commute: str = Field(default="petrol_car")
    to_commute: str = Field(default="metro_per_pkm")
    distance_km: float = Field(default=10.0, ge=0.0)
    duration_hours: float = Field(default=1.0, ge=0.0)
    mask_before: str = Field(default="none")
    mask_after: str = Field(default="fitted_n95_ffp2")
    occupancy: int = Field(default=1, ge=1)
    purifier_cadr: float = Field(default=0.0, ge=0.0)
    room_volume_m3: float = Field(default=45.0, gt=0.0)


class ImpactPreviewResponse(BaseModel):
    inhaled_dose_before_ug: float
    inhaled_dose_after_ug: float
    dose_avoided_ug: float
    cigarettes_before: float
    cigarettes_after: float
    cigarettes_avoided: float
    co2_saved_kg: float
    inr_saved: float
    purifier_ach: float
