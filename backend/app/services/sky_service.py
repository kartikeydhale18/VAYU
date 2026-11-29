"""
Check My Sky (Fog vs. Smog Cross-Check):
Uses Gemini Vision (gemini-3.1-flash-lite) when available and deterministically
cross-checks against live Open-Meteo PM2.5 & CPCB NAQI so toxic smog is never
mislabeled as harmless morning fog.
"""

import base64
import binascii
import json
from typing import Any, Dict, Literal
import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.config import settings
from backend.app.services.env_service import get_live_aqi

MAX_IMAGE_BYTES = 600 * 1024  # 600 KB decoded ceiling


def _deterministic_sky_verdict(pm25: float, naqi: int, ai_label: str | None = None, ai_note: str | None = None) -> Dict[str, Any]:
    """Apply physics ground-truth override over visual classification."""
    if pm25 > 60.0 or naqi > 100:
        classification = "smog_mixed_fog" if ai_label == "clean_fog" else "toxic_smog"
        headline = (
            "Smog-Mixed Fog Detected — High PM2.5"
            if classification == "smog_mixed_fog"
            else "Toxic Smog Confirmed"
        )
        advice = (
            f"Live PM2.5 is {round(pm25)} µg/m³ (CPCB NAQI {naqi}). Even if mist looks like fog, "
            "particulate pollution is above safe limits—keep windows closed and wear an N95 outdoors."
        )
        is_safe = False
    else:
        classification = "clean_fog"
        headline = "Likely Clean Morning Fog / Clear Air"
        advice = (
            f"Live PM2.5 is {round(pm25)} µg/m³ (CPCB NAQI {naqi}), within CPCB safe bounds. "
            "Visibility drop is likely moisture/fog rather than severe particulate smog."
        )
        is_safe = True

    return {
        "classification": classification,
        "headline": headline,
        "advice": advice,
        "is_safe_air": is_safe,
        "live_pm25": round(pm25, 1),
        "live_naqi": naqi,
        "visual_note": ai_note,
        "used_ai": ai_label is not None,
    }


async def analyze_sky_image(
    image_base64: str,
    mime_type: Literal["image/jpeg", "image/png", "image/webp"],
    lat: float,
    lon: float,
    db: AsyncSession | None = None,
) -> Dict[str, Any]:
    """Validate image payload, fetch live AQI, and cross-check via Gemini Vision."""
    cleaned_b64 = image_base64.split(",", 1)[-1].strip()
    try:
        raw_bytes = base64.b64decode(cleaned_b64, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError("Invalid base64 image payload.") from exc

    if len(raw_bytes) == 0 or len(raw_bytes) > MAX_IMAGE_BYTES:
        raise ValueError("Image size must be between 1 byte and 600 KB.")

    aqi = await get_live_aqi(lat=lat, lon=lon, demo_smog=False, db=db)
    pm25 = float(aqi.get("raw_pollutants", {}).get("pm2_5", 45.0))
    naqi = int(aqi.get("cpcb_naqi", 80))

    if not settings.GEMINI_API_KEY:
        return _deterministic_sky_verdict(pm25=pm25, naqi=naqi)

    prompt = (
        "Inspect this outdoor sky/street photo from India. Classify visual appearance strictly as one of: "
        '"clean_fog", "toxic_smog", or "clear_sky". '
        f"Context: live PM2.5={round(pm25, 1)} ug/m3, CPCB NAQI={naqi}. "
        'Return JSON only: {"label": "clean_fog|toxic_smog|clear_sky", "note": "one short sentence"}.'
    )
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent"
    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": mime_type, "data": cleaned_b64}},
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "maxOutputTokens": 120,
            "responseMimeType": "application/json",
        },
    }

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(url, params={"key": settings.GEMINI_API_KEY}, json=payload)
        if resp.status_code >= 400:
            return _deterministic_sky_verdict(pm25=pm25, naqi=naqi)
        data = resp.json()
        parts = ((data.get("candidates") or [{}])[0].get("content") or {}).get("parts") or []
        raw_text = "".join(p.get("text", "") for p in parts if "text" in p).strip()
        parsed = json.loads(raw_text)
        ai_label = parsed.get("label") if parsed.get("label") in ("clean_fog", "toxic_smog", "clear_sky") else None
        ai_note = str(parsed.get("note", ""))[:180] if parsed.get("note") else None
        return _deterministic_sky_verdict(pm25=pm25, naqi=naqi, ai_label=ai_label, ai_note=ai_note)
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return _deterministic_sky_verdict(pm25=pm25, naqi=naqi)
