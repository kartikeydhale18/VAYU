from collections import defaultdict, deque
import time
from typing import Deque, Dict
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload

from backend.app.agents.llm_router import build_compact_context, stream_dual_llm_response
from backend.app.db.database import get_db
from backend.app.models.user import Household, User
from backend.app.routers.auth import get_current_user
from backend.app.schemas.chat import ChatStreamRequest
from backend.app.services.env_service import get_live_aqi

router = APIRouter(prefix="/chat", tags=["Phase 3 Dual-LLM Assistant"])

# Sliding-window in-memory rate limit: 15 requests / 60 seconds per user
_RATE_LIMIT_MAX = 15
_RATE_LIMIT_WINDOW_SEC = 60.0
_user_request_timestamps: Dict[str, Deque[float]] = defaultdict(deque)


def _enforce_rate_limit(user_id: str) -> None:
    now = time.monotonic()
    q = _user_request_timestamps[user_id]
    while q and now - q[0] >= _RATE_LIMIT_WINDOW_SEC:
        q.popleft()
    if len(q) >= _RATE_LIMIT_MAX:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded: max 15 chat requests per minute.",
        )
    q.append(now)


@router.post("/stream")
async def chat_stream(
    payload: ChatStreamRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Stream Dual-LLM (Gemini Generator + Groq Critic) response over SSE."""
    _enforce_rate_limit(str(current_user.id))

    res = await db.execute(
        select(Household)
        .options(selectinload(Household.family_members))
        .where(Household.user_id == current_user.id)
    )
    household = res.scalar_one_or_none()
    if not household:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Please complete household onboarding before using VAYU AI chat.",
        )

    aqi = await get_live_aqi(
        lat=household.latitude,
        lon=household.longitude,
        demo_smog=payload.demo_smog,
        db=db,
    )
    vulnerabilities = sorted(
        {
            *(s for m in household.family_members for s in (m.sensitivities or [])),
            *(
                m.age_group
                for m in household.family_members
                if m.age_group in ("infant_0_5", "senior_60_plus")
            ),
        }
    )

    context = build_compact_context(
        from_screen=payload.from_screen,
        live_naqi=int(aqi.get("cpcb_naqi", 100)),
        severe_smog=bool(aqi.get("severe_smog", False)),
        household=household,
        vulnerabilities=vulnerabilities,
    )

    return StreamingResponse(
        stream_dual_llm_response(
            user_message=payload.message,
            context=context,
            household=household,
            db=db,
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
