"""Tests for backend/app/services/categories.py — pure functions and Supabase-backed logic."""

from unittest.mock import MagicMock, patch

import pytest

from app.services.categories import (
    normalize_category_name,
    is_uncategorized_name,
    is_default_category_name,
    validate_category_name_input,
    fetch_household_categories,
    ensure_default_categories,
    decorate_items_with_category_labels,
    resolve_item_category,
    UNCATEGORIZED_LABEL,
    DEFAULT_CATEGORY_NAMES,
    CATEGORY_NAME_MAX_LENGTH,
)


# ---------------------------------------------------------------------------
# Pure functions
# ---------------------------------------------------------------------------


class TestNormalizeCategoryName:
    def test_returns_none_for_none(self):
        assert normalize_category_name(None) is None

    def test_returns_none_for_empty_string(self):
        assert normalize_category_name("") is None

    def test_returns_none_for_whitespace(self):
        assert normalize_category_name("   ") is None

    def test_strips_whitespace_from_valid_name(self):
        assert normalize_category_name("  Produce  ") == "Produce"

    def test_returns_original_non_empty_name(self):
        assert normalize_category_name("Dairy") == "Dairy"


class TestIsUncategorizedName:
    def test_true_for_none(self):
        assert is_uncategorized_name(None) is True

    def test_true_for_empty_string(self):
        assert is_uncategorized_name("") is True

    def test_true_for_other_case_insensitive(self):
        assert is_uncategorized_name("Other") is True
        assert is_uncategorized_name("other") is True
        assert is_uncategorized_name("OTHER") is True

    def test_true_for_uncategorized(self):
        assert is_uncategorized_name("uncategorized") is True
        assert is_uncategorized_name("Uncategorized") is True

    def test_false_for_produce(self):
        assert is_uncategorized_name("Produce") is False

    def test_false_for_custom(self):
        assert is_uncategorized_name("Custom Category") is False


class TestIsDefaultCategoryName:
    @pytest.mark.parametrize("name", list(DEFAULT_CATEGORY_NAMES))
    def test_true_for_each_default(self, name):
        assert is_default_category_name(name) is True

    def test_true_case_insensitive(self):
        assert is_default_category_name("produce") is True
        assert is_default_category_name("DAIRY") is True

    def test_false_for_custom(self):
        assert is_default_category_name("Custom") is False

    def test_false_for_none(self):
        assert is_default_category_name(None) is False

    def test_false_for_empty(self):
        assert is_default_category_name("") is False


class TestValidateCategoryNameInput:
    def test_valid_name(self):
        trimmed, err = validate_category_name_input("Frozen")
        assert trimmed == "Frozen"
        assert err is None

    def test_strips_whitespace(self):
        trimmed, err = validate_category_name_input("  Frozen  ")
        assert trimmed == "Frozen"
        assert err is None

    def test_empty_name(self):
        trimmed, err = validate_category_name_input("")
        assert trimmed is None
        assert "empty" in err.lower()

    def test_whitespace_only(self):
        trimmed, err = validate_category_name_input("   ")
        assert trimmed is None
        assert err is not None

    def test_too_long(self):
        trimmed, err = validate_category_name_input("A" * (CATEGORY_NAME_MAX_LENGTH + 1))
        assert trimmed is None
        assert str(CATEGORY_NAME_MAX_LENGTH) in err


# ---------------------------------------------------------------------------
# Supabase-backed functions
# ---------------------------------------------------------------------------


class TestFetchHouseholdCategories:
    def test_returns_sorted_categories_on_success(self):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = [
            {"id": "2", "name": "Dairy", "household_id": "hh-1"},
            {"id": "1", "name": "Beverage", "household_id": "hh-1"},
        ]
        with (
            patch("app.services.categories.requests.get", return_value=mock_resp),
            patch("app.services.categories._config") as mock_config,
        ):
            mock_config.return_value.SUPABASE_URL = "http://test"
            mock_config.return_value.get_service_headers.return_value = {}
            cats, err = fetch_household_categories("hh-1")
        assert err is None
        assert len(cats) == 2
        assert cats[0]["name"] == "Beverage"
        assert cats[1]["name"] == "Dairy"
        assert cats[0]["is_default"] is True

    def test_returns_error_on_non_200(self):
        mock_resp = MagicMock()
        mock_resp.status_code = 500
        mock_resp.text = "Internal error"
        with (
            patch("app.services.categories.requests.get", return_value=mock_resp),
            patch("app.services.categories._config") as mock_config,
        ):
            mock_config.return_value.SUPABASE_URL = "http://test"
            mock_config.return_value.get_service_headers.return_value = {}
            cats, err = fetch_household_categories("hh-1")
        assert cats is None
        assert "Internal error" in err

    def test_handles_non_list_response(self):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {"error": "something"}
        with (
            patch("app.services.categories.requests.get", return_value=mock_resp),
            patch("app.services.categories._config") as mock_config,
        ):
            mock_config.return_value.SUPABASE_URL = "http://test"
            mock_config.return_value.get_service_headers.return_value = {}
            cats, err = fetch_household_categories("hh-1")
        assert err is None
        assert cats == []


class TestEnsureDefaultCategories:
    def test_returns_existing_when_all_defaults_present(self):
        all_cats = [
            {"id": str(i), "name": n, "is_default": True}
            for i, n in enumerate(DEFAULT_CATEGORY_NAMES)
        ]
        with patch(
            "app.services.categories.fetch_household_categories",
            return_value=(all_cats, None),
        ):
            cats, err = ensure_default_categories("hh-1")
        assert err is None
        assert len(cats) == len(DEFAULT_CATEGORY_NAMES)

    def test_inserts_missing_defaults(self):
        existing = [{"id": "1", "name": "Produce", "is_default": True}]
        mock_insert = MagicMock()
        mock_insert.status_code = 201
        final_cats = [
            {"id": str(i), "name": n, "is_default": True}
            for i, n in enumerate(DEFAULT_CATEGORY_NAMES)
        ]
        with (
            patch(
                "app.services.categories.fetch_household_categories",
                side_effect=[(existing, None), (final_cats, None)],
            ),
            patch("app.services.categories.requests.post", return_value=mock_insert),
            patch("app.services.categories._config") as mock_config,
        ):
            mock_config.return_value.SUPABASE_URL = "http://test"
            mock_config.return_value.get_service_headers.return_value = {}
            cats, err = ensure_default_categories("hh-1")
        assert err is None
        assert cats is not None

    def test_returns_error_when_fetch_fails(self):
        with patch(
            "app.services.categories.fetch_household_categories",
            return_value=(None, "Supabase down"),
        ):
            cats, err = ensure_default_categories("hh-1")
        assert cats is None
        assert "Supabase down" in err

    def test_returns_error_when_insert_fails(self):
        existing = [{"id": "1", "name": "Produce", "is_default": True}]
        mock_insert = MagicMock()
        mock_insert.status_code = 500
        mock_insert.text = "Insert failed"
        with (
            patch(
                "app.services.categories.fetch_household_categories",
                return_value=(existing, None),
            ),
            patch("app.services.categories.requests.post", return_value=mock_insert),
            patch("app.services.categories._config") as mock_config,
        ):
            mock_config.return_value.SUPABASE_URL = "http://test"
            mock_config.return_value.get_service_headers.return_value = {}
            cats, err = ensure_default_categories("hh-1")
        assert cats is None
        assert "Insert failed" in err


class TestDecorateItemsWithCategoryLabels:
    def test_decorates_with_category_name_from_id(self):
        items = [{"name": "Milk", "category_id": "cat-1", "category": None}]
        categories = [{"id": "cat-1", "name": "Dairy"}]
        result = decorate_items_with_category_labels(items, categories)
        assert result[0]["category"] == "Dairy"

    def test_falls_back_to_legacy_category_name(self):
        items = [{"name": "Steak", "category_id": None, "category": "Protein"}]
        categories = []
        result = decorate_items_with_category_labels(items, categories)
        assert result[0]["category"] == "Protein"

    def test_uses_uncategorized_label_when_category_is_uncategorized(self):
        items = [{"name": "Widget", "category_id": None, "category": "uncategorized"}]
        categories = []
        result = decorate_items_with_category_labels(items, categories)
        assert result[0]["category"] == UNCATEGORIZED_LABEL

    def test_sets_category_id_to_none_when_missing(self):
        items = [{"name": "Widget", "category": None}]
        categories = []
        result = decorate_items_with_category_labels(items, categories)
        assert result[0]["category_id"] is None
        assert result[0]["category"] == UNCATEGORIZED_LABEL


class TestResolveItemCategory:
    def test_resolves_by_category_id(self):
        cats = [{"id": "cat-1", "name": "Dairy"}]
        with patch(
            "app.services.categories.ensure_default_categories",
            return_value=(cats, None),
        ):
            cid, cname, err_resp = resolve_item_category("hh-1", "cat-1", None)
        assert cid == "cat-1"
        assert cname == "Dairy"
        assert err_resp is None

    def test_error_when_category_id_not_found(self):
        cats = [{"id": "cat-1", "name": "Dairy"}]
        with patch(
            "app.services.categories.ensure_default_categories",
            return_value=(cats, None),
        ):
            cid, cname, err_resp = resolve_item_category("hh-1", "cat-999", None)
        assert err_resp is not None
        assert err_resp.status_code == 400

    def test_resolves_by_category_name_match(self):
        cats = [{"id": "cat-1", "name": "Dairy"}]
        with patch(
            "app.services.categories.ensure_default_categories",
            return_value=(cats, None),
        ):
            cid, cname, err_resp = resolve_item_category("hh-1", None, "dairy")
        assert cid == "cat-1"
        assert cname == "Dairy"
        assert err_resp is None

    def test_returns_uncategorized_when_name_is_uncategorized(self):
        cats = [{"id": "cat-1", "name": "Dairy"}]
        with patch(
            "app.services.categories.ensure_default_categories",
            return_value=(cats, None),
        ):
            cid, cname, err_resp = resolve_item_category("hh-1", None, "other")
        assert cid is None
        assert cname == UNCATEGORIZED_LABEL
        assert err_resp is None

    def test_returns_error_when_ensure_fails(self):
        with patch(
            "app.services.categories.ensure_default_categories",
            return_value=(None, "Supabase down"),
        ):
            cid, cname, err_resp = resolve_item_category("hh-1", None, "Dairy")
        assert err_resp is not None
        assert err_resp.status_code == 500

    def test_returns_uncategorized_when_no_id_or_name(self):
        cats = [{"id": "cat-1", "name": "Dairy"}]
        with patch(
            "app.services.categories.ensure_default_categories",
            return_value=(cats, None),
        ):
            cid, cname, err_resp = resolve_item_category("hh-1", None, None)
        assert cid is None
        assert cname == UNCATEGORIZED_LABEL
        assert err_resp is None

    def test_returns_uncategorized_when_name_not_matched(self):
        cats = [{"id": "cat-1", "name": "Dairy"}]
        with patch(
            "app.services.categories.ensure_default_categories",
            return_value=(cats, None),
        ):
            cid, cname, err_resp = resolve_item_category("hh-1", None, "Custom Stuff")
        assert cid is None
        assert cname == UNCATEGORIZED_LABEL
        assert err_resp is None
