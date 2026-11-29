"""
Phase 4 Community Layer Service:
- XSS-sanitized PIN-code micro-reports with strict 6-hour TTL
- 7-day collective neighborhood impact aggregation (zero personal/health data leaks)
"""

from datetime import datetime, timedelta, timezone
import html
import re
from typing import Any, Dict, List, Optional
from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from backend.app.models.community import CommunityReport
from backend.app.models.routine import ActionLog
from backend.app.models.user import Household

_TAG_RE = re.compile(r"<[^>]*>")
_WHITESPACE_RE = re.compile(r"\s+")


def sanitize_landmark_note(raw_note: Optional[str]) -> Optional[str]:
    """Strip HTML/script tags, any unmatched angle brackets, and cap at 100 chars."""
    if not raw_note:
        return None
    unescaped = html.unescape(raw_note)
    no_tags = _TAG_RE.sub("", unescaped).replace("<", "").replace(">", "")
    cleaned = _WHITESPACE_RE.sub(" ", no_tags).strip()
    if not cleaned:
        return None
    return cleaned[:100]


async def create_community_report(
    db: AsyncSession,
    household: Household,
    hazard_type: str,
    landmark_note: Optional[str] = None,
    pin_code_override: Optional[str] = None,
) -> CommunityReport:
    report = CommunityReport(
        household_id=household.id,
        pin_code=pin_code_override or household.pin_code,
        hazard_type=hazard_type,
        landmark_note=sanitize_landmark_note(landmark_note),
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return report


async def get_recent_reports(
    db: AsyncSession,
    pin_code: str,
    limit: int = 25,
) -> List[CommunityReport]:
    """Return active reports for pin_code strictly within the last 6 hours."""
    cutoff = datetime.now(timezone.utc) - timedelta(hours=6)
    res = await db.execute(
        select(CommunityReport)
        .where(
            CommunityReport.pin_code == pin_code,
            CommunityReport.created_at >= cutoff,
        )
        .order_by(CommunityReport.created_at.desc())
        .limit(limit)
    )
    return list(res.scalars().all())


async def get_pin_collective_impact(db: AsyncSession, pin_code: str) -> Dict[str, Any]:
    """Aggregate 7-day collective CO2/INR/actions for a PIN code without exposing personal data."""
    cutoff_7d = datetime.now(timezone.utc) - timedelta(days=7)
    cutoff_6h = datetime.now(timezone.utc) - timedelta(hours=6)

    impact_res = await db.execute(
        select(
            func.coalesce(func.sum(ActionLog.co2_saved_kg), 0.0),
            func.coalesce(func.sum(ActionLog.inr_saved), 0.0),
            func.count(ActionLog.id),
        )
        .join(Household, ActionLog.household_id == Household.id)
        .where(Household.pin_code == pin_code, ActionLog.created_at >= cutoff_7d)
    )
    co2, inr, actions = impact_res.one()

    reports_res = await db.execute(
        select(func.count(CommunityReport.id)).where(
            CommunityReport.pin_code == pin_code,
            CommunityReport.created_at >= cutoff_6h,
        )
    )
    active_reports = reports_res.scalar_one()

    return {
        "pin_code": pin_code,
        "co2_saved_kg": round(float(co2), 2),
        "inr_saved": round(float(inr), 2),
        "total_actions": int(actions),
        "active_reports_6h": int(active_reports or 0),
    }


async def get_pin_spike_alert(db: AsyncSession, pin_code: str) -> Dict[str, Any]:
    """Trigger neighborhood window-seal alert when >=2 burning/smog reports occur within 1 hour."""
    cutoff_1h = datetime.now(timezone.utc) - timedelta(hours=1)
    res = await db.execute(
        select(func.count(CommunityReport.id)).where(
            CommunityReport.pin_code == pin_code,
            CommunityReport.hazard_type.in_(["garbage_burning", "heavy_smog"]),
            CommunityReport.created_at >= cutoff_1h,
        )
    )
    count = int(res.scalar_one() or 0)
    spike_active = count >= 2
    return {
        "pin_code": pin_code,
        "spike_active": spike_active,
        "recent_spike_count_1h": count,
        "message": (
            f"Neighborhood Alert: {count} smoke/burning reports in PIN {pin_code} in the last hour — close windows now."
            if spike_active
            else None
        ),
    }
