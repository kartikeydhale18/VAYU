from datetime import date, datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    JSON,
    String,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from backend.app.core.security import EncryptedJSON
from backend.app.db.database import Base
from backend.app.models.user import generate_uuid


class BaseRoutine(Base):
    __tablename__ = "base_routines"

    id = Column(PG_UUID(as_uuid=False), primary_key=True, default=generate_uuid)
    household_id = Column(PG_UUID(as_uuid=False), ForeignKey("households.id", ondelete="CASCADE"), nullable=False)
    time_slot = Column(String(50), nullable=False)
    task_title = Column(String(255), nullable=False)
    target_member_id = Column(PG_UUID(as_uuid=False), ForeignKey("family_members.id", ondelete="SET NULL"), nullable=True)
    is_indoor = Column(Boolean, default=False)
    default_alternative = Column(String(255), nullable=True)
    impact_factor = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class DailyRoutine(Base):
    __tablename__ = "daily_routines"
    __table_args__ = (UniqueConstraint("household_id", "date", name="unique_household_date"),)

    id = Column(PG_UUID(as_uuid=False), primary_key=True, default=generate_uuid)
    household_id = Column(PG_UUID(as_uuid=False), ForeignKey("households.id", ondelete="CASCADE"), nullable=False)
    date = Column(Date, nullable=False, default=date.today)
    tasks = Column(EncryptedJSON, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


class ActionLog(Base):
    __tablename__ = "action_logs"

    id = Column(PG_UUID(as_uuid=False), primary_key=True, default=generate_uuid)
    household_id = Column(PG_UUID(as_uuid=False), ForeignKey("households.id", ondelete="CASCADE"), nullable=False)
    task_title = Column(String(255), nullable=False)
    chosen_alternative = Column(String(255), nullable=True)
    co2_saved_kg = Column(Float, default=0.0)
    inr_saved = Column(Float, default=0.0)
    cigarettes_avoided = Column(Float, default=0.0)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
