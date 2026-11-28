import pytest

from backend.app.services.community_service import sanitize_landmark_note


def test_sanitize_landmark_note_strips_html_and_caps_100():
    dirty = '<script>alert("xss")</script>  Near <b>FC Road</b>   signal  ' + ("x" * 120)
    cleaned = sanitize_landmark_note(dirty)
    assert cleaned is not None
    assert "<script>" not in cleaned
    assert "<b>" not in cleaned
    assert cleaned.startswith('alert("xss") Near FC Road signal')
    assert len(cleaned) == 100

    assert sanitize_landmark_note("   <div></div>  ") is None
    assert sanitize_landmark_note(None) is None
    # HTML entities / escaped tags are stripped cleanly
    assert sanitize_landmark_note("  &lt;b&gt;Metro&lt;/b&gt; Gate 2 ") == "Metro Gate 2"


@pytest.mark.asyncio
async def test_community_endpoints_auth_and_validation(client):
    # Submitting a report requires auth
    unauth = await client.post(
        "/api/v1/community/reports",
        json={"hazard_type": "garbage_burning", "landmark_note": "Near bus stop"},
    )
    assert unauth.status_code == 401

    # Invalid PIN code rejected with 422
    bad_pin = await client.get("/api/v1/community/reports?pin_code=abc")
    assert bad_pin.status_code == 422

    # Valid PIN returns graceful list/summary even when DB stub is used
    reports_res = await client.get("/api/v1/community/reports?pin_code=411001")
    assert reports_res.status_code == 200
    assert isinstance(reports_res.json(), list)

    impact_res = await client.get("/api/v1/community/impact?pin_code=411001")
    assert impact_res.status_code == 200
    assert impact_res.json()["pin_code"] == "411001"


@pytest.mark.asyncio
async def test_community_schema_validation_rejects_bad_hazard_type():
    from pydantic import ValidationError
    from backend.app.schemas.community import CommunityReportCreate

    with pytest.raises(ValidationError):
        CommunityReportCreate(hazard_type="unknown_hazard", landmark_note="Main road")

    with pytest.raises(ValidationError):
        CommunityReportCreate(hazard_type="construction_dust", landmark_note="x" * 201)

    valid = CommunityReportCreate(hazard_type="construction_dust", landmark_note="Near Metro Pillar 12")
    assert valid.hazard_type == "construction_dust"
