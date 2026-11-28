from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class FamilyMemberBase(BaseModel):
    label: str = Field(..., json_schema_extra={"example": "Dad"})
    age_group: str = Field(..., json_schema_extra={"example": "senior_60_plus"})
    sensitivities: List[str] = Field(default_factory=list, json_schema_extra={"example": ["asthma"]})
    primary_commute: str = Field(default="walk_bicycle", json_schema_extra={"example": "city_bus"})
    daily_distance_km: float = Field(default=0.0, ge=0.0)


class FamilyMemberCreateRequest(FamilyMemberBase):
    pass


class FamilyMemberResponse(FamilyMemberBase):
    id: str
    household_id: str

    model_config = ConfigDict(from_attributes=True)


class HouseholdBase(BaseModel):
    city: str = Field(..., json_schema_extra={"example": "Pune"})
    pin_code: str = Field(..., json_schema_extra={"example": "411001"})
    latitude: float = Field(..., json_schema_extra={"example": 18.5204})
    longitude: float = Field(..., json_schema_extra={"example": 73.8567})
    micro_env_tags: List[str] = Field(
        default_factory=list,
        json_schema_extra={"example": ["main_road", "dense_residential"]},
    )
    floor_level: str = Field(default="mid", json_schema_extra={"example": "ground"})
    cooking_fuel: str = Field(default="lpg", json_schema_extra={"example": "lpg"})
    has_exhaust: bool = Field(default=True)
    cooling_type: str = Field(default="ceiling_fan")
    has_air_purifier: bool = Field(default=False)
    purifier_cadr: float = Field(default=0.0)
    room_volume_m3: float = Field(default=45.0)
    budget_tier: str = Field(default="budget", json_schema_extra={"example": "budget"})


class HouseholdCreateRequest(HouseholdBase):
    family_members: List[FamilyMemberCreateRequest] = Field(default_factory=list)


class HouseholdResponse(HouseholdBase):
    id: str
    user_id: str
    family_members: List[FamilyMemberResponse] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)
