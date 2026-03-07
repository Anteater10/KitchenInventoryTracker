from __future__ import annotations

import json
import logging
import os
import re
from typing import Any

logger = logging.getLogger(__name__)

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
- "name": clear product name (e.g. "Organic Milk", "Bananas")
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


def parse_receipt_image(image_bytes: bytes, mime_type: str = "image/jpeg") -> dict[str, Any]:
    api_key = os.getenv("GOOGLE_GEMINI_API_KEY")
    if not api_key:
        logger.warning("GOOGLE_GEMINI_API_KEY not set; skipping receipt vision")
        return {"items": [], "purchase_date": None}

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        image_part = types.Part.from_bytes(data=image_bytes, mime_type=mime_type)
        response = client.models.generate_content(
            model="gemini-3.0-flash-preview",
            contents=[image_part, RECEIPT_PROMPT],
            config=types.GenerateContentConfig(
                temperature=0.1,
                response_mime_type="application/json",
            ),
        )

        text = response.text if response else None
        if not text or not text.strip():
            logger.warning("Gemini returned empty response")
            return {"items": [], "purchase_date": None}

        data = _parse_json_from_response(text)
        if not data or not isinstance(data, dict):
            logger.warning("Could not parse Gemini response as JSON: %s", text[:200])
            return {"items": [], "purchase_date": None}

        items = data.get("items")
        if not isinstance(items, list):
            items = []
        purchase_date = data.get("purchase_date")
        if purchase_date is not None and not isinstance(purchase_date, str):
            purchase_date = None

        return {"items": items, "purchase_date": purchase_date}
    except Exception as e:
        logger.exception("Receipt vision failed: %s", e)
        return {"items": [], "purchase_date": None}
