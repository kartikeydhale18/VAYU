"""
Deterministic Indian CPCB GRAP (Graded Response Action Plan) stage classifier
and household-tailored alert builder.
"""

from typing import Any, Dict, List


def get_grap_status(naqi: int, vulnerabilities: List[str] | None = None) -> Dict[str, Any]:
    """Map CPCB NAQI (0-500) to official GRAP Stage (0-4) and household actions."""
    vulns = set(vulnerabilities or [])
    has_sensitive = bool(vulns & {"asthma", "copd_heart", "pregnant", "allergic_rhinitis"})

    if naqi > 450:
        actions = [
            "Emergency shelter indoors with windows sealed and HEPA purifier on high.",
            "Zero outdoor exposure; use fitted N95/FFP2 if emergency travel is unavoidable.",
        ]
        if has_sensitive:
            actions.append("Keep rescue inhalers/medications accessible for asthma & heart-sensitive members.")
        return {
            "stage": 4,
            "stage_roman": "IV",
            "title": "GRAP Stage IV · Severe+",
            "severity": "critical",
            "summary": "Emergency pollution spike (>450 NAQI). Avoid all outdoor exertion.",
            "actions": actions,
        }

    if naqi > 400:
        actions = [
            "Shift morning walks and exercise completely indoors.",
            "Keep windows sealed; switch petrol/2-wheeler commutes to Metro or WFH.",
        ]
        if has_sensitive:
            actions.append("Children, seniors, and asthma patients must remain indoors.")
        return {
            "stage": 3,
            "stage_roman": "III",
            "title": "GRAP Stage III · Severe",
            "severity": "high",
            "summary": "Severe winter smog (401–450 NAQI). Outdoor workouts & open windows unsafe.",
            "actions": actions,
        }

    if naqi > 300:
        actions = [
            "Use fitted N95 masks for commutes; run kitchen exhaust during tadka.",
            "Wet-mop floors instead of dry sweeping to prevent dust resuspension.",
        ]
        if has_sensitive:
            actions.append("Limit outdoor exposure for sensitive members to the cleanest afternoon window.")
        return {
            "stage": 2,
            "stage_roman": "II",
            "title": "GRAP Stage II · Very Poor",
            "severity": "elevated",
            "summary": "Very Poor air (301–400 NAQI). Expect respiratory irritation on prolonged exposure.",
            "actions": actions,
        }

    if naqi > 200:
        actions = [
            "Sensitive groups should wear N95 outdoors and avoid main-road traffic corridors.",
            "Ventilate only during the cleanest waking-hour window (PM2.5 <= 60 µg/m³).",
        ]
        return {
            "stage": 1,
            "stage_roman": "I",
            "title": "GRAP Stage I · Poor",
            "severity": "moderate",
            "summary": "Poor air (201–300 NAQI). Early precautions reduce cumulative inhaled dose.",
            "actions": actions,
        }

    return {
        "stage": 0,
        "stage_roman": "0",
        "title": "Pre-GRAP · Normal Monitoring",
        "severity": "normal",
        "summary": "Below GRAP Stage I threshold (<=200 NAQI). Follow routine clean-air habits.",
        "actions": [
            "Cross-ventilate during the safest waking-hour window.",
            "Prefer Metro/bus/walking over solo petrol commutes.",
        ],
    }
