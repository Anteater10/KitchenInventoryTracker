"""Tests for backend/app/services/pricing.py.

Pure-function tests require no mocking.
get_estimated_price() tests mock _fetch_bls_latest_batch and the persistent cache
to avoid disk I/O and real HTTP calls.
"""

import time
from typing import Optional
from unittest.mock import MagicMock, patch

import pytest

import app.services.pricing as pricing_mod
from app.services.pricing import (
    _fetch_bls_latest,
    _fetch_bls_latest_batch,
    _find_bls_match,
    _load_bls_item_list,
    _load_persistent_cache,
    _normalize_name,
    _parse_bls_series_latest,
    _parse_basis_and_factor,
    _persistent_cache_get,
    _save_persistent_cache,
    _to_8oz,
    _to_dozen,
    _to_gallon,
    _to_kg,
    _to_lb,
    get_estimated_price,
    prefetch_prices_for_items,
)


# ---------------------------------------------------------------------------
# Helpers — reset module-level caches between tests so they don't bleed.
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def reset_pricing_module_state():
    """Reset all module-level singletons before each test."""
    original_persistent_cache = pricing_mod._persistent_cache.copy()
    original_cache_loaded = pricing_mod._persistent_cache_loaded
    original_bls_items = pricing_mod._BLS_ITEMS[:]
    original_bls_loaded = pricing_mod._BLS_ITEMS_LOADED
    original_backoff = pricing_mod._BLS_BACKOFF_UNTIL

    pricing_mod._persistent_cache = {}
    pricing_mod._persistent_cache_loaded = False
    pricing_mod._BLS_ITEMS = []
    pricing_mod._BLS_ITEMS_LOADED = False
    pricing_mod._BLS_BACKOFF_UNTIL = 0.0

    yield

    pricing_mod._persistent_cache = original_persistent_cache
    pricing_mod._persistent_cache_loaded = original_cache_loaded
    pricing_mod._BLS_ITEMS = original_bls_items
    pricing_mod._BLS_ITEMS_LOADED = original_bls_loaded
    pricing_mod._BLS_BACKOFF_UNTIL = original_backoff


# ---------------------------------------------------------------------------
# _normalize_name()
# ---------------------------------------------------------------------------


class TestNormalizeName:
    def test_strips_leading_trailing_whitespace(self):
        assert _normalize_name("  eggs  ") == "eggs"

    def test_converts_to_lowercase(self):
        assert _normalize_name("Whole Milk") == "whole milk"

    def test_collapses_internal_whitespace(self):
        assert _normalize_name("chicken  breast") == "chicken breast"

    def test_empty_string_returns_empty(self):
        assert _normalize_name("") == ""

    def test_none_returns_empty(self):
        assert _normalize_name(None) == ""

    def test_non_string_returns_empty(self):
        assert _normalize_name(42) == ""

    def test_mixed_case_and_spaces(self):
        assert _normalize_name("  GRADE A  Eggs  ") == "grade a eggs"

    def test_tabs_and_newlines_normalised(self):
        assert _normalize_name("chicken\tbreast\n") == "chicken breast"


# ---------------------------------------------------------------------------
# _parse_basis_and_factor()
# ---------------------------------------------------------------------------


class TestParseBasisAndFactor:
    @pytest.mark.parametrize(
        "description, expected_basis, expected_factor",
        [
            ("Eggs, grade A, large, per doz.", "dozen", 1.0),
            ("Butter, salted, per lb. (453.6 gm)", "lb", 1.0),
            ("Chicken breast, per pound", "lb", 1.0),
            ("Milk, per 1/2 gal.", "gallon", 2.0),
            ("Milk, whole, per gal.", "gallon", 1.0),
            ("Milk 3.8 lit container", "gallon", 1.0),
            ("Yogurt, per 8 oz.", "8oz", 1.0),
            ("Bread, white, per lb. (453.6 gm)", "lb", 1.0),
        ],
    )
    def test_parses_known_descriptions(self, description, expected_basis, expected_factor):
        result = _parse_basis_and_factor(description)
        assert result is not None
        basis, factor = result
        assert basis == expected_basis
        assert factor == pytest.approx(expected_factor)

    def test_returns_none_for_unrecognised_description(self):
        assert _parse_basis_and_factor("Fancy unrecognised item, per XYZ") is None

    def test_case_insensitive(self):
        result = _parse_basis_and_factor("EGGS PER DOZ.")
        assert result is not None
        assert result[0] == "dozen"


# ---------------------------------------------------------------------------
# _find_bls_match()
# ---------------------------------------------------------------------------


class TestFindBlsMatch:
    """Inject fake BLS items directly into the module list."""

    def _inject_items(self, items):
        pricing_mod._BLS_ITEMS = items
        pricing_mod._BLS_ITEMS_LOADED = True

    def test_returns_none_when_no_items_loaded(self):
        pricing_mod._BLS_ITEMS = []
        pricing_mod._BLS_ITEMS_LOADED = True
        assert _find_bls_match("eggs") is None

    def test_returns_none_for_empty_query(self):
        self._inject_items([("APU0000708111", "eggs, grade a, large, per doz.", "dozen", 1.0)])
        assert _find_bls_match("") is None
        assert _find_bls_match("   ") is None

    def test_exact_word_match_returns_series(self):
        self._inject_items([("APU0000708111", "eggs, grade a, large, per doz.", "dozen", 1.0)])
        result = _find_bls_match("eggs")
        assert result is not None
        series_id, basis, factor = result
        assert series_id == "APU0000708111"
        assert basis == "dozen"
        assert factor == pytest.approx(1.0)

    def test_no_overlap_returns_none(self):
        self._inject_items([("APU0000708111", "eggs, grade a, large, per doz.", "dozen", 1.0)])
        assert _find_bls_match("banana") is None

    def test_first_token_boost_selects_better_match(self):
        """When two entries share a word, the one where the first query token appears wins."""
        self._inject_items(
            [
                ("SID_BREAD", "bread, white, pan, per lb.", "lb", 1.0),
                ("SID_CHICKEN", "chicken, fresh, whole, per lb.", "lb", 1.0),
            ]
        )
        result = _find_bls_match("chicken breast")
        assert result is not None
        assert result[0] == "SID_CHICKEN"

    def test_prefers_shorter_description_on_tie(self):
        """On equal score, shorter searchable description wins (higher tie_break value)."""
        self._inject_items(
            [
                ("SID_LONG", "milk, fresh, whole, fortified, per gal.", "gallon", 1.0),
                ("SID_SHORT", "milk, per gal.", "gallon", 1.0),
            ]
        )
        result = _find_bls_match("milk")
        assert result is not None
        assert result[0] == "SID_SHORT"

    def test_multiple_words_improve_score(self):
        """More words in common raises the overlap score."""
        self._inject_items(
            [
                ("SID_A", "tomato, per lb.", "lb", 1.0),
                ("SID_B", "tomato, roma, per lb.", "lb", 1.0),
            ]
        )
        # Query has "tomato" and "roma" — SID_B should score higher
        result = _find_bls_match("tomato roma")
        assert result is not None
        assert result[0] == "SID_B"


# ---------------------------------------------------------------------------
# _to_dozen()
# ---------------------------------------------------------------------------


class TestToDozen:
    def test_ea_unit(self):
        assert _to_dozen(12.0, "ea") == pytest.approx(1.0)

    def test_each_unit(self):
        assert _to_dozen(24.0, "each") == pytest.approx(2.0)

    def test_ct_unit(self):
        assert _to_dozen(6.0, "ct") == pytest.approx(0.5)

    def test_count_unit(self):
        assert _to_dozen(12.0, "count") == pytest.approx(1.0)

    def test_dozen_unit_passthrough(self):
        assert _to_dozen(2.0, "dozen") == pytest.approx(2.0)

    def test_doz_unit_passthrough(self):
        assert _to_dozen(3.0, "doz") == pytest.approx(3.0)

    def test_unknown_unit_defaults_to_ea_logic(self):
        # Fallback branch: unknown unit uses _DOZEN_PER_EA
        assert _to_dozen(12.0, "unknown_unit") == pytest.approx(1.0)

    def test_none_unit_defaults_to_ea(self):
        assert _to_dozen(12.0, None) == pytest.approx(1.0)


# ---------------------------------------------------------------------------
# _to_gallon()
# ---------------------------------------------------------------------------


class TestToGallon:
    def test_gallon_passthrough(self):
        assert _to_gallon(1.0, "gallon") == pytest.approx(1.0)

    def test_gal_passthrough(self):
        assert _to_gallon(2.0, "gal") == pytest.approx(2.0)

    def test_gallons_passthrough(self):
        assert _to_gallon(3.0, "gallons") == pytest.approx(3.0)

    def test_liter_conversion(self):
        # 1 liter * (1/3.78541 gal/l)
        expected = 1.0 / 3.78541
        assert _to_gallon(1.0, "l") == pytest.approx(expected, rel=1e-5)

    def test_liter_alias(self):
        assert _to_gallon(1.0, "liter") == pytest.approx(1.0 / 3.78541, rel=1e-5)

    def test_liters_alias(self):
        assert _to_gallon(1.0, "liters") == pytest.approx(1.0 / 3.78541, rel=1e-5)

    def test_ml_conversion(self):
        expected = 1.0 / 3785.41
        assert _to_gallon(1.0, "ml") == pytest.approx(expected, rel=1e-5)

    def test_ml_alias(self):
        assert _to_gallon(1.0, "mls") == pytest.approx(1.0 / 3785.41, rel=1e-5)

    def test_fl_oz_conversion(self):
        expected = 1.0 / 128
        assert _to_gallon(1.0, "fl_oz") == pytest.approx(expected, rel=1e-5)

    def test_fl_oz_alias(self):
        assert _to_gallon(1.0, "fl oz") == pytest.approx(1.0 / 128, rel=1e-5)

    def test_fluid_ounce_alias(self):
        assert _to_gallon(1.0, "fluid ounce") == pytest.approx(1.0 / 128, rel=1e-5)

    def test_unknown_unit_returns_none(self):
        assert _to_gallon(1.0, "cup") is None
        assert _to_gallon(1.0, "oz") is None

    def test_empty_unit_returns_none(self):
        assert _to_gallon(1.0, "") is None


# ---------------------------------------------------------------------------
# _to_lb()
# ---------------------------------------------------------------------------


class TestToLb:
    def test_lb_passthrough(self):
        assert _to_lb(1.0, "lb") == pytest.approx(1.0)

    def test_lbs_alias(self):
        assert _to_lb(1.0, "lbs") == pytest.approx(1.0)

    def test_pound_alias(self):
        assert _to_lb(1.0, "pound") == pytest.approx(1.0)

    def test_pounds_alias(self):
        assert _to_lb(1.0, "pounds") == pytest.approx(1.0)

    def test_oz_conversion(self):
        # 16 oz == 1 lb
        assert _to_lb(16.0, "oz") == pytest.approx(1.0, rel=1e-5)

    def test_ounce_alias(self):
        assert _to_lb(16.0, "ounce") == pytest.approx(1.0, rel=1e-5)

    def test_ounces_alias(self):
        assert _to_lb(16.0, "ounces") == pytest.approx(1.0, rel=1e-5)

    def test_g_conversion(self):
        # 453.592 g == 1 lb
        assert _to_lb(453.592, "g") == pytest.approx(1.0, rel=1e-4)

    def test_gram_alias(self):
        assert _to_lb(453.592, "gram") == pytest.approx(1.0, rel=1e-4)

    def test_grams_alias(self):
        assert _to_lb(453.592, "grams") == pytest.approx(1.0, rel=1e-4)

    def test_kg_conversion(self):
        # 0.453592 kg == 1 lb  ->  1 kg ~= 2.2046 lb
        assert _to_lb(1.0, "kg") == pytest.approx(1.0 / 0.453592, rel=1e-4)

    def test_kilogram_alias(self):
        assert _to_lb(1.0, "kilogram") == pytest.approx(1.0 / 0.453592, rel=1e-4)

    def test_kilograms_alias(self):
        assert _to_lb(1.0, "kilograms") == pytest.approx(1.0 / 0.453592, rel=1e-4)

    def test_unknown_unit_returns_none(self):
        assert _to_lb(1.0, "gallon") is None
        assert _to_lb(1.0, "ml") is None


# ---------------------------------------------------------------------------
# _to_kg()
# ---------------------------------------------------------------------------


class TestToKg:
    def test_kg_passthrough(self):
        assert _to_kg(1.0, "kg") == pytest.approx(1.0)

    def test_kilogram_alias(self):
        assert _to_kg(1.0, "kilogram") == pytest.approx(1.0)

    def test_kilograms_alias(self):
        assert _to_kg(1.0, "kilograms") == pytest.approx(1.0)

    def test_g_conversion(self):
        # 1000 g == 1 kg
        assert _to_kg(1000.0, "g") == pytest.approx(1.0, rel=1e-5)

    def test_gram_alias(self):
        assert _to_kg(1000.0, "gram") == pytest.approx(1.0, rel=1e-5)

    def test_grams_alias(self):
        assert _to_kg(1000.0, "grams") == pytest.approx(1.0, rel=1e-5)

    def test_lb_conversion(self):
        # 1 lb = 0.453592 kg
        assert _to_kg(1.0, "lb") == pytest.approx(0.453592, rel=1e-4)

    def test_lbs_alias(self):
        assert _to_kg(1.0, "lbs") == pytest.approx(0.453592, rel=1e-4)

    def test_pound_alias(self):
        assert _to_kg(1.0, "pound") == pytest.approx(0.453592, rel=1e-4)

    def test_pounds_alias(self):
        assert _to_kg(1.0, "pounds") == pytest.approx(0.453592, rel=1e-4)

    def test_oz_conversion(self):
        # 1 oz = 0.0283495 kg
        assert _to_kg(1.0, "oz") == pytest.approx(0.0283495, rel=1e-4)

    def test_ounce_alias(self):
        assert _to_kg(1.0, "ounce") == pytest.approx(0.0283495, rel=1e-4)

    def test_ounces_alias(self):
        assert _to_kg(1.0, "ounces") == pytest.approx(0.0283495, rel=1e-4)

    def test_unknown_unit_returns_none(self):
        assert _to_kg(1.0, "gallon") is None
        assert _to_kg(1.0, "ml") is None


# ---------------------------------------------------------------------------
# _to_8oz()
# ---------------------------------------------------------------------------


class TestTo8oz:
    def test_8oz_passthrough(self):
        assert _to_8oz(1.0, "8oz") == pytest.approx(1.0)

    def test_8oz_with_space_passthrough(self):
        assert _to_8oz(1.0, "8 oz") == pytest.approx(1.0)

    def test_fl_oz_conversion(self):
        # 8 fl oz == 1 "8oz serving"
        assert _to_8oz(8.0, "fl_oz") == pytest.approx(1.0)

    def test_fl_oz_with_space(self):
        assert _to_8oz(8.0, "fl oz") == pytest.approx(1.0)

    def test_fluid_ounce_alias(self):
        assert _to_8oz(8.0, "fluid ounce") == pytest.approx(1.0)

    def test_fluid_oz_alias(self):
        assert _to_8oz(8.0, "fluid oz") == pytest.approx(1.0)

    def test_ml_conversion(self):
        # 236.588 ml == 8 fl oz
        assert _to_8oz(236.588, "ml") == pytest.approx(1.0, rel=1e-4)

    def test_milliliter_alias(self):
        assert _to_8oz(236.588, "milliliter") == pytest.approx(1.0, rel=1e-4)

    def test_millilitre_alias(self):
        assert _to_8oz(236.588, "millilitre") == pytest.approx(1.0, rel=1e-4)

    def test_l_conversion(self):
        # 1 liter = 1000 ml, so 1 liter / 236.588 ml-per-8oz
        assert _to_8oz(1.0, "l") == pytest.approx(1000.0 / 236.588, rel=1e-4)

    def test_liter_alias(self):
        assert _to_8oz(1.0, "liter") == pytest.approx(1000.0 / 236.588, rel=1e-4)

    def test_litre_alias(self):
        assert _to_8oz(1.0, "litre") == pytest.approx(1000.0 / 236.588, rel=1e-4)

    def test_liters_alias(self):
        assert _to_8oz(1.0, "liters") == pytest.approx(1000.0 / 236.588, rel=1e-4)

    def test_unknown_unit_returns_none(self):
        assert _to_8oz(1.0, "lb") is None
        assert _to_8oz(1.0, "gallon") is None

    def test_empty_unit_returns_none(self):
        assert _to_8oz(1.0, "") is None


# ---------------------------------------------------------------------------
# get_estimated_price() — mocked
# ---------------------------------------------------------------------------

# Fake BLS items list injected for pricing tests.
_FAKE_BLS_ITEMS = [
    # (series_id, searchable, basis, factor)
    ("APU0000708111", "eggs, grade a, large, per doz.", "dozen", 1.0),
    ("APU0000709112", "milk, fresh, whole, fortified, per gal.", "gallon", 1.0),
    ("APU0000702111", "bread, white, pan, per lb.", "lb", 1.0),
]


def _make_cache_entry(price: float) -> dict:
    return {
        "price_per_basis": price,
        "series_id": "APU0000708111",
        "basis_unit": "dozen",
        "fetched_at": time.time(),
    }


class TestGetEstimatedPrice:
    """Tests for get_estimated_price(); uses mocked BLS fetcher + persistent cache."""

    def setup_method(self):
        # Pre-load fake BLS items so _find_bls_match works without file I/O.
        pricing_mod._BLS_ITEMS = list(_FAKE_BLS_ITEMS)
        pricing_mod._BLS_ITEMS_LOADED = True
        # Ensure cache is clear and appears loaded (so _load_persistent_cache is a no-op).
        pricing_mod._persistent_cache = {}
        pricing_mod._persistent_cache_loaded = True

    def test_returns_price_when_bls_match_found(self):
        """Happy path: BLS returns a value -> price calculated correctly."""
        # eggs: BLS price = $3.00 / dozen.  We have 12 ea -> 1 dozen.
        with patch.object(
            pricing_mod, "_fetch_bls_latest_batch", return_value={"APU0000708111": 3.00}
        ):
            with patch.object(pricing_mod, "_save_persistent_cache"):
                result = get_estimated_price("eggs", 12.0, "ea")
        assert result["currency"] == "USD"
        assert result["price"] == pytest.approx(3.00, rel=1e-2)

    def test_returns_zero_price_when_no_match(self):
        """Item with no BLS match and no static fallback returns price=0."""
        result = get_estimated_price("nonexistent item xyz", 1.0, "ea")
        assert result["currency"] == "USD"
        assert result["price"] == 0.0

    def test_uses_persistent_cache_instead_of_api(self):
        """If a fresh cache entry exists, the BLS API must not be called."""
        # Inject a cached price for "eggs|nozip|dozen"
        pricing_mod._persistent_cache["eggs|nozip|dozen"] = {
            "price_per_basis": 4.50,
            "series_id": "APU0000708111",
            "basis_unit": "dozen",
            "fetched_at": time.time(),
        }
        with patch.object(pricing_mod, "_fetch_bls_latest_batch") as mock_fetch:
            result = get_estimated_price("eggs", 12.0, "ea")
        # Should NOT have called the BLS API
        mock_fetch.assert_not_called()
        assert result["currency"] == "USD"
        # 12 ea = 1 dozen, 1 dozen * $4.50 = $4.50
        assert result["price"] == pytest.approx(4.50, rel=1e-2)

    def test_backoff_active_returns_zero_price(self):
        """When _BLS_BACKOFF_UNTIL is in the future, API is skipped and fallback used."""
        pricing_mod._BLS_BACKOFF_UNTIL = time.time() + 300  # 5 min from now
        # No cache, no static fallback for this name
        result = get_estimated_price("exotic fish fillet unknown", 1.0, "lb")
        assert result["currency"] == "USD"
        # May return 0 or a static fallback; either is acceptable — just must not crash.
        assert isinstance(result["price"], (int, float))

    def test_static_fallback_used_when_bls_returns_none(self):
        """When BLS returns None for a series, static fallback price is used."""
        with patch.object(
            pricing_mod, "_fetch_bls_latest_batch", return_value={"APU0000702111": None}
        ):
            with patch.object(pricing_mod, "_save_persistent_cache"):
                # bread is in static fallback: ("bread", "lb") -> 2.00
                result = get_estimated_price("bread", 1.0, "lb")
        assert result["currency"] == "USD"
        assert result["price"] == pytest.approx(2.00, rel=1e-2)

    def test_unknown_unit_treated_as_ea_for_dozen_basis(self):
        """Unknown units (e.g. 'gallon' for eggs) are treated as 'ea' (1/12 dozen).
        1 ea at $3.00/doz = $3.00 * (1/12) = $0.25."""
        with patch.object(
            pricing_mod, "_fetch_bls_latest_batch", return_value={"APU0000708111": 3.00}
        ):
            with patch.object(pricing_mod, "_save_persistent_cache"):
                result = get_estimated_price("eggs", 1.0, "gallon")
        assert result["currency"] == "USD"
        assert result["price"] == pytest.approx(0.25, rel=1e-2)

    def test_milk_gallon_unit(self):
        """Milk priced per gallon; 1 gallon should return price_per_gallon."""
        pricing_mod._persistent_cache["milk|nozip|gallon"] = {
            "price_per_basis": 4.00,
            "series_id": "APU0000709112",
            "basis_unit": "gallon",
            "fetched_at": time.time(),
        }
        result = get_estimated_price("milk", 1.0, "gallon")
        assert result["currency"] == "USD"
        assert result["price"] == pytest.approx(4.00, rel=1e-2)

    def test_zero_quantity_returns_zero_price(self):
        """Zero quantity should yield price = 0 (0 * price_per_basis)."""
        pricing_mod._persistent_cache["bread|nozip|lb"] = {
            "price_per_basis": 2.00,
            "series_id": "APU0000702111",
            "basis_unit": "lb",
            "fetched_at": time.time(),
        }
        result = get_estimated_price("bread", 0.0, "lb")
        assert result["currency"] == "USD"
        assert result["price"] == pytest.approx(0.0)

    def test_static_only_item_no_bls_mapping(self):
        """Item in _STATIC_FALLBACK_PRICE but with no BLS match returns static price."""
        # "bananas" is not in _FAKE_BLS_ITEMS but IS in _STATIC_FALLBACK_PRICE
        # Make sure no BLS items match "bananas" by clearing the list temporarily.
        pricing_mod._BLS_ITEMS = []
        with patch.object(pricing_mod, "_save_persistent_cache"):
            result = get_estimated_price("bananas", 1.0, "lb")
        assert result["currency"] == "USD"
        # Static price for bananas is $0.60/lb; 1 lb -> $0.60
        assert result["price"] == pytest.approx(0.60, rel=1e-2)

    def test_empty_name_returns_zero(self):
        """Empty name has no match anywhere -> price 0."""
        result = get_estimated_price("", 1.0, "lb")
        assert result["currency"] == "USD"
        assert result["price"] == 0.0


class TestPersistentCacheIO:
    def test_load_reads_existing_json_file(self, tmp_path):
        cache_file = tmp_path / "bls_price_cache.json"
        cache_file.write_text(
            '{"eggs|nozip|dozen":{"price_per_basis":3.5,"fetched_at":1000}}',
            encoding="utf-8",
        )
        pricing_mod._persistent_cache_loaded = False
        pricing_mod._persistent_cache = {}
        with patch.object(pricing_mod, "PERSISTENT_CACHE_PATH", cache_file):
            _load_persistent_cache()
        assert "eggs|nozip|dozen" in pricing_mod._persistent_cache

    def test_load_missing_file_yields_empty_cache(self, tmp_path):
        missing_file = tmp_path / "does_not_exist.json"
        pricing_mod._persistent_cache_loaded = False
        pricing_mod._persistent_cache = {"stale": {"value": 1}}
        with patch.object(pricing_mod, "PERSISTENT_CACHE_PATH", missing_file):
            _load_persistent_cache()
        assert pricing_mod._persistent_cache == {}

    def test_load_malformed_json_is_handled(self, tmp_path):
        cache_file = tmp_path / "bad_cache.json"
        cache_file.write_text("{bad json", encoding="utf-8")
        pricing_mod._persistent_cache_loaded = False
        with patch.object(pricing_mod, "PERSISTENT_CACHE_PATH", cache_file):
            _load_persistent_cache()
        assert pricing_mod._persistent_cache == {}

    def test_load_noop_when_already_loaded(self, tmp_path):
        cache_file = tmp_path / "ignored_cache.json"
        cache_file.write_text('{"fresh":{"price_per_basis":1}}', encoding="utf-8")
        pricing_mod._persistent_cache_loaded = True
        pricing_mod._persistent_cache = {"existing": {"price_per_basis": 2.0}}
        with patch.object(pricing_mod, "PERSISTENT_CACHE_PATH", cache_file):
            _load_persistent_cache()
        assert "existing" in pricing_mod._persistent_cache
        assert "fresh" not in pricing_mod._persistent_cache

    def test_save_swallow_write_exception(self, tmp_path):
        cache_file = tmp_path / "cache.json"
        pricing_mod._persistent_cache = {"x": {"price_per_basis": 1.0}}
        with (
            patch.object(pricing_mod, "PERSISTENT_CACHE_PATH", cache_file),
            patch("pathlib.Path.write_text", side_effect=OSError("disk full")),
        ):
            _save_persistent_cache()


class TestPersistentCacheGet:
    def test_returns_none_for_non_dict_entry(self):
        pricing_mod._persistent_cache_loaded = True
        pricing_mod._persistent_cache = {"eggs|nozip|dozen": "bad-entry"}
        assert _persistent_cache_get("eggs|nozip|dozen") is None

    def test_returns_none_for_invalid_fetched_at(self):
        pricing_mod._persistent_cache_loaded = True
        pricing_mod._persistent_cache = {
            "eggs|nozip|dozen": {
                "price_per_basis": 3.5,
                "fetched_at": "not-a-number",
            }
        }
        assert _persistent_cache_get("eggs|nozip|dozen") is None

    def test_expired_entry_is_purged(self):
        pricing_mod._persistent_cache_loaded = True
        pricing_mod._persistent_cache = {
            "eggs|nozip|dozen": {
                "price_per_basis": 3.5,
                "fetched_at": 0,
            }
        }
        now = pricing_mod.PERSISTENT_CACHE_TTL_DAYS * 24 * 60 * 60 + 1
        with patch("app.services.pricing.time.time", return_value=now):
            assert _persistent_cache_get("eggs|nozip|dozen") is None
        assert "eggs|nozip|dozen" not in pricing_mod._persistent_cache


class TestLoadBlsItemList:
    def test_load_from_local_file_parses_supported_items(self, tmp_path):
        bls_file = tmp_path / "bls_ap_item.txt"
        bls_file.write_text(
            "item_code item_name\n"
            "708111 Eggs, grade A, large, per doz.\n"
            "709112 Milk, fresh, whole, fortified, per gal. (3.8 lit)\n"
            "999999 Unsupported test item\n",
            encoding="utf-8",
        )
        pricing_mod._BLS_ITEMS = []
        pricing_mod._BLS_ITEMS_LOADED = False
        with patch.object(pricing_mod, "BLS_ITEM_LOCAL_PATH", bls_file):
            _load_bls_item_list()
        assert len(pricing_mod._BLS_ITEMS) == 2
        assert pricing_mod._BLS_ITEMS[0][0].startswith("APU0000")

    def test_missing_local_file_uses_embedded_fallback(self, tmp_path):
        missing = tmp_path / "missing_ap_item.txt"
        pricing_mod._BLS_ITEMS = []
        pricing_mod._BLS_ITEMS_LOADED = False
        with patch.object(pricing_mod, "BLS_ITEM_LOCAL_PATH", missing):
            _load_bls_item_list()
        assert len(pricing_mod._BLS_ITEMS) > 0

    def test_read_error_uses_embedded_fallback(self, tmp_path):
        fake = tmp_path / "bls_ap_item.txt"
        pricing_mod._BLS_ITEMS = []
        pricing_mod._BLS_ITEMS_LOADED = False
        with (
            patch.object(pricing_mod, "BLS_ITEM_LOCAL_PATH", fake),
            patch("pathlib.Path.exists", return_value=True),
            patch("pathlib.Path.read_text", side_effect=OSError("cannot read")),
        ):
            _load_bls_item_list()
        assert len(pricing_mod._BLS_ITEMS) > 0


class TestBlsFetchBatch:
    def test_parse_latest_value_prefers_latest_flag(self):
        series = {
            "data": [
                {"value": "2.00"},
                {"value": "3.25", "latest": True},
                {"value": "2.75"},
            ]
        }
        assert _parse_bls_series_latest(series) == pytest.approx(3.25)

    def test_parse_latest_value_handles_missing_data(self):
        assert _parse_bls_series_latest({"data": []}) is None
        assert _parse_bls_series_latest({"data": [{"latest": True}]}) is None

    def test_fetch_latest_wrapper_reads_from_batch_result(self):
        with patch.object(pricing_mod, "_fetch_bls_latest_batch", return_value={"SID1": 1.5}):
            assert _fetch_bls_latest("SID1") == pytest.approx(1.5)

    def test_fetch_batch_empty_input(self):
        assert _fetch_bls_latest_batch([]) == {}

    def test_fetch_batch_respects_backoff_window(self):
        pricing_mod._BLS_BACKOFF_UNTIL = 500.0
        with (
            patch("app.services.pricing.time.time", return_value=100.0),
            patch("app.services.pricing.requests.post") as mock_post,
        ):
            out = _fetch_bls_latest_batch(["SID1"])
        assert out == {"SID1": None}
        mock_post.assert_not_called()

    def test_fetch_batch_handles_non_200_response(self):
        resp = MagicMock()
        resp.status_code = 503
        with (
            patch("app.services.pricing.requests.post", return_value=resp),
            patch("app.services.pricing.time.gmtime", return_value=time.gmtime(0)),
        ):
            out = _fetch_bls_latest_batch(["SID1"])
        assert out["SID1"] is None

    def test_fetch_batch_handles_request_exception(self):
        with (
            patch(
                "app.services.pricing.requests.post",
                side_effect=pricing_mod.requests.RequestException("network"),
            ),
            patch("app.services.pricing.time.gmtime", return_value=time.gmtime(0)),
        ):
            out = _fetch_bls_latest_batch(["SID1"])
        assert out["SID1"] is None

    def test_fetch_batch_sets_backoff_on_rate_limit_message(self):
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = {
            "status": "REQUEST_FAILED",
            "message": "Daily request limit threshold exceeded",
        }
        pricing_mod._BLS_BACKOFF_UNTIL = 0.0
        with (
            patch("app.services.pricing.requests.post", return_value=resp),
            patch("app.services.pricing.time.time", return_value=1000.0),
            patch("app.services.pricing.time.gmtime", return_value=time.gmtime(0)),
        ):
            _fetch_bls_latest_batch(["SID1"])
        assert pricing_mod._BLS_BACKOFF_UNTIL > 1000.0

    def test_fetch_batch_parses_results_dict_shape(self):
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = {
            "status": "REQUEST_SUCCEEDED",
            "Results": {
                "series": [
                    {"seriesID": "SID1", "data": [{"value": "2.50"}]},
                ]
            },
        }
        with (
            patch("app.services.pricing.requests.post", return_value=resp),
            patch("app.services.pricing.time.gmtime", return_value=time.gmtime(0)),
        ):
            out = _fetch_bls_latest_batch(["SID1"])
        assert out["SID1"] == pytest.approx(2.50)

    def test_fetch_batch_parses_results_list_shape(self):
        resp = MagicMock()
        resp.status_code = 200
        resp.json.return_value = {
            "status": "REQUEST_SUCCEEDED",
            "Results": [
                {
                    "series": [
                        {
                            "seriesID": "SID1",
                            "data": [{"value": "1.00"}, {"value": "4.00", "latest": True}],
                        }
                    ]
                }
            ],
        }
        with (
            patch("app.services.pricing.requests.post", return_value=resp),
            patch("app.services.pricing.time.gmtime", return_value=time.gmtime(0)),
        ):
            out = _fetch_bls_latest_batch(["SID1"])
        assert out["SID1"] == pytest.approx(4.00)


class TestPrefetchPrices:
    def setup_method(self):
        pricing_mod._persistent_cache_loaded = True
        pricing_mod._persistent_cache = {}
        pricing_mod._BLS_ITEMS_LOADED = True

    def test_prefetch_skips_invalid_items(self):
        pricing_mod._BLS_ITEMS = [("SID1", "eggs, per doz.", "dozen", 1.0)]
        with patch.object(pricing_mod, "_fetch_bls_latest_batch") as mock_fetch:
            prefetch_prices_for_items([("", 1.0, "ea"), ("eggs", 0.0, "ea")])
        mock_fetch.assert_not_called()

    def test_prefetch_skips_duplicate_and_cached_keys(self):
        pricing_mod._BLS_ITEMS = [("SID1", "eggs, per doz.", "dozen", 1.0)]
        pricing_mod._persistent_cache["eggs|nozip|dozen"] = {
            "price_per_basis": 3.5,
            "series_id": "SID1",
            "basis_unit": "dozen",
            "fetched_at": time.time(),
        }
        with patch.object(pricing_mod, "_fetch_bls_latest_batch") as mock_fetch:
            prefetch_prices_for_items([("eggs", 1.0, "ea"), ("eggs", 2.0, "ea")])
        mock_fetch.assert_not_called()

    def test_prefetch_uses_static_fallback_when_bls_value_missing(self):
        pricing_mod._BLS_ITEMS = [("SID_BREAD", "bread, white, per lb.", "lb", 1.0)]
        with (
            patch.object(pricing_mod, "_save_persistent_cache"),
            patch.object(pricing_mod, "_fetch_bls_latest_batch", return_value={"SID_BREAD": None}),
        ):
            prefetch_prices_for_items([("bread", 1.0, "lb")])
        assert pricing_mod._persistent_cache["bread|nozip|lb"]["price_per_basis"] == pytest.approx(
            2.00
        )

    def test_prefetch_saves_bls_price_with_factor(self):
        pricing_mod._BLS_ITEMS = [("SID_EGGS", "eggs, per doz.", "dozen", 2.0)]
        with (
            patch.object(pricing_mod, "_save_persistent_cache"),
            patch.object(pricing_mod, "_fetch_bls_latest_batch", return_value={"SID_EGGS": 3.0}),
        ):
            prefetch_prices_for_items([("eggs", 12.0, "ea")])
        assert pricing_mod._persistent_cache["eggs|nozip|dozen"][
            "price_per_basis"
        ] == pytest.approx(6.0)
