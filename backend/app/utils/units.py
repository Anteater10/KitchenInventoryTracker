# backend/app/utils/units.py
from __future__ import annotations
from typing import Optional, Tuple

# base units:
# - mass: grams
# - volume: milliliters
# - each: count
_UNIT_TABLE = {
    # mass
    "g": ("mass", 1.0),
    "kg": ("mass", 1000.0),
    "oz": ("mass", 28.349523125),
    "lb": ("mass", 453.59237),
    # volume
    "ml": ("vol", 1.0),
    "l": ("vol", 1000.0),
    "fl_oz": ("vol", 29.5735295625),
    "tsp": ("vol", 4.92892159375),
    "tbsp": ("vol", 14.78676478125),
    "cup": ("vol", 236.5882365),
    # each
    "ea": ("each", 1.0),
}


def normalize_unit(u: Optional[str]) -> str:
    u = (u or "").strip().lower().replace(" ", "_")

    # Spoonacular variants
    if u in ("ounce", "ounces"):
        return "oz"
    if u in ("pound", "pounds"):
        return "lb"
    if u in ("liter", "liters"):
        return "l"
    if u in ("milliliter", "milliliters"):
        return "ml"
    if u in ("gram", "grams"):
        return "g"
    if u in ("kilogram", "kilograms"):
        return "kg"
    if u in ("fl_ounce", "fl_ounces", "fluid_ounce", "fluid_ounces"):
        return "fl_oz"
    if u in ("teaspoon", "teaspoons"):
        return "tsp"
    if u in ("tablespoon", "tablespoons"):
        return "tbsp"
    if u in ("cups",):
        return "cup"
    if u in ("each", "item", "items", "piece", "pieces", "clove", "cloves", ""):
        # Spoonacular sometimes returns empty unit for count-like ingredients
        return "ea"

    return u


def to_base(amount: float, unit: str) -> Optional[Tuple[str, float]]:
    """
    Convert to (kind, base_amount). Returns None if unit unsupported.
    """
    unit = normalize_unit(unit)
    info = _UNIT_TABLE.get(unit)
    if not info:
        return None
    kind, mult = info
    return kind, float(amount) * mult
