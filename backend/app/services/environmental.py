from __future__ import annotations

import csv
import json
import logging
import os
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

import requests
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parents[2]
INGREDIENT_IMPACTS_CSV_PATH = BASE_DIR / "data" / "ingredient_impacts.csv"

_REQUIRED_COLUMNS = {
    "raw_name",
    "canonical_name",
    "carbon_per_kg_or_l",
    "water_l_per_kg_or_l",
}

# Small deterministic synonym layer. Keep this small but include high-value regional terms.
_SYNONYM_ALIASES: dict[str, str] = {
    "prawn": "shrimp",
    "prawns": "shrimp",
    "cilantro": "coriander",
    "scallion": "onion",
    "scallions": "onion",
    "green onion": "onion",
    "green onions": "onion",
    "spring onion": "onion",
    "spring onions": "onion",
    "big onion": "onion",
    "aubergine": "eggplant",
    "courgette": "zucchini",
    "garbanzo bean": "chickpea",
    "garbanzo beans": "chickpea",
    "caster sugar": "cane sugar",
    "confectioners sugar": "cane sugar",
    "icing sugar": "cane sugar",
    "powdered sugar": "cane sugar",
    "chive": "onion",
    "chives": "onion",
    "lemon juice": "lemon",
    "bell pepper": "pepper",
    "baby spinach": "spinach",
    "spinach leaves": "spinach",
    "brown sugar": "cane sugar",
    "sugar": "cane sugar",
    "cheddar cheese": "cheese",
    "parmesan cheese": "cheese",
    "cottage cheese": "cheese",
    "mozzarella cheese": "mozzarella",
    "whipping cream": "cream",
    "heavy cream": "cream",
    "bread crumbs": "bread",
    "basmati rice": "rice",
    "day old rice": "rice",
    "slow cook brown rice": "rice",
}

# Lightweight deterministic cleanup rules.
_STRIP_PHRASES = (
    "extra virgin",
    "with bone",
    "bone free",
    "in can",
    "in cans",
)
_PREPARATION_WORDS = {"chopped", "minced", "sliced", "diced", "ground", "fresh", "freshly"}
_STATE_WORDS = {"canned", "frozen", "dried"}
_MEAT_MODIFIER_WORDS = {"boneless", "skinless"}
_MEAT_CUT_WORDS = {"breast", "breasts", "thigh", "thighs"}
_MEAT_BASE_WORDS = {"chicken", "beef", "pork", "turkey", "lamb"}
_TEXTURE_WORDS = {"coarse", "fine"}
_CONNECTOR_WORDS = {"and", "or", "plus"}
_DROP_IF_PRESENT_WORDS = (
    _PREPARATION_WORDS | _STATE_WORDS | _MEAT_MODIFIER_WORDS | _TEXTURE_WORDS | _CONNECTOR_WORDS
)
_POWDER_BASE_WORDS = {"garlic", "onion"}
_IRREGULAR_SINGULARS: dict[str, str] = {
    "eggs": "egg",
    "tomatoes": "tomato",
    "potatoes": "potato",
    "carrots": "carrot",
    "beans": "bean",
    "cloves": "clove",
    "thighs": "thigh",
    "breasts": "breast",
    "prawns": "shrimp",
    "shrimps": "shrimp",
}

# OpenRouter / LLM defaults live in code; only OPENROUTER_API_KEY is required in .env
ENVIRONMENTAL_LLM_URL = os.getenv(
    "ENVIRONMENTAL_LLM_URL", "https://openrouter.ai/api/v1/chat/completions"
)
ENVIRONMENTAL_LLM_MODEL = os.getenv("ENVIRONMENTAL_LLM_MODEL", "google/gemma-3-27b-it:free")

_LLM_MATCH_CACHE: dict[str, Optional[str]] = {}

_MASS_UNIT_TO_KG: dict[str, float] = {
    "mg": 0.000001,
    "milligram": 0.000001,
    "milligrams": 0.000001,
    "g": 0.001,
    "gram": 0.001,
    "grams": 0.001,
    "kg": 1.0,
    "kilogram": 1.0,
    "kilograms": 1.0,
    "oz": 0.028349523125,
    "ounce": 0.028349523125,
    "ounces": 0.028349523125,
    "lb": 0.45359237,
    "lbs": 0.45359237,
    "pound": 0.45359237,
    "pounds": 0.45359237,
}

_VOLUME_UNIT_TO_L: dict[str, float] = {
    "ml": 0.001,
    "milliliter": 0.001,
    "milliliters": 0.001,
    "millilitre": 0.001,
    "millilitres": 0.001,
    "l": 1.0,
    "liter": 1.0,
    "liters": 1.0,
    "litre": 1.0,
    "litres": 1.0,
}

_KITCHEN_VOLUME_UNIT_TO_L: dict[str, float] = {
    "tsp": 0.00492892159375,
    "teaspoon": 0.00492892159375,
    "teaspoons": 0.00492892159375,
    "tbsp": 0.01478676478125,
    "tablespoon": 0.01478676478125,
    "tablespoons": 0.01478676478125,
    "cup": 0.2365882365,
    "cups": 0.2365882365,
}

_SAFE_LIQUID_CANONICALS_FOR_KITCHEN_VOLUME = {
    "olive oil",
    "milk",
    "water",
    "vinegar",
    "broth",
    "stock",
    "soy sauce",
}

_COUNT_UNIT_APPROX_GRAMS_BY_CANONICAL: dict[str, float] = {
    "garlic": 3.0,  # one clove
    "avocado": 150.0,  # one whole avocado (edible portion estimate)
    "anchovy": 4.0,  # one anchovy/fillet
}

_COUNT_STYLE_UNITS_BY_CANONICAL: dict[str, set[str]] = {
    "garlic": {"clove", "cloves"},
    "avocado": {"", "whole", "avocado", "avocados", "each", "ea"},
    "anchovy": {"", "anchovy", "anchovies", "fillet", "fillets", "each", "ea"},
}


@dataclass(frozen=True)
class IngredientImpact:
    canonical_name: str
    raw_name: str
    carbon_per_kg_or_l: Optional[float]
    water_l_per_kg_or_l: Optional[float]


def _normalize_canonical_name(value: Optional[str]) -> str:
    return (value or "").strip().lower()


def normalize_recipe_ingredient_name(name: Optional[str]) -> str:
    if not name or not isinstance(name, str):
        return ""

    normalized = name.strip().lower()
    normalized = re.sub(r"[^\w\s]", " ", normalized)
    normalized = re.sub(r"_+", " ", normalized)
    normalized = re.sub(r"\s+", " ", normalized).strip()
    return normalized


def _normalize_unit(unit: Optional[str]) -> str:
    return normalize_recipe_ingredient_name(unit)


def _singularize_token(token: str) -> str:
    if token in _IRREGULAR_SINGULARS:
        return _IRREGULAR_SINGULARS[token]

    if len(token) <= 3:
        return token

    if token.endswith("ies") and len(token) > 4:
        return token[:-3] + "y"

    if token.endswith("oes") and len(token) > 4:
        return token[:-2]

    if token.endswith("s") and not token.endswith(("ss", "us", "is")):
        return token[:-1]

    return token


def _strip_descriptor_tokens(normalized_name: str) -> list[str]:
    cleaned = normalized_name
    for phrase in _STRIP_PHRASES:
        cleaned = re.sub(rf"\b{re.escape(phrase)}\b", " ", cleaned)

    tokens = [token for token in cleaned.split() if token and token not in _DROP_IF_PRESENT_WORDS]

    # "garlic powder" / "onion powder" -> base ingredient
    if len(tokens) >= 2 and tokens[-1] == "powder" and tokens[0] in _POWDER_BASE_WORDS:
        tokens = tokens[:-1]

    # meat + cut description -> prefer base meat
    if any(token in _MEAT_BASE_WORDS for token in tokens):
        tokens = [token for token in tokens if token not in _MEAT_CUT_WORDS]

    return tokens


def _candidate_from_tokens(tokens: list[str]) -> str:
    return " ".join(token for token in tokens if token).strip()


def _build_segment_candidates(normalized_name: str) -> list[str]:
    segment_candidates: list[str] = []
    parts = [part.strip() for part in re.split(r"\b(?:and|or|plus)\b|[&/+]", normalized_name)]

    for part in parts:
        if not part or part == normalized_name:
            continue
        stripped_tokens = _strip_descriptor_tokens(part)
        singular_tokens = [_singularize_token(token) for token in stripped_tokens]
        candidate = _candidate_from_tokens(singular_tokens)
        if candidate and candidate not in segment_candidates:
            segment_candidates.append(candidate)
        candidate = _candidate_from_tokens(stripped_tokens)
        if candidate and candidate not in segment_candidates:
            segment_candidates.append(candidate)

    return segment_candidates


def _build_cleanup_candidates(normalized_name: str) -> list[str]:
    candidates: list[str] = []

    def _add(value: str) -> None:
        if value and value not in candidates:
            candidates.append(value)

    stripped_tokens = _strip_descriptor_tokens(normalized_name)
    singular_tokens = [_singularize_token(token) for token in stripped_tokens]

    _add(_candidate_from_tokens(singular_tokens))
    _add(_candidate_from_tokens(stripped_tokens))

    for segment_candidate in _build_segment_candidates(normalized_name):
        _add(segment_candidate)

    if "fish" in singular_tokens and "stick" in singular_tokens:
        _add("fish stick")

    return candidates


def _env_truthy(value: Optional[str]) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes", "on"}


def _llm_fallback_enabled() -> bool:
    return _env_truthy(os.getenv("ENVIRONMENTAL_LLM_FALLBACK_ENABLED", "1"))


def _get_environmental_llm_api_key() -> Optional[str]:
    for env_name in ("ENVIRONMENTAL_LLM_API_KEY", "OPENROUTER_API_KEY"):
        value = (os.getenv(env_name) or "").strip()
        if value:
            return value
    return None


def _parse_optional_impact_value(raw_value: Optional[str]) -> Optional[float]:
    text_value = (raw_value or "").strip()
    if not text_value:
        return None

    try:
        parsed = float(text_value)
    except ValueError:
        return None

    # Dataset rule: 0 means unknown/missing, not true zero.
    if parsed <= 0:
        return None

    return parsed


def _merge_impacts(existing: IngredientImpact, incoming: IngredientImpact) -> IngredientImpact:
    carbon = (
        existing.carbon_per_kg_or_l
        if existing.carbon_per_kg_or_l is not None
        else incoming.carbon_per_kg_or_l
    )
    water = (
        existing.water_l_per_kg_or_l
        if existing.water_l_per_kg_or_l is not None
        else incoming.water_l_per_kg_or_l
    )

    existing_raw_is_canonical = _normalize_canonical_name(
        existing.raw_name
    ) == _normalize_canonical_name(existing.canonical_name)
    incoming_raw_is_canonical = _normalize_canonical_name(
        incoming.raw_name
    ) == _normalize_canonical_name(incoming.canonical_name)
    raw_name = (
        incoming.raw_name
        if incoming_raw_is_canonical and not existing_raw_is_canonical
        else existing.raw_name
    )

    return IngredientImpact(
        canonical_name=existing.canonical_name,
        raw_name=raw_name,
        carbon_per_kg_or_l=carbon,
        water_l_per_kg_or_l=water,
    )


def _row_to_impact(row: dict[str, str], row_number: int) -> Optional[IngredientImpact]:
    canonical_name = (row.get("canonical_name") or "").strip()
    if not canonical_name:
        logger.warning("Skipping environmental row %d: missing canonical_name", row_number)
        return None

    raw_name = (row.get("raw_name") or canonical_name).strip() or canonical_name
    carbon = _parse_optional_impact_value(row.get("carbon_per_kg_or_l"))
    water = _parse_optional_impact_value(row.get("water_l_per_kg_or_l"))

    # If both dimensions are unavailable, this ingredient is unavailable.
    if carbon is None and water is None:
        return None

    return IngredientImpact(
        canonical_name=canonical_name,
        raw_name=raw_name,
        carbon_per_kg_or_l=carbon,
        water_l_per_kg_or_l=water,
    )


@lru_cache(maxsize=1)
def _load_ingredient_impact_lookup() -> dict[str, IngredientImpact]:
    lookup: dict[str, IngredientImpact] = {}

    try:
        with INGREDIENT_IMPACTS_CSV_PATH.open("r", encoding="utf-8-sig", newline="") as csv_file:
            reader = csv.DictReader(csv_file)
            fieldnames = {name.strip() for name in (reader.fieldnames or [])}
            missing_columns = _REQUIRED_COLUMNS - fieldnames
            if missing_columns:
                logger.error(
                    "Ingredient impacts CSV missing required columns %s: %s",
                    sorted(missing_columns),
                    INGREDIENT_IMPACTS_CSV_PATH,
                )
                return lookup

            for row_number, row in enumerate(reader, start=2):
                parsed = _row_to_impact(row, row_number)
                if parsed is None:
                    continue

                key = _normalize_canonical_name(parsed.canonical_name)
                existing = lookup.get(key)
                lookup[key] = parsed if existing is None else _merge_impacts(existing, parsed)
    except FileNotFoundError:
        logger.error("Ingredient impacts CSV not found: %s", INGREDIENT_IMPACTS_CSV_PATH)
    except Exception:
        logger.exception("Failed loading ingredient impacts CSV: %s", INGREDIENT_IMPACTS_CSV_PATH)

    return lookup


@lru_cache(maxsize=1)
def _build_normalized_recipe_canonical_index() -> dict[str, str]:
    normalized_index: dict[str, str] = {}
    for impact in _load_ingredient_impact_lookup().values():
        normalized_name = normalize_recipe_ingredient_name(impact.canonical_name)
        if normalized_name and normalized_name not in normalized_index:
            normalized_index[normalized_name] = impact.canonical_name
    return normalized_index


@lru_cache(maxsize=1)
def _canonical_name_choices() -> list[str]:
    return sorted(
        {
            impact.canonical_name
            for impact in _load_ingredient_impact_lookup().values()
            if impact.canonical_name
        }
    )


def load_ingredient_impact_lookup() -> dict[str, IngredientImpact]:
    """Load and cache canonical environmental impacts keyed by normalized canonical_name."""
    return _load_ingredient_impact_lookup()


def get_ingredient_impact(canonical_name: Optional[str]) -> Optional[IngredientImpact]:
    """Lookup by canonical name after minimal normalization."""
    key = _normalize_canonical_name(canonical_name)
    if not key:
        return None
    return _load_ingredient_impact_lookup().get(key)


def _match_recipe_ingredient_to_canonical_name_deterministic(name: Optional[str]) -> Optional[str]:
    normalized_name = normalize_recipe_ingredient_name(name)
    if not normalized_name:
        return None

    canonical_index = _build_normalized_recipe_canonical_index()

    # 1) Exact canonical match
    exact_match = canonical_index.get(normalized_name)
    if exact_match:
        return exact_match

    # 2) Cleanup candidates
    cleanup_candidates = _build_cleanup_candidates(normalized_name)
    for candidate in cleanup_candidates:
        matched = canonical_index.get(candidate)
        if matched:
            return matched

    # 3) Tiny synonym fallback
    for candidate in [normalized_name, *cleanup_candidates]:
        alias_target = _SYNONYM_ALIASES.get(candidate)
        if not alias_target:
            continue
        matched = canonical_index.get(normalize_recipe_ingredient_name(alias_target))
        if matched:
            return matched

    return None


def _tokenize_for_overlap(text: str) -> set[str]:
    return {token for token in normalize_recipe_ingredient_name(text).split() if token}


def _score_candidate_overlap(query: str, canonical_name: str) -> tuple[int, int, int]:
    query_tokens = _tokenize_for_overlap(query)
    candidate_tokens = _tokenize_for_overlap(canonical_name)

    overlap = len(query_tokens & candidate_tokens)
    contains = 1 if canonical_name in query or query in canonical_name else 0
    length_penalty = abs(len(candidate_tokens) - len(query_tokens))

    return (overlap, contains, -length_penalty)


def _shortlist_canonical_choices(normalized_name: str, limit: int = 80) -> list[str]:
    canonical_names = _canonical_name_choices()
    scored: list[tuple[tuple[int, int, int], str]] = []

    for canonical_name in canonical_names:
        score = _score_candidate_overlap(normalized_name, canonical_name)
        if score[0] > 0 or score[1] > 0:
            scored.append((score, canonical_name))

    scored.sort(key=lambda item: item[0], reverse=True)
    shortlist = [name for _, name in scored[:limit]]

    # Fallback if lexical overlap is weak: give the model a much larger menu.
    if not shortlist:
        shortlist = canonical_names[: min(120, len(canonical_names))]

    return shortlist


def _parse_json_from_response(text: str) -> dict[str, Any] | None:
    if not text or not text.strip():
        return None

    text = text.strip()
    for marker in ("```json", "```"):
        if text.startswith(marker):
            text = text[len(marker) :].strip()
        if text.endswith("```"):
            text = text[:-3].strip()

    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{[\s\S]*\}", text)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                return None
    return None


def _extract_message_content(data: dict[str, Any]) -> str:
    message = (data.get("choices") or [{}])[0].get("message", {})
    content = message.get("content")

    if isinstance(content, str):
        return content.strip()

    if isinstance(content, list):
        parts: list[str] = []
        for part in content:
            if isinstance(part, dict):
                text_val = part.get("text")
                if isinstance(text_val, str):
                    parts.append(text_val)
        return "".join(parts).strip()

    return ""


def _call_llm_for_canonical_choice(
    normalized_name: str, canonical_choices: list[str]
) -> Optional[str]:
    if not canonical_choices:
        return None

    api_key = _get_environmental_llm_api_key()
    if not api_key:
        logger.warning("Environmental LLM API key not found")
        return None

    timeout_sec = float(os.getenv("ENVIRONMENTAL_LLM_TIMEOUT_SEC", "12"))
    choices_text = "\n".join(f"- {choice}" for choice in canonical_choices)

    prompt = f"""
You map one messy recipe ingredient to one canonical ingredient.

Return a single JSON object only:
{{
  "canonical_name": "<exact choice from the list below or NONE>"
}}

Rules:
- You must choose exactly one canonical name from the candidate list below, or "NONE".
- Do not invent a new ingredient.
- Do not explain.
- Output JSON only.
- Consider regional ingredient naming differences, including UK and US English.
- Map UK names to their US/common equivalents when needed.
- Map US names to the closest canonical ingredient when needed.
- Prefer the closest food ingredient, not a brand, recipe, or prepared dish.
- Ignore preparation/style words when they are not essential to the ingredient identity.

Examples of regional naming:
- aubergine -> eggplant
- courgette -> zucchini
- spring onions -> green onions / onion
- garbanzo beans -> chickpea
- icing sugar -> sugar
- confectioners sugar -> cane sugar
- caster sugar -> sugar
- coriander leaves -> coriander or cilantro, whichever is closest in the candidate list
- rocket -> arugula if present, otherwise the closest leafy green candidate

Ingredient:
{normalized_name}

Candidate canonical names:
{choices_text}
""".strip()

    payload = {
        "model": ENVIRONMENTAL_LLM_MODEL,
        "messages": [
            {
                "role": "system",
                "content": (
                    "You are mapping recipe ingredient names to canonical ingredient names. "
                    "Consider UK and US ingredient naming differences. "
                    "Return only a JSON object with key canonical_name. "
                    "The value must be exactly one candidate name or NONE."
                ),
            },
            {"role": "user", "content": prompt},
        ],
        "temperature": 0,
        "max_tokens": 64,
        "response_format": {"type": "json_object"},
    }

    try:
        response = requests.post(
            ENVIRONMENTAL_LLM_URL,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://github.com/team12-kit",
            },
            json=payload,
            timeout=timeout_sec,
        )
        response.raise_for_status()
        data = response.json()
        content_text = _extract_message_content(data)
        logger.warning("Environmental LLM raw response for '%s': %s", normalized_name, content_text)

        parsed = _parse_json_from_response(content_text)
        if not parsed or not isinstance(parsed, dict):
            logger.warning(
                "Environmental LLM response was not valid JSON for '%s'", normalized_name
            )
            return None

        canonical_name = parsed.get("canonical_name")
        if not isinstance(canonical_name, str):
            logger.warning(
                "Environmental LLM canonical_name missing/invalid for '%s': %s",
                normalized_name,
                parsed,
            )
            return None

        return canonical_name.strip() or None
    except requests.exceptions.HTTPError as exc:
        if exc.response is not None and exc.response.status_code == 429:
            logger.warning("Environmental LLM rate limited (429)")
            return None
        logger.warning("Environmental LLM HTTP error for '%s': %s", normalized_name, exc)
        return None
    except Exception as exc:
        logger.warning(
            "Environmental LLM canonical match failed for '%s': %s", normalized_name, exc
        )
        return None


def _match_recipe_ingredient_to_canonical_name_via_llm(normalized_name: str) -> Optional[str]:
    if not normalized_name or not _llm_fallback_enabled():
        return None

    if normalized_name in _LLM_MATCH_CACHE:
        logger.warning(
            "Environmental LLM cache hit for '%s' => %s",
            normalized_name,
            _LLM_MATCH_CACHE[normalized_name],
        )
        return _LLM_MATCH_CACHE[normalized_name]

    canonical_index = _build_normalized_recipe_canonical_index()
    shortlist = _shortlist_canonical_choices(normalized_name)
    logger.warning("LLM shortlist for '%s': %s", normalized_name, shortlist[:20])

    llm_choice = _call_llm_for_canonical_choice(normalized_name, shortlist)
    if not llm_choice or llm_choice.upper() == "NONE":
        logger.warning("LLM choice for '%s' => raw=%s validated=None", normalized_name, llm_choice)
        _LLM_MATCH_CACHE[normalized_name] = None
        return None

    validated = canonical_index.get(normalize_recipe_ingredient_name(llm_choice))
    logger.warning(
        "LLM choice for '%s' => raw=%s validated=%s",
        normalized_name,
        llm_choice,
        validated,
    )
    _LLM_MATCH_CACHE[normalized_name] = validated
    return validated


def match_recipe_ingredient_to_canonical_name_with_llm(
    name: Optional[str],
    allow_llm_fallback: bool = True,
) -> Optional[str]:
    deterministic_match = _match_recipe_ingredient_to_canonical_name_deterministic(name)
    if deterministic_match:
        return deterministic_match

    normalized_name = normalize_recipe_ingredient_name(name)
    if not normalized_name:
        return None

    if not allow_llm_fallback:
        return None

    return _match_recipe_ingredient_to_canonical_name_via_llm(normalized_name)


def match_recipe_ingredient_to_canonical_name(
    name: Optional[str],
    allow_llm_fallback: bool = True,
) -> Optional[str]:
    return match_recipe_ingredient_to_canonical_name_with_llm(
        name,
        allow_llm_fallback=allow_llm_fallback,
    )


def get_ingredient_impact_for_recipe_ingredient(
    name: Optional[str],
    allow_llm_fallback: bool = True,
) -> Optional[IngredientImpact]:
    canonical_name = match_recipe_ingredient_to_canonical_name(
        name,
        allow_llm_fallback=allow_llm_fallback,
    )
    if not canonical_name:
        return None
    return get_ingredient_impact(canonical_name)


def _convert_amount_to_kg_or_l(
    amount: Any,
    unit: Optional[str],
) -> tuple[Optional[float], Optional[str]]:
    try:
        numeric_amount = float(amount)
    except (TypeError, ValueError):
        return None, None

    if numeric_amount <= 0:
        return None, None

    normalized_unit = _normalize_unit(unit)

    if normalized_unit in _MASS_UNIT_TO_KG:
        return numeric_amount * _MASS_UNIT_TO_KG[normalized_unit], "kg"

    if normalized_unit in _VOLUME_UNIT_TO_L:
        return numeric_amount * _VOLUME_UNIT_TO_L[normalized_unit], "l"

    return None, None


def _convert_kitchen_volume_for_safe_liquid(
    amount: Any,
    unit: Optional[str],
    canonical_name: Optional[str],
) -> tuple[Optional[float], Optional[str]]:
    try:
        numeric_amount = float(amount)
    except (TypeError, ValueError):
        return None, None

    if numeric_amount <= 0:
        return None, None

    normalized_canonical = _normalize_canonical_name(canonical_name)
    if normalized_canonical not in _SAFE_LIQUID_CANONICALS_FOR_KITCHEN_VOLUME:
        return None, None

    normalized_unit = _normalize_unit(unit)
    unit_factor = _KITCHEN_VOLUME_UNIT_TO_L.get(normalized_unit)
    if unit_factor is None:
        return None, None

    return numeric_amount * unit_factor, "l"


def _convert_counted_ingredient_to_kg(
    amount: Any,
    unit: Optional[str],
    canonical_name: Optional[str],
) -> tuple[Optional[float], Optional[str]]:
    try:
        numeric_amount = float(amount)
    except (TypeError, ValueError):
        return None, None

    if numeric_amount <= 0:
        return None, None

    normalized_canonical = _normalize_canonical_name(canonical_name)
    grams_per_unit = _COUNT_UNIT_APPROX_GRAMS_BY_CANONICAL.get(normalized_canonical)
    if grams_per_unit is None:
        return None, None

    normalized_unit = _normalize_unit(unit)
    allowed_units = _COUNT_STYLE_UNITS_BY_CANONICAL.get(normalized_canonical, set())
    if normalized_unit not in allowed_units:
        return None, None

    return (numeric_amount * grams_per_unit) / 1000.0, "kg"


def extract_metric_quantity_for_environmental_impact(
    ingredient: dict[str, Any],
    canonical_name: Optional[str] = None,
) -> tuple[Optional[float], Optional[str]]:
    """
    Returns (quantity, basis) where basis is:
    - 'kg' for mass-based quantities
    - 'l' for volume-based quantities

    Preference order:
    1) Spoonacular metric measures
    2) top-level amount/unit
    3) kitchen volume units for a small safe list of liquid canonical ingredients
    4) count-based approximations for selected counted ingredients
    """
    measures = ingredient.get("measures") or {}
    metric = measures.get("metric") or {}

    quantity, basis = _convert_amount_to_kg_or_l(
        metric.get("amount"),
        metric.get("unitShort") or metric.get("unitLong"),
    )
    if quantity is not None and basis is not None:
        return quantity, basis

    quantity, basis = _convert_amount_to_kg_or_l(
        ingredient.get("amount"),
        ingredient.get("unit"),
    )
    if quantity is not None and basis is not None:
        return quantity, basis

    quantity, basis = _convert_kitchen_volume_for_safe_liquid(
        ingredient.get("amount"),
        ingredient.get("unit"),
        canonical_name,
    )
    if quantity is not None and basis is not None:
        return quantity, basis

    quantity, basis = _convert_counted_ingredient_to_kg(
        ingredient.get("amount"),
        ingredient.get("unit"),
        canonical_name,
    )
    return quantity, basis


def _best_recipe_ingredient_name(ingredient: dict[str, Any]) -> str:
    for key in ("name", "nameClean", "originalName", "original"):
        value = ingredient.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return ""


def compute_environmental_impact_for_extended_ingredient(
    ingredient: dict[str, Any],
    allow_llm_fallback: bool = True,
) -> dict[str, Any]:
    input_name = _best_recipe_ingredient_name(ingredient)

    if not input_name:
        return {
            "input_name": "",
            "canonical_name": None,
            "quantity": None,
            "quantity_basis": None,
            "carbon_contribution": None,
            "water_contribution": None,
            "matched": False,
            "reason": "missing_name",
        }

    impact = get_ingredient_impact_for_recipe_ingredient(
        input_name,
        allow_llm_fallback=allow_llm_fallback,
    )
    if impact is None:
        return {
            "input_name": input_name,
            "canonical_name": None,
            "quantity": None,
            "quantity_basis": None,
            "carbon_contribution": None,
            "water_contribution": None,
            "matched": False,
            "reason": "no_canonical_match",
        }

    quantity, basis = extract_metric_quantity_for_environmental_impact(
        ingredient, impact.canonical_name
    )
    if quantity is None or basis is None:
        return {
            "input_name": input_name,
            "canonical_name": impact.canonical_name,
            "quantity": None,
            "quantity_basis": None,
            "carbon_contribution": None,
            "water_contribution": None,
            "matched": False,
            "reason": "unsupported_unit",
        }

    carbon = quantity * impact.carbon_per_kg_or_l if impact.carbon_per_kg_or_l is not None else None
    water = (
        quantity * impact.water_l_per_kg_or_l if impact.water_l_per_kg_or_l is not None else None
    )

    if carbon is None and water is None:
        return {
            "input_name": input_name,
            "canonical_name": impact.canonical_name,
            "quantity": quantity,
            "quantity_basis": basis,
            "carbon_contribution": None,
            "water_contribution": None,
            "matched": False,
            "reason": "missing_impact_data",
        }

    return {
        "input_name": input_name,
        "canonical_name": impact.canonical_name,
        "quantity": quantity,
        "quantity_basis": basis,
        "carbon_contribution": carbon,
        "water_contribution": water,
        "matched": True,
        "reason": None,
    }


def compute_recipe_environmental_impact_from_extended_ingredients(
    ingredients: list[dict[str, Any]],
    allow_llm_fallback: bool = True,
) -> dict[str, Any]:
    ingredient_breakdown: list[dict[str, Any]] = []
    carbon_total = 0.0
    water_total = 0.0
    matched_count = 0
    unmatched_ingredients: list[str] = []
    unquantified_ingredients: list[str] = []

    for ingredient in ingredients:
        result = compute_environmental_impact_for_extended_ingredient(
            ingredient,
            allow_llm_fallback=allow_llm_fallback,
        )
        ingredient_breakdown.append(result)

        if result["matched"]:
            matched_count += 1
            if result["carbon_contribution"] is not None:
                carbon_total += float(result["carbon_contribution"])
            if result["water_contribution"] is not None:
                water_total += float(result["water_contribution"])
            continue

        input_name = result.get("input_name") or ""
        reason = result.get("reason")

        if reason == "no_canonical_match" and input_name:
            unmatched_ingredients.append(input_name)
        elif reason in {"unsupported_unit", "missing_impact_data"} and input_name:
            unquantified_ingredients.append(input_name)

    total_ingredients = len(ingredients)
    confidence = (matched_count / total_ingredients) if total_ingredients else 0.0

    return {
        "carbon_total": carbon_total,
        "water_total": water_total,
        "matched_ingredients": matched_count,
        "total_ingredients": total_ingredients,
        "unmatched_ingredients": unmatched_ingredients,
        "unquantified_ingredients": unquantified_ingredients,
        "confidence": confidence,
        "ingredient_breakdown": ingredient_breakdown,
    }


def reset_ingredient_impact_cache() -> None:
    """Clear in-memory caches; useful in tests."""
    _load_ingredient_impact_lookup.cache_clear()
    _build_normalized_recipe_canonical_index.cache_clear()
    _canonical_name_choices.cache_clear()
    _LLM_MATCH_CACHE.clear()
