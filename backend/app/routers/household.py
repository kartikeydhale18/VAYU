from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload

from backend.app.db.database import get_db
from backend.app.models.user import User, Household, FamilyMember
from backend.app.schemas.household import (
    HouseholdCreateRequest,
    HouseholdResponse,
    FamilyMemberCreateRequest,
    FamilyMemberResponse,
)
from backend.app.routers.auth import get_current_user

router = APIRouter(prefix="/household", tags=["Household & Family Roster"])


@router.post("", response_model=HouseholdResponse, status_code=status.HTTP_201_CREATED)
async def create_or_update_household(
    payload: HouseholdCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Create or update household baseline profile and family roster."""
    result = await db.execute(
        select(Household)
        .options(selectinload(Household.family_members))
        .where(Household.user_id == current_user.id)
    )
    household = result.scalar_one_or_none()

    if household:
        # Update existing household
        household.city = payload.city
        household.pin_code = payload.pin_code
        household.latitude = payload.latitude
        household.longitude = payload.longitude
        household.micro_env_tags = payload.micro_env_tags
        household.floor_level = payload.floor_level
        household.cooking_fuel = payload.cooking_fuel
        household.has_exhaust = payload.has_exhaust
        household.cooling_type = payload.cooling_type
        household.has_air_purifier = payload.has_air_purifier
        household.purifier_cadr = payload.purifier_cadr
        household.room_volume_m3 = payload.room_volume_m3
        household.budget_tier = payload.budget_tier
    else:
        # Create new household
        household = Household(
            user_id=current_user.id,
            city=payload.city,
            pin_code=payload.pin_code,
            latitude=payload.latitude,
            longitude=payload.longitude,
            micro_env_tags=payload.micro_env_tags,
            floor_level=payload.floor_level,
            cooking_fuel=payload.cooking_fuel,
            has_exhaust=payload.has_exhaust,
            cooling_type=payload.cooling_type,
            has_air_purifier=payload.has_air_purifier,
            purifier_cadr=payload.purifier_cadr,
            room_volume_m3=payload.room_volume_m3,
            budget_tier=payload.budget_tier,
        )
        db.add(household)
        await db.flush()

    # Replace family members on update/create when supplied
    if payload.family_members is not None:
        household.family_members.clear()
        await db.flush()
        for member_data in payload.family_members:
            member = FamilyMember(
                household_id=household.id,
                label=member_data.label,
                age_group=member_data.age_group,
                sensitivities=member_data.sensitivities,
                primary_commute=member_data.primary_commute,
                daily_distance_km=member_data.daily_distance_km,
            )
            db.add(member)

    await db.commit()

    # Re-query with eager load for full response
    result = await db.execute(
        select(Household)
        .options(selectinload(Household.family_members))
        .where(Household.id == household.id)
    )
    return result.scalar_one()


@router.get("", response_model=HouseholdResponse)
async def get_household(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Retrieve current user's household profile and family members."""
    result = await db.execute(
        select(Household)
        .options(selectinload(Household.family_members))
        .where(Household.user_id == current_user.id)
    )
    household = result.scalar_one_or_none()
    if not household:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Household profile has not been configured yet"
        )
    return household


@router.post("/members", response_model=FamilyMemberResponse, status_code=status.HTTP_201_CREATED)
async def add_family_member(
    payload: FamilyMemberCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Add a new family member to the user's household roster."""
    result = await db.execute(select(Household).where(Household.user_id == current_user.id))
    household = result.scalar_one_or_none()
    if not household:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please complete household onboarding before adding family members"
        )
    
    member = FamilyMember(
        household_id=household.id,
        label=payload.label,
        age_group=payload.age_group,
        sensitivities=payload.sensitivities,
        primary_commute=payload.primary_commute,
        daily_distance_km=payload.daily_distance_km,
    )
    db.add(member)
    await db.commit()
    await db.refresh(member)
    return member


@router.delete("/members/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_family_member(
    member_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Delete a family member from the roster."""
    result = await db.execute(
        select(FamilyMember)
        .join(Household)
        .where(FamilyMember.id == member_id, Household.user_id == current_user.id)
    )
    member = result.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Family member not found")
    
    await db.delete(member)
    await db.commit()
    return None
