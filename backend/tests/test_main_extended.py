"""Extended API tests for app.main — high-value untested endpoints + structural checks.

Covers:
  - GET /households/{id}/stats/last-7-days
  - GET /households/{id}/recipes/expiring
  - GET /product/{barcode}
  - PATCH /households/{id}/invite-code
  - POST /notifications/check
  - GET /notifications/status
  - Structural: duplicate route registration guard
"""

import asyncio
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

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
