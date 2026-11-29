"""
6:00 AM IST Daily Smog Briefing Job (run via EC2 cron inside Docker):
    docker exec vayu-backend python -m backend.app.jobs.daily_briefing
"""

import asyncio
from email.message import EmailMessage
import logging
import smtplib
from typing import Any, Dict, List
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload

from backend.app.core.config import settings
from backend.app.db.database import async_session_maker
from backend.app.models.user import Household
from backend.app.services.env_service import get_live_aqi
from backend.app.services.grap_service import get_grap_status
from backend.app.services.routine_service import find_safest_two_hour_window

logger = logging.getLogger("vayu.briefing")


def build_briefing_email(
    recipient_email: str,
    city: str,
    pin_code: str,
    naqi: int,
    category: str,
    safest_window: Dict[str, Any] | None,
    vulnerabilities: List[str],
) -> EmailMessage:
    """Build a 1-glance GRAP-aligned morning briefing email."""
    grap = get_grap_status(naqi=naqi, vulnerabilities=vulnerabilities)
    window_text = (
        f"{safest_window['label']} (avg {safest_window['avg_pm25']} µg/m³)"
        if safest_window
        else "Keep windows sealed today (no safe clean-air window)"
    )
    actions_text = "\n".join(f"- {a}" for a in grap["actions"][:2])

    msg = EmailMessage()
    msg["Subject"] = f"[VAYU] {city} ({pin_code}): CPCB NAQI {naqi} · {grap['title']}"
    msg["From"] = settings.SMTP_FROM_EMAIL or settings.SMTP_USER or "noreply@vayu.local"
    msg["To"] = recipient_email
    msg.set_content(
        f"Good morning! Here is today's VAYU Air Briefing for {city} (PIN {pin_code}):\n\n"
        f"• Live CPCB NAQI: {naqi} ({category})\n"
        f"• GRAP Status: {grap['title']}\n"
        f"• Safest Waking Window: {window_text}\n\n"
        f"Top Actions for Your Household:\n{actions_text}\n"
    )
    return msg


def _send_smtp(msg: EmailMessage) -> None:
    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
        server.starttls()
        if settings.SMTP_USER and settings.SMTP_PASSWORD:
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)


async def run_daily_briefing() -> int:
    """Send morning briefings to all onboarded households when SMTP is configured."""
    if not settings.SMTP_HOST:
        logger.info("SMTP_HOST not configured; skipping email dispatch.")
        return 0

    sent = 0
    async with async_session_maker() as db:
        res = await db.execute(
            select(Household).options(selectinload(Household.user), selectinload(Household.family_members))
        )
        households = res.scalars().all()
        for hh in households:
            if not hh.user or not hh.user.email:
                continue
            aqi = await get_live_aqi(lat=hh.latitude, lon=hh.longitude, demo_smog=False, db=db)
            safest = find_safest_two_hour_window(aqi.get("hourly_forecast", []))
            vulns = [s for m in (hh.family_members or []) for s in (m.sensitivities or [])]
            msg = build_briefing_email(
                recipient_email=hh.user.email,
                city=hh.city,
                pin_code=hh.pin_code,
                naqi=int(aqi["cpcb_naqi"]),
                category=str(aqi["category"]),
                safest_window=safest,
                vulnerabilities=vulns,
            )
            await asyncio.to_thread(_send_smtp, msg)
            sent += 1
    return sent


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    count = asyncio.run(run_daily_briefing())
    logger.info("Sent %d morning briefing(s).", count)
