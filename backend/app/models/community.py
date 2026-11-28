from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from backend.app.db.database import Base
from backend.app.models.user import generate_uuid


class CommunityReport(Base):
    __tablename__ = "community_reports"

    id = Column(PG_UUID(as_uuid=False), primary_key=True, default=generate_uuid)
    household_id = Column(PG_UUID(as_uuid=False), ForeignKey("households.id", ondelete="CASCADE"), nullable=False)
    pin_code = Column(String(10), nullable=False, index=True)
    hazard_type = Column(String(50), nullable=False)
    landmark_note = Column(String(100), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
