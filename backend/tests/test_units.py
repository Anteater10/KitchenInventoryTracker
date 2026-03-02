"""Tests for backend/app/utils/units.py — normalize_unit() and to_base()."""

from typing import Optional, Tuple

import pytest

from app.utils.units import normalize_unit, to_base


# ---------------------------------------------------------------------------
# normalize_unit() — alias coverage
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "input_unit, expected",
    [
        # --- oz aliases ---
        ("ounce", "oz"),
        ("ounces", "oz"),
        ("oz", "oz"),
        # --- lb aliases ---
        ("pound", "lb"),
        ("pounds", "lb"),
        ("lb", "lb"),
        # --- liter aliases ---
        ("liter", "l"),
        ("liters", "l"),
        ("l", "l"),
        # --- ml aliases ---
        ("milliliter", "ml"),
        ("milliliters", "ml"),
        ("ml", "ml"),
        ("mL", "ml"),  # mixed-case normalisation via .lower()
        # --- g aliases ---
        ("gram", "g"),
        ("grams", "g"),
        ("g", "g"),
        # --- kg aliases ---
        ("kilogram", "kg"),
        ("kilograms", "kg"),
        ("kg", "kg"),
        # --- fl_oz aliases ---
        ("fl_ounce", "fl_oz"),
        ("fl_ounces", "fl_oz"),
        ("fluid_ounce", "fl_oz"),
        ("fluid_ounces", "fl_oz"),
        ("fl_oz", "fl_oz"),
        # --- tsp aliases ---
        ("teaspoon", "tsp"),
        ("teaspoons", "tsp"),
        ("tsp", "tsp"),
        # --- tbsp aliases ---
        ("tablespoon", "tbsp"),
        ("tablespoons", "tbsp"),
        ("tbsp", "tbsp"),
        # --- cup aliases ---
        ("cups", "cup"),
        ("cup", "cup"),
        # --- ea aliases ---
        ("each", "ea"),
        ("item", "ea"),
        ("items", "ea"),
        ("ea", "ea"),
        # empty string -> ea (Spoonacular count-like)
        ("", "ea"),
        # --- unknown unit passes through ---
        ("banana", "banana"),
        ("pinch", "pinch"),
        # --- whitespace is stripped and normalised ---
        ("  oz  ", "oz"),
        # --- internal spaces become underscores, enabling fl_oz lookup ---
        ("fluid ounce", "fl_oz"),
        ("fluid ounces", "fl_oz"),
    ],
)
def test_normalize_unit(input_unit: str, expected: str) -> None:
    assert normalize_unit(input_unit) == expected


def test_normalize_unit_none_returns_ea() -> None:
    """None input should be treated as empty string -> 'ea'."""
    assert normalize_unit(None) == "ea"


def test_normalize_unit_preserves_unknown_with_leading_trailing_spaces() -> None:
    """Unknown units still have whitespace stripped."""
    assert normalize_unit("  pinch  ") == "pinch"


# ---------------------------------------------------------------------------
# to_base() — conversion math
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "amount, unit, expected_kind, expected_approx",
    [
        # --- mass ---
        (1.0, "g", "mass", 1.0),
        (1.0, "kg", "mass", 1000.0),
        (1.0, "oz", "mass", 28.349523125),
        (1.0, "lb", "mass", 453.59237),
        # alias that goes through normalize_unit first
        (2.0, "ounce", "mass", 2 * 28.349523125),
        (0.5, "pound", "mass", 0.5 * 453.59237),
        (1.0, "gram", "mass", 1.0),
        (1.0, "kilogram", "mass", 1000.0),
        # --- volume ---
        (1.0, "ml", "vol", 1.0),
        (1.0, "l", "vol", 1000.0),
        (1.0, "fl_oz", "vol", 29.5735295625),
        (1.0, "tsp", "vol", 4.92892159375),
        (1.0, "tbsp", "vol", 14.78676478125),
        (1.0, "cup", "vol", 236.5882365),
        # alias round-trip
        (1.0, "milliliter", "vol", 1.0),
        (1.0, "liter", "vol", 1000.0),
        (1.0, "teaspoon", "vol", 4.92892159375),
        (1.0, "tablespoon", "vol", 14.78676478125),
        (1.0, "cups", "vol", 236.5882365),
        # --- each ---
        (3.0, "ea", "each", 3.0),
        (5.0, "each", "each", 5.0),
        (2.0, "item", "each", 2.0),
        (4.0, "items", "each", 4.0),
    ],
)
def test_to_base_known_units(
    amount: float,
    unit: str,
    expected_kind: str,
    expected_approx: float,
) -> None:
    result = to_base(amount, unit)
    assert result is not None, f"to_base({amount!r}, {unit!r}) returned None"
    kind, value = result
    assert kind == expected_kind
    assert value == pytest.approx(expected_approx, rel=1e-6)


def test_to_base_unknown_unit_returns_none() -> None:
    """Units not in the table should return None."""
    assert to_base(1.0, "banana") is None
    assert to_base(1.0, "pinch") is None
    assert to_base(1.0, "handful") is None


def test_to_base_zero_amount() -> None:
    """Zero amount with a valid unit should return (kind, 0.0)."""
    result = to_base(0.0, "oz")
    assert result is not None
    kind, value = result
    assert kind == "mass"
    assert value == pytest.approx(0.0)


def test_to_base_large_amount() -> None:
    """Large amounts should scale linearly."""
    result = to_base(100.0, "kg")
    assert result is not None
    kind, value = result
    assert kind == "mass"
    assert value == pytest.approx(100_000.0)


def test_to_base_fractional_amount() -> None:
    """Fractional amounts should work."""
    result = to_base(0.25, "cup")
    assert result is not None
    kind, value = result
    assert kind == "vol"
    assert value == pytest.approx(0.25 * 236.5882365, rel=1e-6)


def test_to_base_normalises_alias_before_lookup() -> None:
    """to_base internally calls normalize_unit, so aliases should resolve."""
    r_oz = to_base(1.0, "oz")
    r_ounce = to_base(1.0, "ounce")
    assert r_oz == r_ounce


def test_to_base_none_unit_treated_as_ea() -> None:
    """Passing None as unit: normalize_unit maps it to 'ea'."""
    result = to_base(3.0, None)
    assert result is not None
    kind, value = result
    assert kind == "each"
    assert value == pytest.approx(3.0)
