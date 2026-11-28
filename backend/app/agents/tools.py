"""
4 Pydantic-validated deterministic tools for Phase 3 Dual-LLM Assistant.
Security: household_id is ALWAYS injected from the verified JWT session, never from LLM arguments.
"""

from typing import Any, Dict, Literal, Optional, Tuple
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.models.user import Household
from backend.app.schemas.iaq import CommuteMode, MaskType
from backend.app.services.alternatives_service import search_alternatives as _search_alternatives
from backend.app.services.env_service import get_live_aqi
from backend.app.services.impact_service import preview_choice_impact
from backend.app.services.routine_service import (
    find_safest_two_hour_window,
    get_household_today,
    get_or_create_daily_routine,
    perform_task_action,
)


class GetAQIForecastArgs(BaseModel):
    lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    demo_smog: bool = False


class UpdateDailyRoutineArgs(BaseModel):
    task_id: str = Field(..., min_length=1, max_length=64)
    action: Literal["done", "swap"] = "swap"
    chosen_alternative: Optional[str] = Field(default=None, max_length=255)


class CalculateChoiceImpactArgs(BaseModel):
    pm25_ug_m3: float = Field(default=120.0, ge=0.0, le=5000.0)
    from_commute: CommuteMode = "petrol_car"
    to_commute: CommuteMode = "metro_per_pkm"
    distance_km: float = Field(default=10.0, ge=0.0, le=2000.0)
    duration_hours: float = Field(default=1.0, ge=0.0, le=24.0)
    mask_before: MaskType = "none"
    mask_after: MaskType = "fitted_n95_ffp2"


class SearchAlternativesArgs(BaseModel):
    budget_tier: Optional[Literal["budget", "mid", "premium"]] = None
    category: Optional[str] = Field(default=None, max_length=40)
    query: Optional[str] = Field(default=None, max_length=80)


TOOL_DECLARATIONS = [
    {
        "name": "get_aqi_forecast",
        "description": "Get live Indian CPCB NAQI, PM2.5, PM10, and safest 2-hour window for the household.",
        "parameters": {
            "type": "object",
            "properties": {
                "demo_smog": {"type": "boolean", "description": "Whether severe smog simulation is active."}
            },
        },
    },
    {
        "name": "update_daily_routine",
        "description": "Mark a task done or swap an outdoor/high-emission task (e.g. morning_walk, daily_commute, kitchen_tadka, home_ventilation, evening_indoor_sweep) for today's routine.",
        "parameters": {
            "type": "object",
            "properties": {
                "task_id": {
                    "type": "string",
                    "description": "Task identifier such as morning_walk, daily_commute, kitchen_tadka, home_ventilation, or evening_indoor_sweep.",
                },
                "action": {"type": "string", "enum": ["done", "swap"]},
                "chosen_alternative": {
                    "type": "string",
                    "description": "New indoor or low-emission alternative text, e.g. 'Indoor yoga/stretching instead of 6 PM walk'.",
                },
            },
            "required": ["task_id", "action"],
        },
    },
    {
        "name": "calculate_choice_impact",
        "description": "Compute exact inhaled PM2.5 dose avoided, cigarette equivalents, WRI India CO2 saved (kg), and INR saved.",
        "parameters": {
            "type": "object",
            "properties": {
                "pm25_ug_m3": {"type": "number"},
                "from_commute": {"type": "string"},
                "to_commute": {"type": "string"},
                "distance_km": {"type": "number"},
                "duration_hours": {"type": "number", "description": "Exposure duration in hours (default 1.0)."},
                "mask_before": {"type": "string"},
                "mask_after": {"type": "string"},
            },
        },
    },
    {
        "name": "search_alternatives",
        "description": "Search grounded Indian clean-air alternatives (N95 masks, DIY purifiers, commute swaps, kitchen exhaust).",
        "parameters": {
            "type": "object",
            "properties": {
                "budget_tier": {"type": "string", "enum": ["budget", "mid", "premium"]},
                "category": {"type": "string"},
                "query": {"type": "string"},
            },
        },
    },
]


async def execute_tool(
    name: str,
    raw_args: Dict[str, Any],
    household: Household,
    db: AsyncSession,
) -> Tuple[Dict[str, Any], bool]:
    """
    Validate LLM tool arguments with Pydantic and execute the deterministic service.
    Returns (tool_output_dict, routine_updated_flag).
    """
    if name == "get_aqi_forecast":
        args = GetAQIForecastArgs(**raw_args)
        lat = args.lat if args.lat is not None else household.latitude
        lon = args.lon if args.lon is not None else household.longitude
        aqi = await get_live_aqi(lat=lat, lon=lon, demo_smog=args.demo_smog, db=db)
        safest = find_safest_two_hour_window(aqi.get("hourly_forecast", []))
        return {
            "cpcb_naqi": aqi["cpcb_naqi"],
            "category": aqi["category"],
            "pm25": aqi["raw_pollutants"].get("pm2_5"),
            "pm10": aqi["raw_pollutants"].get("pm10"),
            "severe_smog": aqi["severe_smog"],
            "safest_window": safest,
        }, False

    if name == "update_daily_routine":
        args = UpdateDailyRoutineArgs(**raw_args)
        today_ist = get_household_today()
        # Ensure today's daily_routine exists before mutating it
        await get_or_create_daily_routine(
            db=db,
            household=household,
            routine_date=today_ist,
            naqi=150,
            hourly_forecast=[],
        )
        updated = await perform_task_action(
            db=db,
            household_id=str(household.id),
            routine_date=today_ist,
            task_id=args.task_id,
            action=args.action,
            chosen_alternative=args.chosen_alternative,
        )
        if not updated:
            return {"updated": False, "error": f"Task '{args.task_id}' not found in today's routine"}, False
        return {
            "updated": True,
            "task_id": args.task_id,
            "action": args.action,
            "chosen_alternative": args.chosen_alternative,
        }, True

    if name == "calculate_choice_impact":
        args = CalculateChoiceImpactArgs(**raw_args)
        return preview_choice_impact(**args.model_dump()), False

    if name == "search_alternatives":
        args = SearchAlternativesArgs(**raw_args)
        items = _search_alternatives(
            budget_tier=args.budget_tier,
            category=args.category,
            query=args.query,
        )[:5]
        return {"count": len(items), "items": items}, False

    raise ValueError(f"Unsupported tool: {name}")
