import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
import httpx
import pytest

from backend.app.agents.llm_router import (
    LLMProviderError,
    _call_gemini,
    _call_groq_chat,
    run_critic,
    should_verify,
    stream_dual_llm_response,
)
from backend.app.routers.chat import _enforce_rate_limit, _user_request_timestamps
from backend.app.schemas.chat import CriticVerdict


def _dummy_household():
    return SimpleNamespace(
        id="hh-1",
        city="Pune",
        pin_code="411001",
        latitude=18.52,
        longitude=73.86,
        has_air_purifier=False,
    )


def test_smart_routing_should_verify():
    # Casual turn: low NAQI, no vulnerabilities, no tool called -> skip Critic
    assert should_verify({"live_naqi": 85, "severe_smog_flag": False, "vulnerabilities": []}, False) is False
    # Tool executed -> always verify
    assert should_verify({"live_naqi": 85, "severe_smog_flag": False, "vulnerabilities": []}, True) is True
    # Severe smog -> verify
    assert should_verify({"live_naqi": 420, "severe_smog_flag": True, "vulnerabilities": []}, False) is True
    # Vulnerable member -> verify
    assert should_verify({"live_naqi": 90, "severe_smog_flag": False, "vulnerabilities": ["asthma"]}, False) is True


def _collect_token_text(events):
    text = []
    for ev in events:
        if ev.startswith("event: token\n"):
            data_line = ev.splitlines()[1][5:].strip()
            text.append(json.loads(data_line)["text"])
    return "".join(text)


@pytest.mark.asyncio
async def test_critic_rejection_triggers_single_regeneration():
    hh = _dummy_household()
    ctx = {"city": "Pune", "pin_code": "411001", "live_naqi": 350, "severe_smog_flag": False, "vulnerabilities": ["asthma"], "from_screen": "routines"}

    gemini_mock = AsyncMock(
        side_effect=[
            ("Go jog outside at 6 AM.", [{"tool": "get_aqi_forecast", "output": {"cpcb_naqi": 350}}], False),
            ("AQI is 350 (Very Poor). Do indoor yoga instead.", [], True),
        ]
    )
    critic_mock = AsyncMock(
        side_effect=[
            CriticVerdict(approved=False, issue="Unsafe outdoor jog for asthma at NAQI 350"),
            CriticVerdict(approved=True, issue=None),
        ]
    )

    with patch("backend.app.agents.llm_router._run_gemini_with_tools", gemini_mock), \
         patch("backend.app.agents.llm_router.run_critic", critic_mock):
        events = [e async for e in stream_dual_llm_response("Walk kab karu?", ctx, hh, db=None)]

    assert gemini_mock.await_count == 2
    assert critic_mock.await_count == 2
    assert "indoor yoga" in _collect_token_text(events)
    assert "event: routine_updated" in "".join(events)


@pytest.mark.asyncio
async def test_gemini_429_fails_over_to_groq_70b():
    hh = _dummy_household()
    ctx = {"city": "Delhi", "pin_code": "110001", "live_naqi": 410, "severe_smog_flag": True, "vulnerabilities": [], "from_screen": "overview"}

    gemini_mock = AsyncMock(side_effect=LLMProviderError("gemini", 429, "Quota exceeded"))
    groq_mock = AsyncMock(return_value=("Groq backup: Keep windows closed.", [], False))

    with patch("backend.app.agents.llm_router._run_gemini_with_tools", gemini_mock), \
         patch("backend.app.agents.llm_router._run_groq_fallback_generator", groq_mock):
        events = [e async for e in stream_dual_llm_response("Status?", ctx, hh, db=None)]

    assert groq_mock.await_count == 1
    assert "Groq backup" in _collect_token_text(events)


@pytest.mark.asyncio
async def test_dual_429_degrades_gracefully():
    hh = _dummy_household()
    ctx = {"city": "Delhi", "pin_code": "110001", "live_naqi": 410, "severe_smog_flag": True, "vulnerabilities": [], "from_screen": "overview"}

    with patch("backend.app.agents.llm_router._run_gemini_with_tools", AsyncMock(side_effect=LLMProviderError("gemini", 429, "429"))), \
         patch("backend.app.agents.llm_router._run_groq_fallback_generator", AsyncMock(side_effect=LLMProviderError("groq", 429, "429"))):
        events = [e async for e in stream_dual_llm_response("Hello", ctx, hh, db=None)]

    joined = "".join(events)
    assert "event: error" in joined
    assert "event: done" in joined


@pytest.mark.asyncio
async def test_chat_endpoint_auth_and_validation(client):
    unauth = await client.post("/api/v1/chat/stream", json={"message": "hello"})
    assert unauth.status_code == 401


def test_chat_rate_limit_15_per_minute():
    _user_request_timestamps.clear()
    for _ in range(15):
        _enforce_rate_limit("user-rate-test")
    with pytest.raises(Exception) as exc_info:
        _enforce_rate_limit("user-rate-test")
    assert exc_info.value.status_code == 429
    _user_request_timestamps.clear()


@pytest.mark.asyncio
async def test_gemini_and_groq_client_payloads_and_critic_parse():
    gemini_resp = {
        "candidates": [{"content": {"parts": [{"text": "Namaste from Gemini"}]}}]
    }
    groq_resp = {
        "choices": [{"message": {"content": '{"approved": true, "issue": null}'}}]
    }

    with patch("backend.app.agents.llm_router.settings.GEMINI_API_KEY", "test-gem-key"), \
         patch("backend.app.agents.llm_router.settings.GROQ_API_KEY", "test-groq-key"), \
         patch("httpx.AsyncClient.post", new_callable=AsyncMock) as mock_post:
        mock_post.return_value = httpx.Response(
            200,
            json=gemini_resp,
            request=httpx.Request("POST", "https://generativelanguage.googleapis.com"),
        )
        gem_out = await _call_gemini([{"role": "user", "parts": [{"text": "hi"}]}], "sys")
        assert gem_out["candidates"][0]["content"]["parts"][0]["text"] == "Namaste from Gemini"

        mock_post.return_value = httpx.Response(
            200,
            json=groq_resp,
            request=httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions"),
        )
        verdict = await run_critic([], {"vulnerabilities": [], "live_naqi": 100}, "All good")
        assert verdict.approved is True
        assert verdict.issue is None

        groq_out = await _call_groq_chat("qwen/qwen3.8-27b", [{"role": "user", "content": "hi"}])
        assert "choices" in groq_out


@pytest.mark.asyncio
async def test_critic_rejection_with_failed_correction_never_streams_rejected_draft():
    hh = _dummy_household()
    ctx = {"city": "Delhi", "pin_code": "110001", "live_naqi": 450, "severe_smog_flag": True, "vulnerabilities": ["asthma"], "from_screen": "routines"}

    gemini_mock = AsyncMock(
        side_effect=[
            ("Go jog outside at 6 AM.", [{"tool": "get_aqi_forecast", "output": {"cpcb_naqi": 450}}], False),
            LLMProviderError("gemini", 504, "Timeout on correction"),
        ]
    )
    critic_mock = AsyncMock(return_value=CriticVerdict(approved=False, issue="Unsafe outdoor jog at NAQI 450"))

    with patch("backend.app.agents.llm_router._run_gemini_with_tools", gemini_mock), \
         patch("backend.app.agents.llm_router.run_critic", critic_mock):
        events = [e async for e in stream_dual_llm_response("Walk?", ctx, hh, db=None)]

    assert "jog outside" not in _collect_token_text(events)
    assert "event: error" in "".join(events)


@pytest.mark.asyncio
async def test_gemini_403_normalizes_to_llm_provider_error():
    with patch("backend.app.agents.llm_router.settings.GEMINI_API_KEY", "test-gem-key"), \
         patch("httpx.AsyncClient.post", new_callable=AsyncMock) as mock_post:
        mock_post.return_value = httpx.Response(
            403,
            json={"error": "forbidden"},
            request=httpx.Request("POST", "https://generativelanguage.googleapis.com"),
        )
        with pytest.raises(LLMProviderError) as exc_info:
            await _call_gemini([{"role": "user", "parts": [{"text": "hi"}]}], "sys")
        assert exc_info.value.status_code == 403


@pytest.mark.asyncio
async def test_revised_draft_still_rejected_blocks_stream():
    hh = _dummy_household()
    ctx = {"city": "Delhi", "pin_code": "110001", "live_naqi": 450, "severe_smog_flag": True, "vulnerabilities": ["asthma"], "from_screen": "routines"}

    gemini_mock = AsyncMock(
        side_effect=[
            ("Go jog outside.", [], False),
            ("Still go jog outside.", [], False),
        ]
    )
    critic_mock = AsyncMock(return_value=CriticVerdict(approved=False, issue="Unsafe outdoor jog"))

    with patch("backend.app.agents.llm_router._run_gemini_with_tools", gemini_mock), \
         patch("backend.app.agents.llm_router.run_critic", critic_mock):
        events = [e async for e in stream_dual_llm_response("Walk?", ctx, hh, db=None)]

    assert "jog outside" not in _collect_token_text(events)
    assert "event: error" in "".join(events)


@pytest.mark.asyncio
async def test_gemini_transport_error_normalizes_to_llm_provider_error():
    with patch("backend.app.agents.llm_router.settings.GEMINI_API_KEY", "test-gem-key"), \
         patch("httpx.AsyncClient.post", side_effect=httpx.ReadError("Connection reset")):
        with pytest.raises(LLMProviderError):
            await _call_gemini([{"role": "user", "parts": [{"text": "hi"}]}], "sys")


@pytest.mark.asyncio
async def test_max_tool_rounds_triggers_tool_disabled_final_synthesis():
    from backend.app.agents.llm_router import _run_gemini_with_tools, _run_groq_fallback_generator

    hh = _dummy_household()
    ctx = {"city": "Pune", "pin_code": "411001", "live_naqi": 120, "severe_smog_flag": False, "vulnerabilities": [], "from_screen": "overview"}

    gem_tool_resp = {
        "candidates": [{"content": {"parts": [{"functionCall": {"name": "get_aqi_forecast", "args": {}}}]}}]
    }
    gem_final_resp = {
        "candidates": [{"content": {"parts": [{"text": "Synthesized Gemini forecast summary."}]}}]
    }
    gem_calls = []

    async def fake_gem(contents, sys_prompt, timeout=12.0, include_tools=True):
        gem_calls.append(include_tools)
        return gem_tool_resp if include_tools else gem_final_resp

    with patch("backend.app.agents.llm_router._call_gemini", side_effect=fake_gem), \
         patch("backend.app.agents.llm_router.execute_tool", AsyncMock(return_value=({"cpcb_naqi": 120}, False))):
        text, outputs, _ = await _run_gemini_with_tools("Forecast?", ctx, hh, db=None)

    assert gem_calls == [True, True, True, False]
    assert text == "Synthesized Gemini forecast summary."
    assert len(outputs) == 3

    groq_tool_resp = {
        "choices": [{"message": {"role": "assistant", "tool_calls": [{"id": "tc1", "function": {"name": "get_aqi_forecast", "arguments": "{}"}}]}}]
    }
    groq_final_resp = {
        "choices": [{"message": {"role": "assistant", "content": "Synthesized Groq forecast summary."}}]
    }
    groq_tools_seen = []

    async def fake_groq(model, messages, tools=None, timeout=10.0, response_format=None):
        groq_tools_seen.append(tools is not None)
        return groq_tool_resp if tools is not None else groq_final_resp

    with patch("backend.app.agents.llm_router._call_groq_chat", side_effect=fake_groq), \
         patch("backend.app.agents.llm_router.execute_tool", AsyncMock(return_value=({"cpcb_naqi": 120}, False))):
        g_text, g_outputs, _ = await _run_groq_fallback_generator("Forecast?", ctx, hh, db=None)

    assert groq_tools_seen == [True, True, True, False]
    assert g_text == "Synthesized Groq forecast summary."
    assert len(g_outputs) == 3


@pytest.mark.asyncio
async def test_groq_malformed_tool_arguments_recovers_gracefully():
    from backend.app.agents.llm_router import _run_groq_fallback_generator

    hh = _dummy_household()
    ctx = {"city": "Pune", "pin_code": "411001", "live_naqi": 120, "severe_smog_flag": False, "vulnerabilities": [], "from_screen": "overview"}

    bad_args_resp = {
        "choices": [{"message": {"role": "assistant", "tool_calls": [{"id": "tc1", "function": {"name": "get_aqi_forecast", "arguments": "{bad-json"}}]}}]
    }
    recovered_resp = {
        "choices": [{"message": {"role": "assistant", "content": "Recovered after tool error."}}]
    }

    with patch("backend.app.agents.llm_router._call_groq_chat", side_effect=[bad_args_resp, recovered_resp]):
        text, outputs, _ = await _run_groq_fallback_generator("Forecast?", ctx, hh, db=None)

    assert text == "Recovered after tool error."
    assert len(outputs) == 1
    assert "error" in outputs[0]["output"]


@pytest.mark.asyncio
async def test_critic_rejection_with_none_issue_still_triggers_correction():
    hh = _dummy_household()
    ctx = {"city": "Delhi", "pin_code": "110001", "live_naqi": 350, "severe_smog_flag": False, "vulnerabilities": ["asthma"], "from_screen": "routines"}

    gemini_mock = AsyncMock(
        side_effect=[
            ("Go jog outside.", [], False),
            ("Stay indoors and use an N95 if stepping out.", [], False),
        ]
    )
    critic_mock = AsyncMock(
        side_effect=[
            CriticVerdict(approved=False, issue=None),
            CriticVerdict(approved=True, issue=None),
        ]
    )

    with patch("backend.app.agents.llm_router._run_gemini_with_tools", gemini_mock), \
         patch("backend.app.agents.llm_router.run_critic", critic_mock):
        events = [e async for e in stream_dual_llm_response("Walk?", ctx, hh, db=None)]

    assert gemini_mock.await_count == 2
    assert critic_mock.await_count == 2
    assert "Go jog outside" not in _collect_token_text(events)
    assert "Stay indoors" in _collect_token_text(events)
