from typing import List, Literal
from pydantic import BaseModel, Field

CommuteMode = Literal[
    "petrol_2w",
    "petrol_car",
    "diesel_car",
    "cng_auto",
    "city_bus_per_pkm",
    "ev_2w_grid",
    "ev_car_grid",
    "metro_per_pkm",
    "walk_bicycle",
]

MaskType = Literal["none", "cloth_surgical", "fitted_n95_ffp2"]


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
    pm25_ug_m3: float = Field(default=120.0, ge=0.0, le=5000.0)
    from_commute: CommuteMode = Field(default="petrol_car")
    to_commute: CommuteMode = Field(default="metro_per_pkm")
    distance_km: float = Field(default=10.0, ge=0.0, le=2000.0)
    duration_hours: float = Field(default=1.0, ge=0.0, le=24.0)
    mask_before: MaskType = Field(default="none")
    mask_after: MaskType = Field(default="fitted_n95_ffp2")
    occupancy: int = Field(default=1, ge=1, le=20)
    purifier_cadr: float = Field(default=0.0, ge=0.0, le=5000.0)
    room_volume_m3: float = Field(default=45.0, ge=1.0, le=10000.0)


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
