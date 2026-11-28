import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Boolean, Float, Integer, ForeignKey, JSON
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import relationship
from backend.app.core.security import EncryptedJSON
from backend.app.db.database import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(PG_UUID(as_uuid=False), primary_key=True, default=generate_uuid)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    household = relationship("Household", back_populates="user", uselist=False, cascade="all, delete-orphan")


class Household(Base):
    __tablename__ = "households"

    id = Column(PG_UUID(as_uuid=False), primary_key=True, default=generate_uuid)
    user_id = Column(PG_UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    city = Column(String(100), nullable=False)
    pin_code = Column(String(10), nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    micro_env_tags = Column(EncryptedJSON, default=list)
    floor_level = Column(String(50), default="mid")
    cooking_fuel = Column(String(50), default="lpg")
    has_exhaust = Column(Boolean, default=True)
    cooling_type = Column(String(50), default="ceiling_fan")
    has_air_purifier = Column(Boolean, default=False)
    purifier_cadr = Column(Float, default=0.0)
    room_volume_m3 = Column(Float, default=45.0)
    budget_tier = Column(String(50), default="budget")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="household")
    family_members = relationship("FamilyMember", back_populates="household", cascade="all, delete-orphan")


class FamilyMember(Base):
    __tablename__ = "family_members"

    id = Column(PG_UUID(as_uuid=False), primary_key=True, default=generate_uuid)
    household_id = Column(PG_UUID(as_uuid=False), ForeignKey("households.id", ondelete="CASCADE"), nullable=False)
    label = Column(String(100), nullable=False)
    age_group = Column(String(50), nullable=False)  # infant_0_5, child_6_17, adult_18_59, senior_60_plus
    sensitivities = Column(EncryptedJSON, default=list)      # asthma, allergic_rhinitis, copd_heart, pregnant
    primary_commute = Column(String(50), default="walk_bicycle")
    daily_distance_km = Column(Float, default=0.0)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    household = relationship("Household", back_populates="family_members")


class AQICache(Base):
    __tablename__ = "aqi_cache"

    grid_lat = Column(Float, primary_key=True)
    grid_lon = Column(Float, primary_key=True)
    raw_pollutants = Column(JSON, nullable=False)
    hourly_forecast = Column(JSON, nullable=False)
    cpcb_naqi = Column(Integer, nullable=False)
    dominant_pollutant = Column(String(50), nullable=False)
    severe_smog = Column(Boolean, default=False)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
