from __future__ import annotations

import base64
import json
import logging
import os
import re
from typing import Any

import requests

logger = logging.getLogger(__name__)

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini")

RECEIPT_PROMPT = """Look at this receipt image and extract every line item (product/grocery item) that was purchased.

Return a single JSON object with this exact shape, no other text or markdown:
{
  "items": [
    { "name": "product name", "quantity": 1, "unit": "ea" },
    ...
  ],
  "purchase_date": "YYYY-MM-DD"
}

Rules:
- "name": Use a clear, human-readable product name suitable for a grocery or pantry list. If the receipt shows abbreviations, codes, or unclear text (e.g. "CHK BRST", "ORG MLK 2%", "BANANAS YELLOW"), expand or infer the most likely product name (e.g. "Chicken Breast", "Organic Milk 2%", "Bananas"). Prefer a name a person would recognize when managing their kitchen inventory.
- "quantity": number (default 1 if not clear)
- "unit": "ea", "lb", "oz", "gal", "pt", "ct", etc. Use "ea" when unknown.
- "purchase_date": from the receipt if visible, else null. Use YYYY-MM-DD or null.
- Skip non-product lines (subtotal, tax, total, store header). Only include purchasable items.
Return only the JSON object."""


def _parse_json_from_response(text: str) -> dict[str, Any] | None:
    if not text or not text.strip():
        return None
    text = text.strip()
    # remove optional markdown code block
    for marker in ("```json", "```"):
        if text.startswith(marker):
            text = text[len(marker) :].strip()
        if text.endswith("```"):
            text = text[:-3].strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        # try to find first { ... } substring
        match = re.search(r"\{[\s\S]*\}", text)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                pass
    return None


def _call_openrouter(image_bytes: bytes, mime_type: str) -> dict[str, Any]:
    api_key = os.getenv("OPENROUTER_API_KEY")
    if not api_key:
        return {"items": [], "purchase_date": None, "error": "OPENROUTER_API_KEY not set"}
    b64 = base64.b64encode(image_bytes).decode("ascii")
    data_url = f"data:{mime_type};base64,{b64}"
    payload = {
        "model": OPENROUTER_MODEL,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": RECEIPT_PROMPT},
                    {"type": "image_url", "image_url": {"url": data_url}},
                ],
            }
        ],
        "temperature": 0.1,
    }
    try:
        r = requests.post(
            OPENROUTER_URL,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://github.com/team12-kit",
            },
            json=payload,
            timeout=60,
        )
        r.raise_for_status()
        data = r.json()
        content = (data.get("choices") or [{}])[0].get("message", {}).get("content")
        if not content or not content.strip():
            return {"items": [], "purchase_date": None}
        parsed = _parse_json_from_response(content)
        if not parsed or not isinstance(parsed, dict):
            return {"items": [], "purchase_date": None}
        items = parsed.get("items")
        if not isinstance(items, list):
            items = []
        purchase_date = parsed.get("purchase_date")
        if purchase_date is not None and not isinstance(purchase_date, str):
            purchase_date = None
        return {"items": items, "purchase_date": purchase_date}
    except requests.exceptions.HTTPError as e:
        if e.response is not None and e.response.status_code == 429:
            logger.warning("OpenRouter rate limit (429)")
            return {"items": [], "purchase_date": None, "error": "Rate limit exceeded. Try again in a minute."}
        logger.warning("OpenRouter API error: %s", e)
        return {"items": [], "purchase_date": None, "error": str(e)}
    except Exception as e:
        logger.warning("OpenRouter request failed: %s", e)
        return {"items": [], "purchase_date": None, "error": "Scan failed. Try again."}


def parse_receipt_image(image_bytes: bytes, mime_type: str = "image/jpeg") -> dict[str, Any]:
    if not os.getenv("OPENROUTER_API_KEY"):
        logger.warning("OPENROUTER_API_KEY not set; skipping receipt vision")
        return {"items": [], "purchase_date": None, "error": "API key not configured"}
    return _call_openrouter(image_bytes, mime_type)
