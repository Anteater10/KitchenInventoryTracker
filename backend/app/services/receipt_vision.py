from __future__ import annotations

import base64
import io
import json
import logging
import os
import re
from typing import Any

import requests
from PIL import Image, ImageOps
from pillow_heif import register_heif_opener

logger = logging.getLogger(__name__)

register_heif_opener()


def heif_to_jpeg(image_bytes: bytes) -> bytes:
    """Convert HEIF/HEIC bytes to JPEG. Applies EXIF orientation. Raises on failure."""
    img = Image.open(io.BytesIO(image_bytes))
    img = ImageOps.exif_transpose(img)  # apply EXIF orientation (e.g. iPhone HEIC)
    if img.mode not in ("RGB", "L"):
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=95)
    return buf.getvalue()


OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "openai/gpt-4o-mini")

RECEIPT_PROMPT = """The image above is a photo of a receipt. You MUST look at that image and list ONLY the product line items that actually appear on it and that are food, beverages, or grocery items suitable for kitchen/pantry (e.g. ingredients, snacks, drinks, dairy, produce, frozen food). If the receipt has 1 such item, return 1 item; if it has 6, return 6. Do not return a generic or repeated list—your answer must match what is visible in the image.

Return a single JSON object, no other text or markdown:
{
  "items": [
    { "name": "<product name from receipt>", "quantity": 1, "unit": "ea" },
    ...
  ],
  "purchase_date": "YYYY-MM-DD or null"
}

Rules:
- "name": give a clear, specific product name. Use what is on the receipt but make it descriptive: expand abbreviations (e.g. ORG → Organic) and add the product type when the receipt shows only a brand or short name (e.g. "Oikos Zero" → "Oikos Zero Yogurt", "Chobani" → "Chobani Greek Yogurt", "Simply Orange" → "Simply Orange Juice"). The name should be something a person would recognize in a pantry list.
- "quantity": number (1 if not specified)
- "unit": "ea", "lb", "oz", "gal", etc. Use "ea" if unknown.
- "purchase_date": the date printed on the receipt in YYYY-MM-DD, or null. Copy the date exactly (e.g. 1/10/2026 → "2026-01-10"). Do not adjust for timezone.
- Skip subtotal, tax, total, and header lines. Only list purchased items.
- Include only food, beverages, and grocery items that might be stored in a kitchen or have an expiration date. Omit non-food items (e.g. cleaning supplies, detergent, batteries, greeting cards, magazines, pharmacy/OTC drugs, household goods).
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
                    {"type": "image_url", "image_url": {"url": data_url}},
                    {"type": "text", "text": RECEIPT_PROMPT},
                ],
            }
        ],
        "temperature": 0.1,
        # ask OpenRouter-compatible models (like 4o mini, Gemini Flash) for JSON only.
        "response_format": {"type": "json_object"},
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
        message = (data.get("choices") or [{}])[0].get("message", {})
        content = message.get("content")

        # OpenRouter may return content as a string or as an array of parts.
        if isinstance(content, list):
            text_parts: list[str] = []
            for part in content:
                if isinstance(part, dict):
                    text_val = part.get("text")
                    if isinstance(text_val, str):
                        text_parts.append(text_val)
            content_text = "".join(text_parts).strip()
        elif isinstance(content, str):
            content_text = content.strip()
        else:
            content_text = ""

        if not content_text:
            logger.warning(
                "OpenRouter returned empty content; raw message keys: %s",
                list(message.keys()) if isinstance(message, dict) else message,
            )
            return {"items": [], "purchase_date": None}

        parsed = _parse_json_from_response(content_text)
        if not parsed or not isinstance(parsed, dict):
            logger.warning(
                "OpenRouter response not valid JSON or wrong shape; content preview: %s",
                content_text[:300],
            )
            return {"items": [], "purchase_date": None}
        items = parsed.get("items")
        if not isinstance(items, list):
            items = []
        purchase_date = parsed.get("purchase_date")
        if purchase_date is not None and not isinstance(purchase_date, str):
            purchase_date = None
        if not items:
            logger.info(
                "OpenRouter returned valid JSON but items list is empty; content length %d; body: %s",
                len(content_text),
                content_text[:200],
            )
        return {"items": items, "purchase_date": purchase_date}
    except requests.exceptions.HTTPError as e:
        if e.response is not None and e.response.status_code == 429:
            logger.warning("OpenRouter rate limit (429)")
            return {
                "items": [],
                "purchase_date": None,
                "error": "Rate limit exceeded. Try again in a minute.",
            }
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
