from __future__ import annotations

from typing import Any, Dict, List, Optional
from app.utils.expiration import days_left, expiration_weight
from app.utils.units import normalize_unit, to_base


def _norm(s: Optional[str]) -> str:
    return (s or "").strip().lower()


def normalize_ingredient_name(name: Optional[str]) -> str:
    normalized = _norm(name).replace("-", " ")
    normalized = " ".join(normalized.split())
    return normalized


def find_inventory_match(
    name: str,
    inventory_index: Dict[str, Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    name = normalize_ingredient_name(name)
    if not name:
        return None

    # direct match
    if name in inventory_index:
        return inventory_index[name]

    # flexible match
    for k, item in inventory_index.items():
        if k and (name in k or k in name):
            return item
    # word by word match
    name_words = set(name.split())
    for k, item in inventory_index.items():
        k_words = set(k.split())
        if name_words & k_words:
            return item

    return None


def build_inventory_index(
    inventory_items: List[Dict[str, Any]],
) -> Dict[str, Dict[str, Any]]:
    """
    Map canonical_name -> earliest-expiring active batch.
    This respects your batch-based DB model.
    """
    best: Dict[str, Dict[str, Any]] = {}

    for it in inventory_items:
        key = normalize_ingredient_name(it.get("canonical_name") or it.get("display_name"))
        if not key:
            continue

        cur = best.get(key)
        if cur is None:
            best[key] = it
            continue

        cur_days = days_left(cur.get("expiration_date"))
        it_days = days_left(it.get("expiration_date"))

        cur_sort = cur_days if cur_days is not None else 10**9
        it_sort = it_days if it_days is not None else 10**9

        if it_sort < cur_sort:
            best[key] = it

    return best


def find_inventory_key(name: str, keys: List[str]) -> Optional[str]:
    """
    Returns best-matching inventory canonical key for an ingredient name.
    """
    name = normalize_ingredient_name(name)
    if not name:
        return None

    if name in keys:
        return name

    normalized_key_map: Dict[str, str] = {}
    for k in keys:
        normalized_key = normalize_ingredient_name(k)
        if normalized_key and normalized_key not in normalized_key_map:
            normalized_key_map[normalized_key] = k

    if name in normalized_key_map:
        return normalized_key_map[name]

    for norm_key, raw_key in normalized_key_map.items():
        if norm_key and (name in norm_key or norm_key in name):
            return raw_key

    for k in keys:
        if k and (name in k or k in name):
            return k

    name_words = set(name.split())
    for k in keys:
        normalized_key = normalize_ingredient_name(k)
        k_words = set((normalized_key or "").split())
        if name_words & k_words:
            return k

    return None


def build_inventory_totals(
    inventory_items: List[Dict[str, Any]],
) -> Dict[str, Dict[str, Any]]:
    """
    Sum inventory quantities across batches by canonical key and unit kind.
    Output:
      totals[key]["by_kind"] = {"each": 6, "mass": 500, "vol": 1000}
    """
    out: Dict[str, Dict[str, Any]] = {}

    for it in inventory_items:
        key = normalize_ingredient_name(it.get("canonical_name") or it.get("display_name"))
        if not key:
            continue

        qty = float(it.get("quantity") or 0.0)
        unit = normalize_unit(it.get("unit") or "ea")
        conv = to_base(qty, unit)

        bucket = out.setdefault(key, {"by_kind": {}, "batches": []})
        bucket["batches"].append(it)

        if conv is None:
            continue

        kind, base_qty = conv
        bucket["by_kind"][kind] = float(bucket["by_kind"].get(kind, 0.0)) + base_qty

    return out


def recipe_has_sufficient_inventory(
    recipe: Dict[str, Any],
    inv_totals: Dict[str, Dict[str, Any]],
) -> tuple[bool, List[Dict[str, Any]]]:
    """
    Strict check: every usedIngredient must be satisfiable by current inventory totals.
    Unsupported units (e.g., clove/pinch) => not satisfiable (filtered out).
    """
    used = recipe.get("usedIngredients") or []
    inv_keys = list(inv_totals.keys())
    problems: List[Dict[str, Any]] = []

    for u in used:
        name_raw = u.get("name") or u.get("original") or ""
        name = normalize_ingredient_name(name_raw)
        if not name:
            continue

        inv_key = find_inventory_key(name, inv_keys)
        if not inv_key:
            problems.append({"ingredient": name_raw, "reason": "not_in_inventory"})
            continue

        amount = float(u.get("amount") or 0.0)
        unit = normalize_unit(u.get("unit") or "ea")
        need_conv = to_base(amount, unit)
        if need_conv is None:
            problems.append({"ingredient": name_raw, "reason": "unit_not_supported", "unit": unit})
            continue

        need_kind, need_base = need_conv
        have_base = float(inv_totals.get(inv_key, {}).get("by_kind", {}).get(need_kind, 0.0))

        if have_base + 1e-9 < need_base:
            problems.append(
                {
                    "ingredient": name_raw,
                    "reason": "insufficient",
                    "inventory_key": inv_key,
                    "need_kind": need_kind,
                    "have_base": have_base,
                    "need_base": need_base,
                }
            )

    return (len(problems) == 0), problems


def enrich_findbyingredients_recipe(
    recipe: Dict[str, Any],
    inventory_index: Dict[str, Dict[str, Any]],
) -> Dict[str, Any]:
    used = recipe.get("usedIngredients") or []
    missed = recipe.get("missedIngredients") or []

    uses = []
    missing = []
    expiring_count = 0
    uses_expiring_soon = []

    for u in used:
        name_raw = u.get("name") or u.get("original") or ""
        name = _norm(name_raw)
        if not name:
            continue

        inv = find_inventory_match(name, inventory_index)
        dleft = days_left(inv.get("expiration_date")) if inv else None

        uses.append(u.get("name") or name_raw)

        # items expiring within a 3 day window
        if dleft is not None and 0 <= dleft <= 3:
            expiring_count += 1
            uses_expiring_soon.append(u.get("name") or name_raw)

    for m in missed:
        mname = m.get("name")
        if mname:
            missing.append(mname)

    used_count = len(uses)
    missed_count = len(missing)
    total_needed = used_count + missed_count

    # base Match (0.0 to 1.0), how much of this can i make?
    s_match = used_count / total_needed if total_needed > 0 else 0

    # expiring item, give it a flat 20% boost, add 10% for every additional expiring item.
    if expiring_count > 0:
        s_exp = 0.20 + (expiring_count * 0.10)
    else:
        s_exp = 0.0

    # 70% ingredient match
    raw_score = (s_match * 0.7) + s_exp
    final_score = min(round(raw_score * 100), 100)

    out = dict(recipe)
    out["kit_match"] = {
        "uses": uses,
        "missing": missing,
        "used_count": used_count,
        "missed_count": missed_count,
        "score": final_score,  # match %
        "uses_expiring_soon": uses_expiring_soon,
        "match_ratio": round(s_match, 2),
        "sustainability_ratio": round(s_exp, 2),
    }
    return out


def score_and_sort_findbyingredients(
    recipes: List[Dict[str, Any]],
    inventory_items: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    idx = build_inventory_index(inventory_items)
    enriched = [enrich_findbyingredients_recipe(r, idx) for r in recipes]
    enriched.sort(key=lambda r: r.get("kit_match", {}).get("score", 0.0), reverse=True)
    return enriched
