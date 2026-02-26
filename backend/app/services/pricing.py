# backend/services/pricing.py
import json
import re
import time
import logging
import requests
from pathlib import Path
from typing import Dict, Tuple, Optional, Any, List, Set

logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parents[2]
BLS_API_URL = "https://api.bls.gov/publicAPI/v1/timeseries/data/"
BLS_ITEM_LOCAL_PATH = BASE_DIR / "data" / "bls_ap_item.txt"

PERSISTENT_CACHE_PATH = BASE_DIR / "data" / "bls_price_cache.json"
PERSISTENT_CACHE_TTL_DAYS = 7
_persistent_cache: Dict[str, Dict[str, Any]] = {}
_persistent_cache_loaded = False

_BLS_ITEMS: List[
    Tuple[str, str, str, float]
] = []  # (series_id, searchable_name, basis_unit, factor)
_BLS_ITEMS_LOADED = False

# After a rate-limit response, skip BLS API calls for this long to avoid N individual failures
_BLS_BACKOFF_UNTIL: float = 0.0
_BLS_BACKOFF_SEC = 300  # 5 minutes


_STATIC_FALLBACK_PRICE: Dict[Tuple[str, str], float] = {
    ("bread", "lb"): 2.00,
    ("milk", "gallon"): 4.00,
    ("eggs", "dozen"): 3.50,
    ("chicken", "lb"): 4.50,
    ("chicken breast", "lb"): 5.00,
    ("tomatoes", "lb"): 2.50,
    ("bananas", "lb"): 0.60,
    ("flour", "lb"): 0.70,
    ("rice", "lb"): 1.50,
    ("noodles", "lb"): 2.25,
    ("cheese", "lb"): 5.00,
    ("peppers", "lb"): 2.50,
    ("bell peppers", "lb"): 2.50,
    ("cabbage", "lb"): 0.90,
}


def _cache_key(normalized_item: str, unit_basis: str) -> str:
    return f"{normalized_item}|nozip|{unit_basis}"


def _load_persistent_cache() -> None:
    global _persistent_cache_loaded, _persistent_cache
    if _persistent_cache_loaded:
        return
    _persistent_cache_loaded = True
    try:
        if PERSISTENT_CACHE_PATH.exists():
            raw = PERSISTENT_CACHE_PATH.read_text(encoding="utf-8")
            _persistent_cache = json.loads(raw) if raw.strip() else {}
        else:
            _persistent_cache = {}
    except Exception as e:
        logger.warning("Could not load persistent price cache %s: %s", PERSISTENT_CACHE_PATH, e)
        _persistent_cache = {}


def _save_persistent_cache() -> None:
    try:
        PERSISTENT_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
        PERSISTENT_CACHE_PATH.write_text(json.dumps(_persistent_cache), encoding="utf-8")
    except Exception as e:
        logger.warning("Could not save persistent price cache %s: %s", PERSISTENT_CACHE_PATH, e)


def _persistent_cache_get(key: str) -> Optional[float]:
    _load_persistent_cache()
    entry = _persistent_cache.get(key)
    if not entry or not isinstance(entry, dict):
        return None
    fetched_at = entry.get("fetched_at")
    if not isinstance(fetched_at, (int, float)):
        return None
    age_days = (time.time() - fetched_at) / (24 * 60 * 60)
    if age_days > PERSISTENT_CACHE_TTL_DAYS:
        _persistent_cache.pop(key, None)
        return None
    val = entry.get("price_per_basis")
    return float(val) if val is not None else None


def _persistent_cache_set(
    key: str, price_per_basis: float, series_id: Optional[str], basis_unit: str
) -> None:
    _load_persistent_cache()
    _persistent_cache[key] = {
        "price_per_basis": float(price_per_basis),
        "series_id": series_id,
        "basis_unit": basis_unit,
        "fetched_at": time.time(),
    }
    _save_persistent_cache()


def _normalize_name(name: str) -> str:
    if not name or not isinstance(name, str):
        return ""
    return re.sub(r"\s+", " ", name.strip().lower())


def _parse_basis_and_factor(item_name: str) -> Optional[Tuple[str, float]]:
    """
    From BLS item description, return (basis_unit, factor) or None if unsupported.

    basis_unit is one of: "dozen", "gallon", "lb", "8oz".
    factor converts the BLS "per X" value to price per basis_unit.
    """
    n = item_name.lower()
    if "per doz" in n:
        return "dozen", 1.0
    if "per 1/2 gal" in n:
        return "gallon", 2.0
    if "per gal" in n or "3.8 lit" in n:
        return "gallon", 1.0
    if "per lb" in n or "per pound" in n or "453.6 gm" in n:
        return "lb", 1.0
    if "per 8 oz" in n:
        return "8oz", 1.0
    return None


_FALLBACK_ITEM_LINES = [
    "708111 Eggs, grade A, large, per doz.",
    "709112 Milk, fresh, whole, fortified, per gal. (3.8 lit)",
    "702111 Bread, white, pan, per lb. (453.6 gm)",
    "712311 Tomatoes, field grown, per lb. (453.6 gm)",
    "706111 Chicken, fresh, whole, per lb. (453.6 gm)",
    "701322 Spaghetti and macaroni, per lb. (453.6 gm)",
]


def _load_bls_item_list() -> None:
    """
    Load BLS ap.item from local file and populate _BLS_ITEMS.
    If file is missing or unreadable, use embedded fallback.
    """
    global _BLS_ITEMS, _BLS_ITEMS_LOADED
    if _BLS_ITEMS_LOADED:
        return
    _BLS_ITEMS_LOADED = True

    try:
        if BLS_ITEM_LOCAL_PATH.exists():
            lines = BLS_ITEM_LOCAL_PATH.read_text(encoding="utf-8").strip().splitlines()
        else:
            logger.warning(
                "Local BLS item file %s not found. Using minimal fallback.", BLS_ITEM_LOCAL_PATH
            )
            lines = _FALLBACK_ITEM_LINES
    except Exception as e:
        logger.warning(
            "Could not read local BLS item file %s: %s. Using minimal fallback.",
            BLS_ITEM_LOCAL_PATH,
            e,
        )
        lines = _FALLBACK_ITEM_LINES

    items: List[Tuple[str, str, str, float]] = []
    for line in lines:
        line = line.strip()
        if not line or line.startswith("item_code"):
            continue
        parts = line.split(None, 1)
        if len(parts) < 2:
            continue
        code, name = parts[0], parts[1]
        parsed = _parse_basis_and_factor(name)
        if not parsed:
            continue
        basis, factor = parsed
        # Build series id: APU + 0000 (US city average) + 6-char item code
        code_str = str(code).strip()
        series_id = "APU0000" + code_str.zfill(6)
        # Strip parentheticals, normalize spaces for matching
        searchable = re.sub(r"\s+", " ", re.sub(r"\([^)]*\)", "", name).lower()).strip()
        items.append((series_id, searchable, basis, factor))

    _BLS_ITEMS = items
    logger.info("BLS item list loaded: %d priceable items", len(_BLS_ITEMS))


def _find_bls_match(normalized_query: str) -> Optional[Tuple[str, str, float]]:
    """
    Match normalized query (e.g. canonical_name) to the best BLS item.
    Returns (series_id, basis_unit, factor) or None.
    """
    _load_bls_item_list()
    if not _BLS_ITEMS:
        return None

    query = normalized_query.strip()
    if not query:
        return None
    query_words = set(query.split())

    best_score: Optional[Tuple[int, int, str, str, float]] = None
    for series_id, searchable, basis, factor in _BLS_ITEMS:
        name_words = set(re.findall(r"\w+", searchable))
        overlap = len(query_words & name_words)
        if overlap == 0:
            continue
        # Boost when the first query token appears in the BLS description
        first_token = query.split()[0]
        first_boost = 100 if first_token in searchable else 0
        score = overlap + first_boost
        # Prefer shorter descriptions on tie
        tie_break = -len(searchable)
        candidate = (score, tie_break, series_id, basis, factor)
        if best_score is None or (candidate[0], candidate[1]) > (best_score[0], best_score[1]):
            best_score = candidate

    if best_score is None:
        return None
    _, _, sid, basis_unit, factor = best_score
    return sid, basis_unit, factor


BLS_MAX_SERIES_PER_REQUEST = 50  # BLS API limit per request


def _parse_bls_series_latest(series_obj: Dict[str, Any]) -> Optional[float]:
    """Extract latest value from one series object in BLS API response."""
    points = series_obj.get("data") or []
    if not points:
        return None
    latest = points[-1]
    for p in points:
        if p.get("latest") is True:
            latest = p
            break
    raw = latest.get("value")
    if raw is None:
        return None
    return float(str(raw).strip())


def _fetch_bls_latest(series_id: str) -> Optional[float]:
    """
    Fetch the latest average price for a BLS series (v1 API).
    Returns the most recent value as float, or None on failure.
    """
    result = _fetch_bls_latest_batch([series_id])
    return result.get(series_id)


def _fetch_bls_latest_batch(series_ids: List[str]) -> Dict[str, Optional[float]]:
    """
    Fetch the latest average price for multiple BLS series in one or more API calls.
    Returns a dict mapping series_id -> value (float) or None if missing/failed.
    """
    global _BLS_BACKOFF_UNTIL
    out: Dict[str, Optional[float]] = {sid: None for sid in series_ids}
    if not series_ids:
        return out

    now = time.time()
    if now < _BLS_BACKOFF_UNTIL:
        logger.debug(
            "BLS API skipped (backoff until rate limit clears); using fallbacks for %d series",
            len(series_ids),
        )
        return out

    year = time.gmtime().tm_year
    startyear = str(year - 2)
    endyear = str(year)

    for i in range(0, len(series_ids), BLS_MAX_SERIES_PER_REQUEST):
        if time.time() < _BLS_BACKOFF_UNTIL:
            break
        chunk = series_ids[i : i + BLS_MAX_SERIES_PER_REQUEST]
        payload: Dict[str, Any] = {
            "seriesid": chunk,
            "startyear": startyear,
            "endyear": endyear,
        }
        try:
            r = requests.post(
                BLS_API_URL,
                json=payload,
                headers={"Content-Type": "application/json"},
                timeout=25,
            )
            if r.status_code != 200:
                logger.warning(
                    "BLS API returned status %s for batch of %d series", r.status_code, len(chunk)
                )
                continue
            data = r.json()
            if data.get("status") != "REQUEST_SUCCEEDED":
                msg = data.get("message", data.get("status"))
                logger.warning("BLS API status: %s", msg)
                # Rate limit: stop calling BLS and suppress all further pricing warnings
                msg_str = str(msg).lower()
                if "threshold" in msg_str or "daily" in msg_str or "limit" in msg_str:
                    _BLS_BACKOFF_UNTIL = time.time() + _BLS_BACKOFF_SEC
                    logger.warning(
                        "BLS API rate limit hit; skipping further BLS calls for %s seconds",
                        _BLS_BACKOFF_SEC,
                    )
                continue

            results = data.get("Results")
            if isinstance(results, dict):
                series_list = results.get("series") or []
            elif isinstance(results, list) and results:
                series_list = (results[0] or {}).get("series") or []
            else:
                series_list = []

            for s in series_list:
                sid = s.get("seriesID")
                if sid in out:
                    out[sid] = _parse_bls_series_latest(s)
        except (requests.RequestException, ValueError, KeyError) as e:
            logger.warning("BLS batch fetch failed: %s", e)

    return out


_LB_PER_OZ = 1 / 16
_LB_PER_G = 1 / 453.592
_LB_PER_KG = 1 / 0.453592
_GALLON_PER_L = 1 / 3.78541
_GALLON_PER_ML = 1 / 3785.41
_GALLON_PER_FLOZ = 1 / 128
_KG_PER_G = 1 / 1000
_DOZEN_PER_EA = 1 / 12


def _to_dozen(qty: float, unit: str) -> Optional[float]:
    u = (unit or "ea").strip().lower()
    if u in ("ea", "each", "ct", "count"):
        return qty * _DOZEN_PER_EA
    if u in ("dozen", "doz"):
        return qty
    return qty * _DOZEN_PER_EA


def _to_gallon(qty: float, unit: str) -> Optional[float]:
    u = (unit or "").strip().lower()
    if u in ("gallon", "gal", "gallons"):
        return qty
    if u in ("l", "liter", "litre", "liters"):
        return qty * _GALLON_PER_L
    if u in ("ml", "mls", "milliliter", "millilitre"):
        return qty * _GALLON_PER_ML
    if u in ("fl_oz", "fl oz", "fluid ounce", "fluid oz"):
        return qty * _GALLON_PER_FLOZ
    return None


def _to_lb(qty: float, unit: str) -> Optional[float]:
    u = (unit or "").strip().lower()
    if u in ("lb", "lbs", "pound", "pounds"):
        return qty
    if u in ("oz", "ounce", "ounces"):
        return qty * _LB_PER_OZ
    if u in ("g", "gram", "grams"):
        return qty * _LB_PER_G
    if u in ("kg", "kilogram", "kilograms"):
        return qty * _LB_PER_KG
    return None


def _to_kg(qty: float, unit: str) -> Optional[float]:
    u = (unit or "").strip().lower()
    if u in ("kg", "kilogram", "kilograms"):
        return qty
    if u in ("g", "gram", "grams"):
        return qty * _KG_PER_G
    if u in ("lb", "lbs", "pound", "pounds"):
        return qty * 0.453592
    if u in ("oz", "ounce", "ounces"):
        return qty * 0.0283495
    return None


def _to_8oz(qty: float, unit: str) -> Optional[float]:
    """
    Convert qty to "8 oz servings" (e.g. yogurt per 8 oz).
    """
    u = (unit or "").strip().lower()
    if u in ("8oz", "8 oz"):
        return qty
    if u in ("fl_oz", "fl oz", "fluid ounce", "fluid oz"):
        return qty / 8.0
    if u in ("ml", "milliliter", "millilitre"):
        return qty / 236.588  # ml per 8 fl oz
    if u in ("l", "liter", "litre", "liters"):
        return qty * 1000 / 236.588
    return None


def _convert_to_basis(qty: float, unit: str, basis: str) -> Optional[float]:
    """
    Convert (qty, unit) to quantity in basis unit.
    Returns None if conversion not supported.
    """
    if qty is None or (isinstance(qty, (int, float)) and qty < 0):
        return None
    try:
        q = float(qty)
    except (TypeError, ValueError):
        return None
    if basis == "dozen":
        return _to_dozen(q, unit)
    if basis == "gallon":
        return _to_gallon(q, unit)
    if basis == "lb":
        return _to_lb(q, unit)
    if basis == "kg":
        return _to_kg(q, unit)
    if basis == "8oz":
        return _to_8oz(q, unit)
    return None


def prefetch_prices_for_items(items: List[Tuple[str, float, str]]) -> None:
    """
    For items that have a BLS match and are not already cached, fetch all
    required series in a single batch API call and fill the cache.
    Call this before get_estimated_price in a loop to avoid N individual API calls.
    """
    _load_bls_item_list()
    to_fetch: List[Tuple[str, str, float, str]] = []  # (series_id, cache_key, factor, basis_unit)
    seen_keys: Set[str] = set()

    for name, qty, unit in items:
        if not name or (isinstance(qty, (int, float)) and qty <= 0):
            continue
        normalized = _normalize_name(name)
        match = _find_bls_match(normalized)
        if not match:
            continue
        series_id, basis_unit, factor = match
        cache_key = _cache_key(normalized, basis_unit)
        if cache_key in seen_keys:
            continue
        if _persistent_cache_get(cache_key) is not None:
            seen_keys.add(cache_key)
            continue
        seen_keys.add(cache_key)
        to_fetch.append((series_id, cache_key, factor, basis_unit))

    if not to_fetch:
        return

    unique_series_ids = list(dict.fromkeys(sid for (sid, _, _, _) in to_fetch))
    results = _fetch_bls_latest_batch(unique_series_ids)

    for series_id, cache_key, factor, basis_unit in to_fetch:
        raw_value = results.get(series_id)
        if raw_value is None:
            fallback = _STATIC_FALLBACK_PRICE.get((cache_key.split("|")[0], basis_unit))
            if fallback is not None:
                _persistent_cache_set(cache_key, float(fallback), series_id, basis_unit)
            continue
        price_per_basis = round(raw_value * factor, 2)
        _persistent_cache_set(cache_key, price_per_basis, series_id, basis_unit)


def get_estimated_price(
    name: str,
    qty: float,
    unit: str,
    zip_code: Optional[str] = None,
) -> Dict[str, object]:
    """
    Estimate USD value using BLS Average Price Data plus unit conversion.
    Mapping from item name to BLS series is built from BLS ap.item data.

    Returns only { "price": number, "currency": "USD" }.
    On no match or error returns { "price": 0, "currency": "USD" }.
    """
    normalized = _normalize_name(name)
    match = _find_bls_match(normalized)
    # First preference: BLS match; if none, see if we have a static fallback
    if match:
        series_id, basis_unit, factor = match
    else:
        # Static-only path (no BLS mapping for this name)
        # Find any static entry for this normalized name
        static_entry = next(
            ((b, p) for (n, b), p in _STATIC_FALLBACK_PRICE.items() if n == normalized),
            None,
        )
        if not static_entry:
            return {"price": 0.0, "currency": "USD"}
        basis_unit, price_per_basis = static_entry
        cache_key = _cache_key(normalized, basis_unit)
        _persistent_cache_set(cache_key, float(price_per_basis), None, basis_unit)
        series_id = None  # we won't call BLS in this branch
    # From here on, we know basis_unit; decide price_per_basis from persistent cache or BLS
    cache_key = _cache_key(normalized, basis_unit)
    persisted = _persistent_cache_get(cache_key)
    if persisted is not None:
        price_per_basis = persisted
    elif series_id:
        bls_value = _fetch_bls_latest(series_id)
        if bls_value is None:
            # Fallback to static approximate price if available
            fallback = _STATIC_FALLBACK_PRICE.get((normalized, basis_unit))
            if fallback is None:
                return {"price": 0.0, "currency": "USD"}
            price_per_basis = float(fallback)
        else:
            price_per_basis = round(bls_value * factor, 2)
        _persistent_cache_set(cache_key, price_per_basis, series_id, basis_unit)
    else:
        # We are in the static-only branch and just populated the cache.
        price_per_basis = float(_STATIC_FALLBACK_PRICE[(normalized, basis_unit)])

    qty_in_basis = _convert_to_basis(qty, unit or "ea", basis_unit)
    if qty_in_basis is None:
        return {"price": 0.0, "currency": "USD"}

    try:
        price = round(float(qty_in_basis * price_per_basis), 2)
    except (TypeError, ValueError):
        return {"price": 0.0, "currency": "USD"}

    return {"price": price, "currency": "USD"}
