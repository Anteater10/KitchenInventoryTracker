"""Extended API tests for app.main — high-value untested endpoints + structural checks.

Covers:
  - POST /items/batch (batch add scanned items)
  - GET /households/{id}/stats/last-7-days
  - GET /households/{id}/recipes/expiring
  - GET /product/{barcode}
  - PATCH /households/{id}/invite-code
  - POST /notifications/check
  - GET /notifications/status
  - POST /auth/google + helpers (verify_google_id_token, create_app_jwt)
  - Structural: duplicate route registration guard
"""

import asyncio
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_AUTH_HEADERS = {"apikey": "x", "Authorization": "Bearer x"}
_USER_HEADERS_OK = (_AUTH_HEADERS, None)


def _mock_get(status: int, body):
    m = MagicMock()
    m.status_code = status
    m.json.return_value = body
    m.text = str(body)
    return m


# ---------------------------------------------------------------------------
# POST /items/batch  (bulk-add scanned receipt items)
# ---------------------------------------------------------------------------


class TestBatchAddItems:
    """Tests for POST /items/batch — the receipt-scanned bulk-add endpoint."""

    _BATCH_URL = "/items/batch"
    _VALID_PAYLOAD = {
        "household_id": "hh-1",
        "items": [
            {"name": "Milk", "quantity": 1, "unit": "gal", "category": "Dairy"},
            {
                "name": "Bread",
                "brand": "Wonder",
                "quantity": 2,
                "unit": "ea",
                "category": "Bakery",
                "expiration_date": "2026-03-15",
            },
        ],
    }

    def test_401_when_no_auth(self, client):
        r = client.post(self._BATCH_URL, json=self._VALID_PAYLOAD)
        body = r.json()
        assert body["ok"] is False
        assert "authorization" in body.get("message", "").lower()

    def test_403_when_viewer_role(self, client):
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="viewer"),
        ):
            r = client.post(
                self._BATCH_URL,
                json=self._VALID_PAYLOAD,
                headers={"Authorization": "Bearer x"},
            )
        assert r.status_code == 403
        assert "viewers" in r.json()["message"].lower()

    def test_500_when_supabase_key_missing(self, client):
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SUPABASE_KEY", None),
        ):
            r = client.post(
                self._BATCH_URL,
                json=self._VALID_PAYLOAD,
                headers={"Authorization": "Bearer x"},
            )
        assert r.status_code == 500
        assert "SUPABASE_SERVICE_ROLE_KEY" in r.json()["message"]

    def test_200_success_inserts_items(self, client):
        mock_post = MagicMock()
        mock_post.status_code = 201

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.api.items.requests.post", return_value=mock_post) as mpost,
        ):
            r = client.post(
                self._BATCH_URL,
                json=self._VALID_PAYLOAD,
                headers={"Authorization": "Bearer x"},
            )

        body = r.json()
        assert body["ok"] is True
        assert body["count"] == 2

        # Verify the data sent to Supabase
        call_args = mpost.call_args
        insert_data = call_args.kwargs.get("json") or call_args[1].get("json")
        assert len(insert_data) == 2

        # First item: no brand → display_name = name
        assert insert_data[0]["canonical_name"] == "milk"
        assert insert_data[0]["display_name"] == "Milk"
        assert insert_data[0]["category"] == "Dairy"
        assert insert_data[0]["quantity"] == 1
        assert insert_data[0]["unit"] == "gal"
        assert insert_data[0]["status"] == "active"

        # Second item: has brand → display_name = "Brand Name"
        assert insert_data[1]["canonical_name"] == "bread"
        assert insert_data[1]["display_name"] == "Wonder Bread"
        assert insert_data[1]["expiration_date"] == "2026-03-15"

    def test_purchase_date_defaults_to_today(self, client):
        from datetime import date

        payload = {
            "household_id": "hh-1",
            "items": [
                {"name": "Eggs", "quantity": 12, "unit": "ea", "category": "Dairy"},
            ],
        }
        mock_post = MagicMock()
        mock_post.status_code = 201

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
            patch("app.api.items.requests.post", return_value=mock_post) as mpost,
        ):
            r = client.post(
                self._BATCH_URL,
                json=payload,
                headers={"Authorization": "Bearer x"},
            )

        assert r.json()["ok"] is True
        insert_data = mpost.call_args.kwargs.get("json") or mpost.call_args[1].get("json")
        assert insert_data[0]["purchase_date"] == date.today().isoformat()

    def test_supabase_error_forwarded(self, client):
        mock_post = MagicMock()
        mock_post.status_code = 409
        mock_post.text = "Conflict: duplicate key"

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.api.items.requests.post", return_value=mock_post),
        ):
            r = client.post(
                self._BATCH_URL,
                json=self._VALID_PAYLOAD,
                headers={"Authorization": "Bearer x"},
            )

        assert r.status_code == 409
        assert r.json()["ok"] is False


# ---------------------------------------------------------------------------
# GET /households/{household_id}/stats/last-7-days
# ---------------------------------------------------------------------------


class TestHouseholdStats:
    """7-day consumption/waste statistics endpoint."""

    def test_401_when_no_auth(self, client):
        r = client.get("/households/hh-1/stats/last-7-days")
        assert r.json().get("ok") is False
        assert "authorization" in r.json().get("message", "").lower()

    def test_502_when_supabase_fails(self, client):
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.requests.get", return_value=_mock_get(500, {})),
        ):
            r = client.get(
                "/households/hh-1/stats/last-7-days",
                headers={"Authorization": "Bearer x"},
            )
        assert r.status_code == 500

    def test_200_with_consumed_and_discarded_items(self, client):
        items = [
            {
                "id": "i1",
                "status": "consumed",
                "quantity": "2",
                "unit": "l",
                "canonical_name": "milk",
                "display_name": "Milk",
            },
            {
                "id": "i2",
                "status": "discarded",
                "quantity": "1",
                "unit": "ea",
                "canonical_name": "bread",
                "display_name": "Bread",
            },
        ]
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.requests.get", return_value=_mock_get(200, items)),
            patch("app.main.prefetch_prices_for_items"),
            patch(
                "app.main.get_estimated_price",
                return_value={"price": 3.0, "currency": "USD"},
            ),
        ):
            r = client.get(
                "/households/hh-1/stats/last-7-days",
                headers={"Authorization": "Bearer x"},
            )
        assert r.status_code == 200
        body = r.json()
        assert body["ok"] is True
        assert body["by_status"]["consumed"]["count"] == 1
        assert body["by_status"]["discarded"]["count"] == 1
        # waste_ratio = discarded_qty(1) / total(3) ≈ 0.333
        assert abs(body["waste_ratio"] - 0.3333) < 0.001

    def test_zero_waste_ratio_when_all_consumed(self, client):
        items = [
            {
                "id": "i1",
                "status": "consumed",
                "quantity": "3",
                "unit": "ea",
                "canonical_name": "eggs",
                "display_name": "Eggs",
            }
        ]
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.requests.get", return_value=_mock_get(200, items)),
            patch("app.main.prefetch_prices_for_items"),
            patch(
                "app.main.get_estimated_price",
                return_value={"price": 0.25, "currency": "USD"},
            ),
        ):
            r = client.get(
                "/households/hh-1/stats/last-7-days",
                headers={"Authorization": "Bearer x"},
            )
        body = r.json()
        assert body["ok"] is True
        assert body["waste_ratio"] == 0.0
        assert body["most_wasted_category"] is None

    def test_returns_empty_stats_when_no_items(self, client):
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.requests.get", return_value=_mock_get(200, [])),
            patch("app.main.prefetch_prices_for_items"),
        ):
            r = client.get(
                "/households/hh-1/stats/last-7-days",
                headers={"Authorization": "Bearer x"},
            )
        body = r.json()
        assert body["ok"] is True
        assert body["by_status"]["consumed"]["count"] == 0
        assert body["by_status"]["discarded"]["count"] == 0
        assert body["waste_ratio"] == 0.0
        assert body["money_saved_estimate"] == 0.0

    def test_most_wasted_category_populated_when_discards_exist(self, client):
        items = [
            {
                "id": "i1",
                "status": "discarded",
                "quantity": "5",
                "unit": "ea",
                "canonical_name": "spinach",
                "display_name": "Spinach",
            }
        ]
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.requests.get", return_value=_mock_get(200, items)),
            patch("app.main.prefetch_prices_for_items"),
        ):
            r = client.get(
                "/households/hh-1/stats/last-7-days",
                headers={"Authorization": "Bearer x"},
            )
        body = r.json()
        assert body["most_wasted_category"] is not None
        assert body["most_wasted_category"]["canonical_name"] == "spinach"


# ---------------------------------------------------------------------------
# GET /households/{household_id}/recipes/expiring
# ---------------------------------------------------------------------------


class TestExpiringRecipes:
    """Recipes using expiring inventory — high-ROI endpoint."""

    def test_returns_error_when_spoonacular_key_missing(self, client):
        with patch("app.main.SPOONACULAR_API_KEY", ""):
            r = client.get(
                "/households/hh-1/recipes/expiring",
                headers={"Authorization": "Bearer x"},
            )
        assert r.json().get("ok") is False
        assert "SPOONACULAR" in r.json().get("message", "")

    def test_401_when_no_auth(self, client):
        with patch("app.main.SPOONACULAR_API_KEY", "test-key"):
            r = client.get("/households/hh-1/recipes/expiring")
        assert r.status_code == 401

    def test_502_when_inventory_fetch_fails(self, client):
        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.requests.get", return_value=_mock_get(502, {})),
        ):
            r = client.get(
                "/households/hh-1/recipes/expiring",
                headers={"Authorization": "Bearer x"},
            )
        assert r.status_code == 502

    def test_returns_empty_when_no_expiring_items(self, client):
        # Inventory items all expire far in the future
        from datetime import date, timedelta

        far_item = {
            "id": "i1",
            "canonical_name": "butter",
            "display_name": "Butter",
            "expiration_date": (date.today() + timedelta(days=90)).isoformat(),
            "quantity": 1,
            "unit": "lb",
        }
        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.requests.get", return_value=_mock_get(200, [far_item])),
        ):
            r = client.get(
                "/households/hh-1/recipes/expiring",
                params={"window_days": 7},
                headers={"Authorization": "Bearer x"},
            )
        body = r.json()
        assert body["ok"] is True
        assert body["results"] == []

    def test_502_when_spoonacular_fails(self, client):
        from datetime import date, timedelta

        soon_item = {
            "id": "i2",
            "canonical_name": "milk",
            "display_name": "Milk",
            "expiration_date": (date.today() + timedelta(days=2)).isoformat(),
            "quantity": 1,
            "unit": "l",
        }

        def get_side_effect(url, **kwargs):
            if "inventory_items" in url:
                return _mock_get(200, [soon_item])
            return _mock_get(503, {})

        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.requests.get", side_effect=get_side_effect),
        ):
            r = client.get(
                "/households/hh-1/recipes/expiring",
                headers={"Authorization": "Bearer x"},
            )
        assert r.status_code == 502

    def test_returns_recipes_using_expiring_items(self, client):
        from datetime import date, timedelta

        soon_item = {
            "id": "i3",
            "canonical_name": "milk",
            "display_name": "Milk",
            "expiration_date": (date.today() + timedelta(days=2)).isoformat(),
            "quantity": 2,
            "unit": "l",
        }
        recipe = {
            "id": 42,
            "title": "Milk Soup",
            "usedIngredients": [{"name": "milk", "amount": 1, "unit": "cup"}],
            "missedIngredients": [],
        }

        call_n = {"n": 0}

        def get_side_effect(url, **kwargs):
            call_n["n"] += 1
            if "inventory_items" in url:
                return _mock_get(200, [soon_item])
            return _mock_get(200, [recipe])

        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.requests.get", side_effect=get_side_effect),
        ):
            r = client.get(
                "/households/hh-1/recipes/expiring",
                headers={"Authorization": "Bearer x"},
            )
        body = r.json()
        assert body["ok"] is True
        assert isinstance(body["results"], list)

    def test_cache_prevents_duplicate_spoonacular_calls(self, client):
        """Second request with same inventory should not call Spoonacular again."""
        from datetime import date, timedelta
        from app.api.households import _expiring_recipes_cache

        _expiring_recipes_cache.clear()

        soon_item = {
            "id": "i-cache",
            "canonical_name": "butter",
            "display_name": "Butter",
            "expiration_date": (date.today() + timedelta(days=2)).isoformat(),
            "quantity": 1,
            "unit": "ea",
        }
        recipe = {
            "id": 99,
            "title": "Butter Toast",
            "usedIngredients": [{"name": "butter", "amount": 1, "unit": "tbsp"}],
            "missedIngredients": [],
        }

        spoonacular_calls = {"count": 0}

        def get_side_effect(url, **kwargs):
            if "inventory_items" in url:
                return _mock_get(200, [soon_item])
            spoonacular_calls["count"] += 1
            return _mock_get(200, [recipe])

        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.requests.get", side_effect=get_side_effect),
        ):
            # First call — should hit Spoonacular
            r1 = client.get(
                "/households/hh-1/recipes/expiring",
                headers={"Authorization": "Bearer x"},
            )
            assert r1.json()["ok"] is True
            assert spoonacular_calls["count"] == 1

            # Second call — same inventory, should use cache
            r2 = client.get(
                "/households/hh-1/recipes/expiring",
                headers={"Authorization": "Bearer x"},
            )
            assert r2.json()["ok"] is True
            assert spoonacular_calls["count"] == 1  # No additional Spoonacular call

        _expiring_recipes_cache.clear()

    def test_cache_invalidates_when_inventory_changes(self, client):
        """Cache miss when inventory changes (different item IDs/quantities)."""
        from datetime import date, timedelta
        from app.api.households import _expiring_recipes_cache

        _expiring_recipes_cache.clear()

        item_v1 = {
            "id": "i-v1",
            "canonical_name": "eggs",
            "display_name": "Eggs",
            "expiration_date": (date.today() + timedelta(days=2)).isoformat(),
            "quantity": 6,
            "unit": "ea",
        }
        item_v2 = {
            "id": "i-v1",
            "canonical_name": "eggs",
            "display_name": "Eggs",
            "expiration_date": (date.today() + timedelta(days=2)).isoformat(),
            "quantity": 3,  # quantity changed
            "unit": "ea",
        }
        recipe = {
            "id": 55,
            "title": "Scrambled Eggs",
            "usedIngredients": [{"name": "eggs", "amount": 2, "unit": ""}],
            "missedIngredients": [],
        }

        inventory_state = {"items": [item_v1]}
        spoonacular_calls = {"count": 0}

        def get_side_effect(url, **kwargs):
            if "inventory_items" in url:
                return _mock_get(200, inventory_state["items"])
            spoonacular_calls["count"] += 1
            return _mock_get(200, [recipe])

        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.requests.get", side_effect=get_side_effect),
        ):
            # First call
            client.get(
                "/households/hh-1/recipes/expiring",
                headers={"Authorization": "Bearer x"},
            )
            assert spoonacular_calls["count"] == 1

            # Change inventory quantity
            inventory_state["items"] = [item_v2]
            client.get(
                "/households/hh-1/recipes/expiring",
                headers={"Authorization": "Bearer x"},
            )
            assert spoonacular_calls["count"] == 2  # Cache miss, new Spoonacular call

        _expiring_recipes_cache.clear()


# ---------------------------------------------------------------------------
# GET /product/{barcode}
# ---------------------------------------------------------------------------


class TestBarcodeProduct:
    """OpenFoodFacts barcode lookup."""

    def test_returns_error_when_http_fails(self, client):
        with patch("app.main.requests.get", return_value=_mock_get(404, {"status": 0})):
            r = client.get("/product/1234567890")
        assert "error" in r.json()

    def test_returns_not_found_when_status_0(self, client):
        with patch(
            "app.main.requests.get",
            return_value=_mock_get(200, {"status": 0, "product": {}}),
        ):
            r = client.get("/product/1234567890")
        assert r.json().get("error") == "Product not found"

    def test_returns_product_data_on_success(self, client):
        product_payload = {
            "status": 1,
            "product": {
                "product_name": "Whole Milk",
                "brands": "Organic Valley",
                "image_url": "https://example.com/img.jpg",
                "categories": "Dairy",
                "ingredients_text": "Organic whole milk",
                "nutriments": {
                    "energy-kcal_100g": 61,
                    "proteins_100g": 3.2,
                    "fat_100g": 3.3,
                    "carbohydrates_100g": 4.7,
                },
            },
        }
        with patch("app.main.requests.get", return_value=_mock_get(200, product_payload)):
            r = client.get("/product/1234567890")
        body = r.json()
        assert body["barcode"] == "1234567890"
        assert body["name"] == "Whole Milk"
        assert body["brand"] == "Organic Valley"
        assert body["nutrition"]["calories_per_100g"] == 61

    def test_missing_optional_fields_return_none(self, client):
        """Product with minimal data (no brands, no image) returns None for those fields."""
        minimal = {
            "status": 1,
            "product": {
                "product_name": "Mystery Food",
                "nutriments": {},
            },
        }
        with patch("app.main.requests.get", return_value=_mock_get(200, minimal)):
            r = client.get("/product/9999999999")
        body = r.json()
        assert body["name"] == "Mystery Food"
        assert body["brand"] is None
        assert body["nutrition"]["calories_per_100g"] is None


# ---------------------------------------------------------------------------
# PATCH /households/{household_id}/invite-code
# ---------------------------------------------------------------------------


class TestInviteCodeRotation:
    """Generate invite code for a household that has none."""

    def test_401_when_no_auth(self, client):
        r = client.request("PATCH", "/households/hh-1/invite-code")
        assert r.status_code == 401

    def test_403_when_user_not_a_member(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-abc"),
            # membership check returns empty list
            patch("app.main.requests.get", return_value=_mock_get(200, [])),
        ):
            r = client.request(
                "PATCH",
                "/households/hh-1/invite-code",
                headers={"Authorization": "Bearer x"},
            )
        assert r.status_code == 403

    def test_404_when_household_not_found(self, client):
        call_n = {"n": 0}

        def get_side(url, **kwargs):
            call_n["n"] += 1
            if "household_memberships" in url:
                return _mock_get(200, [{"household_id": "hh-1"}])
            # household lookup returns empty
            return _mock_get(200, [])

        with (
            patch("app.main.get_user_id", return_value="user-abc"),
            patch("app.main.requests.get", side_effect=get_side),
        ):
            r = client.request(
                "PATCH",
                "/households/hh-1/invite-code",
                headers={"Authorization": "Bearer x"},
            )
        assert r.status_code == 404

    def test_returns_existing_invite_code_if_already_set(self, client):
        """If household already has invite_code, return it without patching."""
        call_n = {"n": 0}

        def get_side(url, **kwargs):
            call_n["n"] += 1
            if "household_memberships" in url:
                return _mock_get(200, [{"household_id": "hh-1"}])
            # household has existing invite_code
            return _mock_get(200, [{"id": "hh-1", "name": "Test HH", "invite_code": "KIT-WXYZ"}])

        with (
            patch("app.main.get_user_id", return_value="user-abc"),
            patch("app.main.requests.get", side_effect=get_side),
        ):
            r = client.request(
                "PATCH",
                "/households/hh-1/invite-code",
                headers={"Authorization": "Bearer x"},
            )
        body = r.json()
        assert body["ok"] is True
        assert body["household"]["invite_code"] == "KIT-WXYZ"

    def test_200_generates_and_sets_new_invite_code(self, client):
        """Household has no invite_code — generates and patches a new one."""
        call_n = {"n": 0}

        def get_side(url, **kwargs):
            call_n["n"] += 1
            if "household_memberships" in url:
                return _mock_get(200, [{"household_id": "hh-1"}])
            # household has no invite_code
            return _mock_get(200, [{"id": "hh-1", "name": "Test HH", "invite_code": None}])

        patch_resp = _mock_get(200, [{"id": "hh-1", "name": "Test HH", "invite_code": "KIT-NEWX"}])

        with (
            patch("app.main.get_user_id", return_value="user-abc"),
            patch("app.main.requests.get", side_effect=get_side),
            patch("app.main.ensure_unique_invite_code", return_value="KIT-NEWX"),
            patch("app.main.requests.patch", return_value=patch_resp),
        ):
            r = client.request(
                "PATCH",
                "/households/hh-1/invite-code",
                headers={"Authorization": "Bearer x"},
            )
        body = r.json()
        assert body["ok"] is True
        assert body["invite_code"] == "KIT-NEWX"


# ---------------------------------------------------------------------------
# POST /notifications/check and GET /notifications/status
# ---------------------------------------------------------------------------


class TestNotificationsEndpoints:
    def test_notifications_check_401_when_no_auth(self, client):
        r = client.post("/notifications/check")
        data = r.json()
        assert data.get("ok") is False
        assert (
            "authorization" in data.get("message", "").lower()
            or "missing" in data.get("message", "").lower()
        )

    def test_notifications_check_200_on_success(self, client):
        fake_result = {
            "expired": 1,
            "expiring_3_days": 2,
            "expiring_7_days": 3,
            "total": 6,
        }
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.check_and_notify_expiring_items", return_value=fake_result),
        ):
            r = client.post("/notifications/check", headers={"Authorization": "Bearer x"})
        body = r.json()
        assert body["ok"] is True
        assert body["results"]["total"] == 6

    def test_notifications_status_returns_scheduler_info(self, client):
        r = client.get("/notifications/status")
        body = r.json()
        assert body["ok"] is True
        assert "scheduler_running" in body
        assert "scheduled_jobs" in body
        assert isinstance(body["scheduled_jobs"], list)


# ---------------------------------------------------------------------------
# Structural safety: no duplicate route registrations
# ---------------------------------------------------------------------------


class TestRouteSafety:
    def test_no_duplicate_path_method_pairs(self):
        """
        Guard: FastAPI should not have two routes with the same HTTP method
        and URL pattern. Duplicate routes cause silent routing failures where
        the second handler is permanently shadowed and unreachable.

        If this test fails, a duplicate route has been introduced. Inspect
        app.routes for the offending paths.
        """
        from app.main import app as fastapi_app

        seen: set = set()
        duplicates: list = []
        for route in fastapi_app.routes:
            if not hasattr(route, "methods") or not hasattr(route, "path"):
                continue
            for method in route.methods:
                key = (method, route.path)
                if key in seen:
                    duplicates.append(key)
                else:
                    seen.add(key)
        assert duplicates == [], (
            f"Duplicate route(s) detected — second handler is unreachable dead code:\n"
            + "\n".join(f"  {m} {p}" for m, p in duplicates)
        )


class TestMainHelpers:
    def test_env_truthy_helper(self):
        from app.main import _env_truthy

        assert _env_truthy("true") is True
        assert _env_truthy("YES") is True
        assert _env_truthy("0") is False
        assert _env_truthy(None) is False

    def test_get_user_headers_missing_anon_key(self):
        from app.main import get_user_headers

        req = SimpleNamespace(headers={"authorization": "Bearer token"})
        with patch("app.main.SUPABASE_ANON_KEY", None):
            headers, err = get_user_headers(req)
        assert headers is None
        assert err is not None
        assert "SUPABASE_ANON_KEY" in err["message"]

    def test_get_user_id_missing_auth_returns_none(self):
        from app.main import get_user_id

        req = SimpleNamespace(headers={})
        assert get_user_id(req) is None

    def test_get_user_id_missing_url_returns_none(self):
        from app.main import get_user_id

        req = SimpleNamespace(headers={"authorization": "Bearer token"})
        with patch("app.main.SUPABASE_URL", None):
            assert get_user_id(req) is None

    def test_get_user_id_non_200_returns_none(self):
        from app.main import get_user_id

        req = SimpleNamespace(headers={"authorization": "Bearer token"})
        resp = MagicMock(status_code=401)
        with (
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.main.requests.get", return_value=resp),
        ):
            assert get_user_id(req) is None

    def test_get_user_id_uses_id_or_sub(self):
        from app.main import get_user_id

        req = SimpleNamespace(headers={"authorization": "Bearer token"})
        resp_id = MagicMock(status_code=200)
        resp_id.json.return_value = {"id": "user-id"}
        with (
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.main.requests.get", return_value=resp_id),
        ):
            assert get_user_id(req) == "user-id"

        resp_sub = MagicMock(status_code=200)
        resp_sub.json.return_value = {"sub": "user-sub"}
        with (
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.main.requests.get", return_value=resp_sub),
        ):
            assert get_user_id(req) == "user-sub"

    def test_get_user_id_non_dict_json_returns_none(self):
        from app.main import get_user_id

        req = SimpleNamespace(headers={"authorization": "Bearer token"})
        resp = MagicMock(status_code=200)
        resp.json.return_value = ["not-a-dict"]
        with (
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.main.requests.get", return_value=resp),
        ):
            assert get_user_id(req) is None

    def test_ensure_unique_invite_code_retries_then_succeeds(self):
        from app.main import ensure_unique_invite_code

        taken = MagicMock(status_code=200)
        taken.json.return_value = [{"id": "hh-1"}]
        free = MagicMock(status_code=200)
        free.json.return_value = []
        with (
            patch("app.main.generate_invite_code", side_effect=["KIT-AAAA", "KIT-BBBB"]),
            patch("app.main.requests.get", side_effect=[taken, free]) as mock_get,
        ):
            code = ensure_unique_invite_code()
        assert code == "KIT-BBBB"
        assert mock_get.call_count == 2

    def test_ensure_unique_invite_code_raises_after_ten_collisions(self):
        from app.main import ensure_unique_invite_code

        taken = MagicMock(status_code=200)
        taken.json.return_value = [{"id": "hh-1"}]
        with (
            patch("app.main.generate_invite_code", return_value="KIT-TAKEN"),
            patch("app.main.requests.get", return_value=taken),
        ):
            with pytest.raises(RuntimeError):
                ensure_unique_invite_code()

    def test_infer_default_expiration_days_hit_and_miss(self):
        from app.main import infer_default_expiration_days

        assert infer_default_expiration_days("whole milk") == 7
        assert infer_default_expiration_days("unknown ingredient") is None

    def test_verify_google_id_token_raises_when_client_id_missing(self):
        from app.main import verify_google_id_token

        with patch("app.main.GOOGLE_OAUTH_WEB_CLIENT_ID", None):
            with pytest.raises(HTTPException) as exc:
                verify_google_id_token("dummy-token")
        assert exc.value.status_code == 500
        assert "GOOGLE_OAUTH_WEB_CLIENT_ID" in exc.value.detail

    def test_verify_google_id_token_raises_on_invalid_token(self):
        from app.main import verify_google_id_token

        with (
            patch("app.main.GOOGLE_OAUTH_WEB_CLIENT_ID", "test-client-id"),
            patch("app.main.google_id_token.verify_oauth2_token", side_effect=ValueError),
        ):
            with pytest.raises(HTTPException) as exc:
                verify_google_id_token("invalid-token")
        assert exc.value.status_code == 401
        assert "Invalid Google ID token" in exc.value.detail

    def test_verify_google_id_token_rejects_bad_issuer(self):
        from app.main import verify_google_id_token

        bad_payload = {"iss": "https://malicious.example.com"}
        with (
            patch("app.main.GOOGLE_OAUTH_WEB_CLIENT_ID", "test-client-id"),
            patch("app.main.google_id_token.verify_oauth2_token", return_value=bad_payload),
        ):
            with pytest.raises(HTTPException) as exc:
                verify_google_id_token("token-with-bad-iss")
        assert exc.value.status_code == 401
        assert "issuer" in exc.value.detail.lower()

    def test_verify_google_id_token_accepts_valid_issuer_and_returns_payload(self):
        from app.main import verify_google_id_token

        good_payload = {"iss": "accounts.google.com", "sub": "user-123"}
        with (
            patch("app.main.GOOGLE_OAUTH_WEB_CLIENT_ID", "test-client-id"),
            patch("app.main.google_id_token.verify_oauth2_token", return_value=good_payload),
        ):
            result = verify_google_id_token("valid-token")
        assert result is good_payload

    def test_create_app_jwt_raises_when_secret_missing(self):
        from app.main import create_app_jwt

        with patch("app.main.APP_JWT_SECRET", None):
            with pytest.raises(HTTPException) as exc:
                create_app_jwt("user-123")
        assert exc.value.status_code == 500
        assert "APP_JWT_SECRET" in exc.value.detail

    def test_create_app_jwt_emits_valid_token_with_expected_claims(self):
        from app.main import create_app_jwt, jwt as app_jwt

        user_id = "user-xyz"
        secret = "test-secret"
        with (
            patch("app.main.APP_JWT_SECRET", secret),
            patch("app.main.APP_JWT_EXP_MINUTES", 60),
        ):
            token = create_app_jwt(user_id)

        decoded = app_jwt.decode(
            token,
            secret,
            algorithms=["HS256"],
            audience="kit-mobile",
            issuer="kit-backend",
        )
        assert decoded["sub"] == user_id
        assert decoded["iss"] == "kit-backend"
        assert decoded["aud"] == "kit-mobile"
        assert decoded["exp"] > decoded["iat"]

    def test_lifespan_skips_scheduler_when_disabled(self):
        import app.main as main_mod

        fake_scheduler = MagicMock()
        fake_scheduler.running = False

        async def _run():
            async with main_mod.lifespan(main_mod.app):
                pass

        with (
            patch.object(main_mod, "scheduler", fake_scheduler),
            patch("app.main.os.getenv", return_value="1"),
        ):
            asyncio.run(_run())

        fake_scheduler.start.assert_not_called()
        fake_scheduler.add_job.assert_not_called()
        fake_scheduler.shutdown.assert_not_called()

    def test_lifespan_starts_and_stops_scheduler_when_enabled(self):
        import app.main as main_mod

        fake_scheduler = MagicMock()
        fake_scheduler.running = True

        def fake_getenv(key, default=None):
            if key == "KIT_DISABLE_SCHEDULER":
                return "0"
            return default

        async def _run():
            async with main_mod.lifespan(main_mod.app):
                pass

        with (
            patch.object(main_mod, "scheduler", fake_scheduler),
            patch("app.main.os.getenv", side_effect=fake_getenv),
        ):
            asyncio.run(_run())

        fake_scheduler.start.assert_called_once()
        fake_scheduler.add_job.assert_called_once()
        fake_scheduler.shutdown.assert_called_once()


class TestGetUserRoleInHousehold:
    def test_returns_none_when_supabase_config_missing(self):
        from app.main import get_user_role_in_household

        with (
            patch("app.main.SUPABASE_KEY", None),
            patch("app.main.SUPABASE_URL", "http://test"),
        ):
            assert get_user_role_in_household("user-1", "hh-1") is None

    def test_returns_none_when_request_non_200(self):
        from app.main import get_user_role_in_household

        with (
            patch("app.main.SUPABASE_KEY", "key"),
            patch("app.main.SUPABASE_URL", "http://test"),
            patch("app.main.requests.get", return_value=_mock_get(500, {})),
        ):
            assert get_user_role_in_household("user-1", "hh-1") is None

    def test_returns_none_when_json_raises(self):
        from app.main import get_user_role_in_household

        resp = MagicMock(status_code=200)
        resp.json.side_effect = ValueError("bad json")
        with (
            patch("app.main.SUPABASE_KEY", "key"),
            patch("app.main.SUPABASE_URL", "http://test"),
            patch("app.main.requests.get", return_value=resp),
        ):
            assert get_user_role_in_household("user-1", "hh-1") is None

    def test_returns_none_when_empty_list(self):
        from app.main import get_user_role_in_household

        with (
            patch("app.main.SUPABASE_KEY", "key"),
            patch("app.main.SUPABASE_URL", "http://test"),
            patch("app.main.requests.get", return_value=_mock_get(200, [])),
        ):
            assert get_user_role_in_household("user-1", "hh-1") is None

    def test_returns_role_when_found(self):
        from app.main import get_user_role_in_household

        with (
            patch("app.main.SUPABASE_KEY", "key"),
            patch("app.main.SUPABASE_URL", "http://test"),
            patch(
                "app.main.requests.get",
                return_value=_mock_get(200, [{"role": "member"}]),
            ),
        ):
            assert get_user_role_in_household("user-1", "hh-1") == "member"


class TestDbHealthEdgeCases:
    def test_handles_json_value_error(self, client):
        resp = MagicMock(status_code=200)
        resp.json.side_effect = ValueError("bad json")
        with patch("app.main.requests.get", return_value=resp):
            r = client.get("/health/db")
        body = r.json()
        assert body["ok"] is True
        assert body["rows"] is None

    def test_rows_is_none_when_response_not_list(self, client):
        resp = MagicMock(status_code=200)
        resp.json.return_value = {"error": "unexpected"}
        with patch("app.main.requests.get", return_value=resp):
            r = client.get("/health/db")
        body = r.json()
        assert body["ok"] is True
        assert body["rows"] is None


class TestBarcodeProductEdgeCases:
    def test_handles_json_parse_error(self, client):
        resp = MagicMock(status_code=200)
        resp.json.side_effect = ValueError("bad json")
        with patch("app.main.requests.get", return_value=resp):
            r = client.get("/product/1234567890")
        assert r.json().get("error") is not None

    def test_product_key_not_dict_returns_not_found(self, client):
        with patch(
            "app.main.requests.get",
            return_value=_mock_get(200, {"status": 1, "product": "not-a-dict"}),
        ):
            r = client.get("/product/1234567890")
        assert r.json().get("error") == "Product not found"


class TestNotificationsCheckEdgeCases:
    def test_returns_error_on_exception(self, client):
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch(
                "app.main.check_and_notify_expiring_items",
                side_effect=RuntimeError("boom"),
            ),
        ):
            r = client.post("/notifications/check", headers={"Authorization": "Bearer x"})
        body = r.json()
        assert body["ok"] is False
        assert "boom" in body["message"]


class TestGetUserIdEdgeCases:
    def test_json_value_error_returns_none(self):
        from app.main import get_user_id

        req = SimpleNamespace(headers={"authorization": "Bearer token"})
        resp = MagicMock(status_code=200)
        resp.json.side_effect = ValueError("bad json")
        with (
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.main.requests.get", return_value=resp),
        ):
            assert get_user_id(req) is None


class TestEnsureUniqueInviteCodeEdgeCases:
    def test_skips_non_200_responses_then_succeeds(self):
        from app.main import ensure_unique_invite_code

        non_200 = MagicMock(status_code=500)
        free = MagicMock(status_code=200)
        free.json.return_value = []
        with (
            patch(
                "app.main.generate_invite_code",
                side_effect=["KIT-BAD1", "KIT-GOOD"],
            ),
            patch("app.main.requests.get", side_effect=[non_200, free]),
        ):
            code = ensure_unique_invite_code()
        assert code == "KIT-GOOD"

    def test_skips_json_error_then_succeeds(self):
        from app.main import ensure_unique_invite_code

        json_err = MagicMock(status_code=200)
        json_err.json.side_effect = ValueError("bad")
        free = MagicMock(status_code=200)
        free.json.return_value = []
        with (
            patch(
                "app.main.generate_invite_code",
                side_effect=["KIT-ERR1", "KIT-GOOD"],
            ),
            patch("app.main.requests.get", side_effect=[json_err, free]),
        ):
            code = ensure_unique_invite_code()
        assert code == "KIT-GOOD"


class TestAdditionalEndpoints:
    def test_recipe_information_requires_spoonacular_key(self, client):
        with patch("app.main.SPOONACULAR_API_KEY", ""):
            r = client.get("/recipes/123/information")
        assert r.json().get("ok") is False

    def test_recipe_information_handles_non_200(self, client):
        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.requests.get", return_value=_mock_get(502, {})),
        ):
            r = client.get("/recipes/123/information")
        body = r.json()
        assert body["ok"] is False
        assert body["status"] == 502

    def test_recipe_information_success(self, client):
        payload = {"id": 123, "title": "Pasta"}
        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.requests.get", return_value=_mock_get(200, payload)),
        ):
            r = client.get("/recipes/123/information")
        body = r.json()
        assert body["ok"] is True
        assert body["recipe"]["title"] == "Pasta"

    def test_pricing_estimate_success(self, client):
        with patch("app.main.get_estimated_price", return_value={"price": 4.25, "currency": "USD"}):
            r = client.get("/pricing/estimate", params={"name": "milk", "qty": 1, "unit": "gallon"})
        assert r.status_code == 200
        assert r.json()["price"] == pytest.approx(4.25)

    def test_pricing_estimate_handles_exception(self, client):
        with patch("app.main.get_estimated_price", side_effect=RuntimeError("BLS down")):
            r = client.get("/pricing/estimate", params={"name": "milk", "qty": 1, "unit": "gallon"})
        assert r.status_code == 200
        assert r.json() == {"price": 0.0, "currency": "USD"}


class TestGoogleAuthEndpoint:
    def _disable_https_env(self):
        def fake_getenv(key, default=None):
            if key == "KIT_REQUIRE_HTTPS":
                return "0"
            return default

        return fake_getenv

    def test_auth_google_requires_https_by_default(self, client):
        # When KIT_REQUIRE_HTTPS is enabled, non-HTTPS calls are rejected.
        with patch("app.main.os.getenv", return_value="1"):
            r = client.post("/auth/google", json={"id_token": "x" * 20})
        assert r.status_code == 403
        body = r.json()
        assert body["detail"] == "HTTPS is required"

    def test_auth_google_401_when_sub_missing(self, client):
        # HTTPS requirement disabled so we exercise the ID token path.
        def fake_getenv(key, default=None):
            if key == "KIT_REQUIRE_HTTPS":
                return "0"
            return default

        with (
            patch("app.main.os.getenv", side_effect=fake_getenv),
            patch("app.main.verify_google_id_token", return_value={"email": "user@example.com"}),
        ):
            r = client.post("/auth/google", json={"id_token": "x" * 20})
        assert r.status_code == 401
        assert "sub" in r.json().get("detail", "").lower()

    def test_auth_google_creates_new_user_and_returns_token(self, client):
        import app.main as main_mod

        payload = {
            "sub": "google-123",
            "email": "new@example.com",
            "name": "New User",
            "picture": "https://example.com/avatar.png",
        }

        def fake_getenv(key, default=None):
            if key == "KIT_REQUIRE_HTTPS":
                return "0"
            return default

        with (
            patch("app.main.os.getenv", side_effect=fake_getenv),
            patch("app.main.verify_google_id_token", return_value=payload),
            patch("app.main.create_app_jwt", return_value="token-123"),
            patch.object(main_mod, "APP_USERS", {}),
        ):
            r = client.post("/auth/google", json={"id_token": "x" * 20})

        assert r.status_code == 200
        body = r.json()
        assert body["ok"] is True
        assert body["is_new_user"] is True
        assert body["user"]["id"] == "google-123"
        assert body["user"]["email"] == "new@example.com"
        assert body["token"] == "token-123"
        assert body["token_type"] == "bearer"

    def test_auth_google_reuses_existing_user(self, client):
        import app.main as main_mod

        existing_user = {
            "id": "google-123",
            "email": "existing@example.com",
            "name": "Existing User",
            "picture": None,
            "created_at": "2025-01-01T00:00:00Z",
        }
        payload = {
            "sub": "google-123",
            "email": "new@example.com",
            "name": "New Name",
            "picture": "https://example.com/avatar.png",
        }

        def fake_getenv(key, default=None):
            if key == "KIT_REQUIRE_HTTPS":
                return "0"
            return default

        with (
            patch("app.main.os.getenv", side_effect=fake_getenv),
            patch("app.main.verify_google_id_token", return_value=payload),
            patch("app.main.create_app_jwt", return_value="token-456"),
            patch.object(main_mod, "APP_USERS", {"google-123": existing_user}),
        ):
            r = client.post("/auth/google", json={"id_token": "x" * 20})

        assert r.status_code == 200
        body = r.json()
        assert body["ok"] is True
        assert body["is_new_user"] is False
        # Existing user record is reused rather than overwritten.
        assert body["user"]["email"] == "existing@example.com"
        assert body["token"] == "token-456"
