from datetime import date
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class RoutineTaskItem(BaseModel):
    task_id: str
    time_slot: str
    task_title: str
    is_indoor: bool = False
    default_alternative: Optional[str] = None
    chosen_alternative: Optional[str] = None
    status: Literal["pending", "done", "swapped"] = "pending"
    is_smog_adapted: bool = False
    impact_factor: Dict[str, Any] = Field(default_factory=dict)


class DailyRoutineResponse(BaseModel):
    id: str
    household_id: str
    date: date
    tasks: List[RoutineTaskItem]
    safest_window: Optional[Dict[str, Any]] = None


class RoutineActionRequest(BaseModel):
    task_id: str
    action: Literal["done", "swap"]
    chosen_alternative: Optional[str] = Field(default=None, max_length=255)


class WeeklyImpactResponse(BaseModel):
    co2_saved_kg: float
    inr_saved: float
    cigarettes_avoided: float
    total_actions: int


class AlternativeItem(BaseModel):
    id: str
    name: str
    category: str
    budget_tier: Literal["budget", "mid", "premium"]
    cost_inr_min: int
    cost_inr_max: int
    impact_summary: str
    caveat: str
