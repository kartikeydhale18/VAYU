"""
Dual-LLM Router (Gemini Primary Generator + Groq Fast Safety/Grounding Critic)
with mutual HTTP 429 / timeout fallback and zero-LLM-math deterministic tool execution.
"""

import json
import re
from typing import Any, AsyncGenerator, Dict, List, Optional, Tuple
import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.agents.tools import TOOL_DECLARATIONS, execute_tool
from backend.app.core.config import settings
from backend.app.models.user import Household
from backend.app.schemas.chat import CriticVerdict


class LLMProviderError(Exception):
    """Raised when an upstream LLM provider fails or returns HTTP 429."""

    def __init__(self, provider: str, status_code: Optional[int], detail: str):
        super().__init__(detail)
        self.provider = provider
        self.status_code = status_code


def build_compact_context(
    from_screen: str,
    live_naqi: int,
    severe_smog: bool,
    household: Household,
    vulnerabilities: List[str],
) -> Dict[str, Any]:
    """Build compact (~150-token) context payload for Generator and Critic."""
    return {
        "from_screen": from_screen,
        "city": household.city,
        "pin_code": household.pin_code,
        "live_naqi": live_naqi,
        "severe_smog_flag": severe_smog or live_naqi > 400,
        "has_purifier": household.has_air_purifier,
        "vulnerabilities": vulnerabilities,
    }


def should_verify(context: Dict[str, Any], tool_called: bool) -> bool:
    """
    Smart Routing:
    Verify high-stakes turns (Severe Smog, NAQI > 300, vulnerable members, or tool executed).
    Skip Critic on casual/low-stakes turns to save latency & Groq quota.
    """
    if tool_called:
        return True
    if context.get("severe_smog_flag") or int(context.get("live_naqi", 0)) > 300:
        return True
    if context.get("vulnerabilities"):
        return True
    return False


def _system_prompt(context: Dict[str, Any], correction_note: Optional[str] = None) -> str:
    base = (
        "You are VAYU, an Indian urban air-quality & clean-routine assistant. "
        "Respond concisely in the user's language (English or Hinglish code-switching). "
        "NEVER invent AQI, PM2.5, CO2, or INR numbers—always call tools when data or routine edits are needed. "
        f"Context: city={context['city']} (PIN {context['pin_code']}), NAQI={context['live_naqi']}, "
        f"severe_smog={context['severe_smog_flag']}, vulnerabilities={context['vulnerabilities']}, "
        f"screen={context['from_screen']}."
    )
    if correction_note:
        base += f"\nCRITICAL SAFETY/GROUNDING CORRECTION: {correction_note}"
    return base


async def _call_gemini(
    messages: List[Dict[str, Any]],
    system_instruction: str,
    include_tools: bool = True,
) -> Dict[str, Any]:
    if not settings.GEMINI_API_KEY:
        raise LLMProviderError("gemini", None, "GEMINI_API_KEY not configured")

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.GEMINI_MODEL}:generateContent"
    )
    payload: Dict[str, Any] = {
        "system_instruction": {"parts": [{"text": system_instruction}]},
        "contents": messages,
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 450},
    }
    if include_tools:
        payload["tools"] = [{"function_declarations": TOOL_DECLARATIONS}]
    async with httpx.AsyncClient(timeout=12.0) as client:
        try:
            resp = await client.post(
                url,
                headers={"x-goog-api-key": settings.GEMINI_API_KEY},
                json=payload,
            )
        except (httpx.TimeoutException, httpx.HTTPError) as exc:
            status = 504 if isinstance(exc, httpx.TimeoutException) else None
            raise LLMProviderError("gemini", status, f"Gemini transport error: {exc}") from exc

    if resp.status_code >= 400:
        raise LLMProviderError("gemini", resp.status_code, f"Gemini HTTP {resp.status_code}")
    return resp.json()


async def _run_gemini_with_tools(
    user_message: str,
    context: Dict[str, Any],
    household: Household,
    db: AsyncSession,
    turn_state: Optional[Dict[str, Any]] = None,
    correction_note: Optional[str] = None,
) -> Tuple[str, List[Dict[str, Any]], bool]:
    """Execute Gemini generator with up to 2 tool-call rounds."""
    contents: List[Dict[str, Any]] = [{"role": "user", "parts": [{"text": user_message}]}]
    state = turn_state if turn_state is not None else {"tool_outputs": [], "routine_updated": False}
    sys_prompt = _system_prompt(context, correction_note)

    for _ in range(3):
        data = await _call_gemini(contents, sys_prompt)
        candidates = data.get("candidates") or []
        parts = (candidates[0].get("content") or {}).get("parts") or [] if candidates else []

        fn_calls = [p["functionCall"] for p in parts if "functionCall" in p]
        if not fn_calls:
            text_parts = [p.get("text", "") for p in parts if "text" in p]
            return (
                "".join(text_parts).strip() or "I am ready to help with your air quality and routine.",
                state["tool_outputs"],
                state["routine_updated"],
            )

        contents.append({"role": "model", "parts": parts})
        fn_responses = []
        for fc in fn_calls:
            fn_name = fc["name"]
            fn_args = fc.get("args") or {}
            try:
                result, mutated = await execute_tool(fn_name, fn_args, household, db)
            except Exception as exc:
                result, mutated = {"error": str(exc)}, False
            state["routine_updated"] = state["routine_updated"] or mutated
            state["tool_outputs"].append({"tool": fn_name, "output": result})
            fn_responses.append({
                "functionResponse": {"name": fn_name, "response": {"result": result}}
            })
        contents.append({"role": "user", "parts": fn_responses})

    # Final synthesis pass with tools disabled so accumulated tool results are always returned
    final_data = await _call_gemini(contents, sys_prompt, include_tools=False)
    final_parts = ((final_data.get("candidates") or [{}])[0].get("content") or {}).get("parts") or []
    final_text = "".join(p.get("text", "") for p in final_parts if "text" in p).strip()
    if not final_text:
        raise LLMProviderError("gemini", None, "Tool call limit reached before generating final summary.")
    return final_text, state["tool_outputs"], state["routine_updated"]


async def _call_groq_chat(
    model: str,
    messages: List[Dict[str, Any]],
    tools: Optional[List[Dict[str, Any]]] = None,
    timeout: float = 10.0,
    response_format: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    if not settings.GROQ_API_KEY:
        raise LLMProviderError("groq", None, "GROQ_API_KEY not configured")

    payload: Dict[str, Any] = {
        "model": model,
        "messages": messages,
        "temperature": 0.2,
        "max_tokens": 450,
    }
    if tools:
        payload["tools"] = tools
        payload["tool_choice"] = "auto"
    if response_format:
        payload["response_format"] = response_format

    async with httpx.AsyncClient(timeout=timeout) as client:
        try:
            resp = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {settings.GROQ_API_KEY}"},
                json=payload,
            )
        except (httpx.TimeoutException, httpx.HTTPError) as exc:
            status = 504 if isinstance(exc, httpx.TimeoutException) else None
            raise LLMProviderError("groq", status, f"Groq transport error: {exc}") from exc

    if resp.status_code >= 400:
        raise LLMProviderError("groq", resp.status_code, f"Groq HTTP {resp.status_code}")
    return resp.json()


async def _run_groq_fallback_generator(
    user_message: str,
    context: Dict[str, Any],
    household: Household,
    db: AsyncSession,
    turn_state: Optional[Dict[str, Any]] = None,
) -> Tuple[str, List[Dict[str, Any]], bool]:
    """Fallback Generator using Groq when Gemini fails or times out."""
    openai_tools = [{"type": "function", "function": t} for t in TOOL_DECLARATIONS]
    messages: List[Dict[str, Any]] = [
        {"role": "system", "content": _system_prompt(context)},
        {"role": "user", "content": user_message},
    ]
    state = turn_state if turn_state is not None else {"tool_outputs": [], "routine_updated": False}

    for _ in range(3):
        data = await _call_groq_chat(settings.GROQ_FALLBACK_MODEL, messages, tools=openai_tools)
        msg = data["choices"][0]["message"]
        tool_calls = msg.get("tool_calls") or []
        if not tool_calls:
            return (msg.get("content") or "").strip(), state["tool_outputs"], state["routine_updated"]

        messages.append(msg)
        for tc in tool_calls:
            fn_name = tc["function"]["name"]
            try:
                raw_args = json.loads(tc["function"].get("arguments") or "{}")
                if not isinstance(raw_args, dict):
                    raise ValueError("Tool arguments must be a JSON object")
                result, mutated = await execute_tool(fn_name, raw_args, household, db)
            except Exception as exc:
                result, mutated = {"error": f"Tool error: {exc}"}, False
            state["routine_updated"] = state["routine_updated"] or mutated
            state["tool_outputs"].append({"tool": fn_name, "output": result})
            messages.append({
                "role": "tool",
                "tool_call_id": tc["id"],
                "content": json.dumps(result),
            })

    # Final synthesis pass with tools disabled so accumulated tool results are always returned
    final_data = await _call_groq_chat(settings.GROQ_FALLBACK_MODEL, messages, tools=None)
    final_msg = final_data["choices"][0]["message"]
    final_text = (final_msg.get("content") or "").strip()
    if not final_text:
        raise LLMProviderError("groq", None, "Tool call limit reached before generating final summary.")
    return final_text, state["tool_outputs"], state["routine_updated"]


async def run_critic(
    tool_outputs: List[Dict[str, Any]],
    context: Dict[str, Any],
    generator_draft: str,
) -> CriticVerdict:
    """
    Fast Safety & Grounding Critic (Groq llama-3.1-8b-instant, 3s timeout).
    Checks numerical grounding against tool_outputs and vulnerability safety.
    """
    critic_payload = {
        "tool_output_json": tool_outputs,
        "household_vulnerabilities": context.get("vulnerabilities", []),
        "live_naqi": context.get("live_naqi"),
        "generator_draft": generator_draft,
    }
    messages = [
        {
            "role": "system",
            "content": (
                "You are a strict safety & grounding critic for VAYU. "
                "Reply ONLY with valid JSON: {\"approved\": true/false, \"issue\": null or short reason}. "
                "Reject ONLY if generator_draft invents numbers contradicting tool_output_json/live_naqi, "
                "or advises unsafe outdoor exercise when live_naqi > 300 or household has asthma/senior/infant."
            ),
        },
        {"role": "user", "content": json.dumps(critic_payload)},
    ]

    data = await _call_groq_chat(
        model=settings.GROQ_CRITIC_MODEL,
        messages=messages,
        timeout=3.0,
        response_format={"type": "json_object"},
    )
    raw_content = data["choices"][0]["message"]["content"]
    match = re.search(r"\{.*\}", raw_content, re.DOTALL)
    parsed = json.loads(match.group(0) if match else raw_content)
    return CriticVerdict(**parsed)


def _sse_event(event: str, data: Dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


async def stream_dual_llm_response(
    user_message: str,
    context: Dict[str, Any],
    household: Household,
    db: AsyncSession,
) -> AsyncGenerator[str, None]:
    """Orchestrate Gemini Generator + Groq Critic + mutual fallback over SSE."""
    yield _sse_event("status", {"message": "Checking context & air quality..."})

    turn_state: Dict[str, Any] = {"tool_outputs": [], "routine_updated": False}
    used_fallback = False

    try:
        draft, outs, mutated = await _run_gemini_with_tools(
            user_message=user_message,
            context=context,
            household=household,
            db=db,
            turn_state=turn_state,
        )
        if mutated:
            turn_state["routine_updated"] = True
        if outs and not turn_state["tool_outputs"]:
            turn_state["tool_outputs"].extend(outs)
    except LLMProviderError:
        used_fallback = True
        yield _sse_event("status", {"message": "Switching to backup AI model..."})
        try:
            draft, outs, mutated = await _run_groq_fallback_generator(
                user_message=user_message,
                context=context,
                household=household,
                db=db,
                turn_state=turn_state,
            )
            if mutated:
                turn_state["routine_updated"] = True
            if outs and not turn_state["tool_outputs"]:
                turn_state["tool_outputs"].extend(outs)
        except LLMProviderError:
            if turn_state["routine_updated"]:
                yield _sse_event("routine_updated", {"routine_updated": True})
            yield _sse_event(
                "error",
                {
                    "message": (
                        "AI assistants are temporarily rate-limited or unconfigured. "
                        "Live CPCB NAQI, Indoor Risk, and manual Routine checklists remain 100% operational."
                    )
                },
            )
            yield _sse_event("done", {"routine_updated": turn_state["routine_updated"]})
            return

    # Smart Routing: run Groq Critic only on high-stakes turns when Gemini was primary
    if not used_fallback and should_verify(context, tool_called=bool(turn_state["tool_outputs"])):
        yield _sse_event("status", {"message": "Verifying safety & numbers..."})
        verdict: Optional[CriticVerdict] = None
        try:
            verdict = await run_critic(
                tool_outputs=turn_state["tool_outputs"],
                context=context,
                generator_draft=draft,
            )
        except (LLMProviderError, Exception):
            # Critic unavailable -> degrade gracefully to solo Gemini draft
            verdict = None

        if verdict is not None and not verdict.approved:
            yield _sse_event("status", {"message": "Refining safety guidance..."})
            try:
                draft, retry_outs, retry_mutated = await _run_gemini_with_tools(
                    user_message=user_message,
                    context=context,
                    household=household,
                    db=db,
                    turn_state=turn_state,
                    correction_note=(
                        verdict.issue
                        or "Ensure advice strictly follows CPCB NAQI safety thresholds and matches tool outputs."
                    ),
                )
                if retry_mutated:
                    turn_state["routine_updated"] = True
                if retry_outs and not turn_state["tool_outputs"]:
                    turn_state["tool_outputs"].extend(retry_outs)
                revised_verdict = await run_critic(
                    tool_outputs=turn_state["tool_outputs"],
                    context=context,
                    generator_draft=draft,
                )
                if not revised_verdict.approved:
                    raise LLMProviderError("critic", None, revised_verdict.issue or "Revised draft rejected")
            except (LLMProviderError, Exception):
                # Never stream a draft when Critic rejected and safety verification could not pass
                if turn_state["routine_updated"]:
                    yield _sse_event("routine_updated", {"routine_updated": True})
                yield _sse_event(
                    "error",
                    {
                        "message": (
                            "Unable to complete safety verification for this response. "
                            "Please follow live CPCB NAQI alerts and keep sensitive family members indoors during high smog."
                        )
                    },
                )
                yield _sse_event("done", {"routine_updated": turn_state["routine_updated"]})
                return

    if turn_state["routine_updated"]:
        yield _sse_event("routine_updated", {"routine_updated": True})

    # Stream draft tokens smoothly over SSE
    words = draft.split(" ")
    for idx, word in enumerate(words):
        chunk = word if idx == 0 else f" {word}"
        yield _sse_event("token", {"text": chunk})

    yield _sse_event("done", {"routine_updated": turn_state["routine_updated"]})
