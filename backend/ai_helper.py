"""
Shared Claude (Anthropic) helper for GoBnB AI features:
document verification, listing import clean-up and the support assistant.

The API key is entered by the Super Admin in Admin > System Settings > AI
(stored encrypted, like the Razorpay secret) or given as ANTHROPIC_API_KEY.
Without a key every AI feature falls back to a safe non-AI path, so nothing breaks.
"""
import json
import os
from typing import Optional

import anthropic

from server import db, logger

MODEL = "claude-opus-5-5"
SETTINGS_ID = "ai"


async def get_ai_key() -> str:
    from features import _decrypt
    row = await db.settings.find_one({"_id": SETTINGS_ID}) or {}
    if row.get("enabled") is False:
        return ""
    if row.get("api_key"):
        return _decrypt(row["api_key"])
    return os.environ.get("ANTHROPIC_API_KEY", "").strip()


async def ai_enabled() -> bool:
    return bool(await get_ai_key())


def _client(key: str) -> anthropic.AsyncAnthropic:
    return anthropic.AsyncAnthropic(api_key=key, timeout=90, max_retries=2)


def _text(resp) -> str:
    return "".join(b.text for b in resp.content if getattr(b, "type", "") == "text")


async def ask_json(system: str, content: list, schema: dict, max_tokens: int = 4000, effort: str = "low") -> Optional[dict]:
    """One Claude call that must answer with JSON matching `schema`. Returns None on any failure."""
    key = await get_ai_key()
    if not key:
        return None
    try:
        resp = await _client(key).beta.messages.create(
            model=MODEL,
            max_tokens=max_tokens,
            system=system,
            messages=[{"role": "user", "content": content}],
            output_config={"effort": effort, "format": {"type": "json_schema", "schema": schema}},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        if resp.stop_reason == "refusal":
            logger.warning("AI declined the request")
            return None
        return json.loads(_text(resp))
    except anthropic.AuthenticationError:
        logger.error("AI key rejected (Admin > System Settings > AI)")
    except anthropic.RateLimitError:
        logger.warning("AI rate limited")
    except anthropic.APIStatusError as e:
        logger.error(f"AI API error {e.status_code}: {e.message}")
    except anthropic.APIConnectionError:
        logger.error("AI service not reachable")
    except (ValueError, KeyError) as e:
        logger.error(f"AI answer was not valid JSON: {e}")
    return None


async def ask_text(system: str, messages: list, max_tokens: int = 1500) -> Optional[str]:
    """Plain chat answer (support assistant). Returns None when AI is off or fails."""
    key = await get_ai_key()
    if not key:
        return None
    try:
        resp = await _client(key).beta.messages.create(
            model=MODEL,
            max_tokens=max_tokens,
            system=system,
            messages=messages,
            output_config={"effort": "low"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        if resp.stop_reason == "refusal":
            return None
        return _text(resp).strip() or None
    except anthropic.APIStatusError as e:
        logger.error(f"AI API error {e.status_code}: {e.message}")
    except anthropic.APIConnectionError:
        logger.error("AI service not reachable")
    return None


async def test_key(key: str) -> dict:
    try:
        resp = await _client(key).messages.create(
            model=MODEL, max_tokens=50, output_config={"effort": "low"},
            messages=[{"role": "user", "content": "Reply with the word OK."}])
        return {"ok": True, "message": f"Connected to Claude ({_text(resp).strip()[:20] or 'OK'})"}
    except anthropic.AuthenticationError:
        return {"ok": False, "message": "This API key was rejected. Copy it again from console.anthropic.com."}
    except anthropic.PermissionDeniedError:
        return {"ok": False, "message": "This key has no access to the model. Check billing in the Anthropic console."}
    except anthropic.APIStatusError as e:
        return {"ok": False, "message": f"Anthropic answered {e.status_code}: {e.message}"}
    except anthropic.APIConnectionError:
        return {"ok": False, "message": "Could not reach api.anthropic.com from the server."}
