"""Tests for app.services.notifications."""

from datetime import date, timedelta
from unittest.mock import MagicMock, patch

import pytest

import app.services.notifications as notif_mod
from app.services.notifications import (
    check_and_notify_expiring_items,
    get_expiring_items,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_item(
    item_id: str,
    household_id: str,
    display_name: str,
    days_from_today: int,
    canonical_name: str = "item",
) -> dict:
    """Build a fake inventory item with an expiration date N days from today."""
    exp_date = (date.today() + timedelta(days=days_from_today)).isoformat()
    return {
        "id": item_id,
        "household_id": household_id,
        "display_name": display_name,
        "expiration_date": exp_date,
        "canonical_name": canonical_name,
    }


def _ok_response(items: list) -> MagicMock:
    """Return a mock requests.Response with status 200 and a JSON list."""
    m = MagicMock()
    m.status_code = 200
    m.json.return_value = items
    return m


def _error_response(status: int = 500) -> MagicMock:
    """Return a mock requests.Response with a non-200 status code."""
    m = MagicMock()
    m.status_code = status
    m.text = f"Internal error {status}"
    return m


# ---------------------------------------------------------------------------
# get_expiring_items — missing env vars
# ---------------------------------------------------------------------------


class TestGetExpiringItemsMissingEnvVars:
    """When SUPABASE_URL or SUPABASE_KEY is absent, return [] without HTTP call."""

    def test_returns_empty_when_url_missing(self):
        with (
            patch.object(notif_mod, "SUPABASE_URL", None),
            patch.object(notif_mod, "SUPABASE_KEY", "some-key"),
            patch.object(notif_mod, "requests") as mock_req,
        ):
            result = get_expiring_items()
        assert result == []
        mock_req.get.assert_not_called()

    def test_returns_empty_when_key_missing(self):
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://example.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", None),
            patch.object(notif_mod, "requests") as mock_req,
        ):
            result = get_expiring_items()
        assert result == []
        mock_req.get.assert_not_called()

    def test_returns_empty_when_both_missing(self):
        with (
            patch.object(notif_mod, "SUPABASE_URL", None),
            patch.object(notif_mod, "SUPABASE_KEY", None),
            patch.object(notif_mod, "requests") as mock_req,
        ):
            result = get_expiring_items()
        assert result == []
        mock_req.get.assert_not_called()

    def test_returns_empty_when_url_empty_string(self):
        with (
            patch.object(notif_mod, "SUPABASE_URL", ""),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch.object(notif_mod, "requests") as mock_req,
        ):
            result = get_expiring_items()
        assert result == []
        mock_req.get.assert_not_called()


# ---------------------------------------------------------------------------
# get_expiring_items — Supabase non-200 response
# ---------------------------------------------------------------------------


class TestGetExpiringItemsSupabaseError:
    """When Supabase returns non-200, log and return []."""

    def test_returns_empty_on_500(self):
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch("app.services.notifications.requests.get", return_value=_error_response(500)),
        ):
            result = get_expiring_items()
        assert result == []

    def test_returns_empty_on_401(self):
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch("app.services.notifications.requests.get", return_value=_error_response(401)),
        ):
            result = get_expiring_items()
        assert result == []

    def test_returns_empty_on_connection_error(self):
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch(
                "app.services.notifications.requests.get",
                side_effect=Exception("connection refused"),
            ),
        ):
            result = get_expiring_items()
        assert result == []


# ---------------------------------------------------------------------------
# get_expiring_items — invalid expiration_date format
# ---------------------------------------------------------------------------


class TestGetExpiringItemsInvalidDate:
    """Items with invalid or missing expiration_date are silently skipped."""

    def test_skips_item_with_invalid_date_string(self):
        items = [
            {
                "id": "a",
                "household_id": "h1",
                "display_name": "Milk",
                "expiration_date": "not-a-date",
                "canonical_name": "milk",
            },
        ]
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch("app.services.notifications.requests.get", return_value=_ok_response(items)),
        ):
            result = get_expiring_items(days_ahead=7)
        assert result == []

    def test_skips_item_with_none_expiration_date(self):
        items = [
            {
                "id": "b",
                "household_id": "h1",
                "display_name": "Eggs",
                "expiration_date": None,
                "canonical_name": "eggs",
            },
        ]
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch("app.services.notifications.requests.get", return_value=_ok_response(items)),
        ):
            result = get_expiring_items(days_ahead=7)
        assert result == []

    def test_skips_item_with_missing_expiration_date_key(self):
        items = [
            {"id": "c", "household_id": "h1", "display_name": "Bread", "canonical_name": "bread"},
        ]
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch("app.services.notifications.requests.get", return_value=_ok_response(items)),
        ):
            result = get_expiring_items(days_ahead=7)
        assert result == []

    def test_valid_item_returned_alongside_invalid(self):
        """A bad-date item is skipped; a valid item in the same batch is kept."""
        valid = _make_item("v1", "h1", "Yogurt", days_from_today=3)
        items = [
            {
                "id": "bad",
                "household_id": "h1",
                "display_name": "X",
                "expiration_date": "bad-date",
                "canonical_name": "x",
            },
            valid,
        ]
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch("app.services.notifications.requests.get", return_value=_ok_response(items)),
        ):
            result = get_expiring_items(days_ahead=7)
        assert len(result) == 1
        assert result[0]["id"] == "v1"


# ---------------------------------------------------------------------------
# get_expiring_items — date window filtering
# ---------------------------------------------------------------------------


class TestGetExpiringItemsDateWindow:
    """Items are filtered by 0 <= days_until_expiration <= days_ahead."""

    def test_returns_item_expiring_today(self):
        item = _make_item("t1", "h1", "Sour cream", days_from_today=0)
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch("app.services.notifications.requests.get", return_value=_ok_response([item])),
        ):
            result = get_expiring_items(days_ahead=7)
        assert len(result) == 1
        assert result[0]["days_until_expiration"] == 0

    def test_returns_item_expiring_within_window(self):
        item = _make_item("t2", "h1", "Juice", days_from_today=5)
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch("app.services.notifications.requests.get", return_value=_ok_response([item])),
        ):
            result = get_expiring_items(days_ahead=7)
        assert len(result) == 1
        assert result[0]["days_until_expiration"] == 5

    def test_excludes_item_beyond_window(self):
        item = _make_item("t3", "h1", "Wine", days_from_today=10)
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch("app.services.notifications.requests.get", return_value=_ok_response([item])),
        ):
            result = get_expiring_items(days_ahead=7)
        assert result == []

    def test_days_ahead_0_returns_only_today(self):
        today_item = _make_item("t4", "h1", "Berries", days_from_today=0)
        tomorrow_item = _make_item("t5", "h1", "Milk", days_from_today=1)
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch(
                "app.services.notifications.requests.get",
                return_value=_ok_response([today_item, tomorrow_item]),
            ),
        ):
            result = get_expiring_items(days_ahead=0)
        assert len(result) == 1
        assert result[0]["id"] == "t4"

    def test_days_until_expiration_added_to_result(self):
        item = _make_item("t6", "h1", "Cheese", days_from_today=3)
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch("app.services.notifications.requests.get", return_value=_ok_response([item])),
        ):
            result = get_expiring_items(days_ahead=7)
        assert "days_until_expiration" in result[0]
        assert result[0]["days_until_expiration"] == 3

    def test_returns_empty_when_no_items(self):
        with (
            patch.object(notif_mod, "SUPABASE_URL", "https://test.supabase.co"),
            patch.object(notif_mod, "SUPABASE_KEY", "key"),
            patch("app.services.notifications.requests.get", return_value=_ok_response([])),
        ):
            result = get_expiring_items(days_ahead=7)
        assert result == []


# ---------------------------------------------------------------------------
# check_and_notify_expiring_items — household grouping
# ---------------------------------------------------------------------------


class TestCheckAndNotifyGrouping:
    """check_and_notify_expiring_items groups items by household_id correctly."""

    def _patch_get_expiring(self, items_7, items_3, items_0):
        """Patch get_expiring_items to return controlled test data per call."""
        call_results = [items_7, items_3, items_0]
        call_counter = {"n": 0}

        def side_effect(days_ahead=7):
            idx = call_counter["n"]
            call_counter["n"] += 1
            return call_results[idx]

        return patch("app.services.notifications.get_expiring_items", side_effect=side_effect)

    def test_groups_multiple_items_per_household(self):
        items_7 = [
            _make_item("i1", "hh-A", "Milk", 5),
            _make_item("i2", "hh-A", "Eggs", 6),
            _make_item("i3", "hh-B", "Bread", 4),
        ]
        with self._patch_get_expiring(items_7, [], []):
            result = check_and_notify_expiring_items()
        # 2 items for hh-A, 1 for hh-B → only hh-A/hh-B in 7-day bucket
        assert result["expiring_7_days"] == 3
        assert result["expired"] == 0
        assert result["expiring_3_days"] == 0

    def test_total_counts_correctly(self):
        items_7 = [_make_item("i1", "hh-A", "Milk", 5)]
        items_3 = [_make_item("i2", "hh-B", "Eggs", 2)]
        items_0 = [_make_item("i3", "hh-C", "Yogurt", 0)]
        with self._patch_get_expiring(items_7, items_3, items_0):
            result = check_and_notify_expiring_items()
        assert result["expiring_7_days"] == 1
        assert result["expiring_3_days"] == 1
        assert result["expired"] == 1

    def test_7day_household_skipped_in_log_if_also_in_3days(self):
        """Household already in 3-day list is not double-counted in total."""
        items_7 = [_make_item("i1", "hh-A", "Milk", 2)]
        items_3 = [_make_item("i1", "hh-A", "Milk", 2)]
        items_0 = []
        with self._patch_get_expiring(items_7, items_3, items_0):
            result = check_and_notify_expiring_items()
        # total = 1 (expired) + 1 (3-day) + 0 (7-day skipped since hh-A in 3-day)
        assert result["total"] == 1  # only 3-day count; hh-A excluded from 7-day

    def test_returns_dict_structure(self):
        with self._patch_get_expiring([], [], []):
            result = check_and_notify_expiring_items()
        assert set(result.keys()) == {"expired", "expiring_3_days", "expiring_7_days", "total"}
        assert result["total"] == 0

    def test_empty_run_returns_zeros(self):
        with self._patch_get_expiring([], [], []):
            result = check_and_notify_expiring_items()
        assert result == {"expired": 0, "expiring_3_days": 0, "expiring_7_days": 0, "total": 0}
