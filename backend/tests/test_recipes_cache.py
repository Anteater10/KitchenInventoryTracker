"""Tests for recipe caching and Spoonacular quota tracking."""

import time
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

from app.api import recipes as recipes_mod


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _mock_resp(status: int, body):
    m = MagicMock()
    m.status_code = status
    m.json.return_value = body
    m.text = str(body)
    return m


@pytest.fixture(autouse=True)
def clear_caches():
    """Reset all module-level caches and quota state between tests."""
    recipes_mod._search_cache.clear()
    recipes_mod._by_ingredients_cache.clear()
    recipes_mod._recipe_info_cache.clear()
    recipes_mod._api_call_count = 0
    recipes_mod._api_call_day = ""
    yield


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


class TestSearchCacheHit:
    def test_second_call_returns_cached_result(self, client):
        """Calling /recipes/search twice with the same query should hit the Spoonacular
        API only once and return cached results on the second call."""
        spoonacular_response = {
            "results": [{"id": 1, "title": "Pasta Primavera"}],
        }

        call_count = {"n": 0}

        def get_side_effect(url, **kwargs):
            if "complexSearch" in url:
                call_count["n"] += 1
                return _mock_resp(200, spoonacular_response)
            return _mock_resp(200, {})

        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
        ):
            r1 = client.get("/recipes/search", params={"query": "pasta", "number": "5"})
            r2 = client.get("/recipes/search", params={"query": "pasta", "number": "5"})

        body1 = r1.json()
        body2 = r2.json()

        assert body1["ok"] is True
        assert len(body1["results"]) == 1
        assert body1["results"][0]["title"] == "Pasta Primavera"
        assert body2["ok"] is True
        assert body2.get("cached") is True
        assert body2["results"] == body1["results"]
        assert call_count["n"] == 1  # Spoonacular called only once

    def test_different_queries_are_cached_separately(self, client):
        """Different queries should produce separate cache entries."""

        def get_side_effect(url, **kwargs):
            query = kwargs.get("params", {}).get("query", "")
            return _mock_resp(200, {"results": [{"id": 1, "title": query}]})

        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
        ):
            r1 = client.get("/recipes/search", params={"query": "pasta", "number": "5"})
            r2 = client.get("/recipes/search", params={"query": "salad", "number": "5"})

        assert r1.json()["ok"] is True
        assert r2.json()["ok"] is True
        # Both should be fresh (no "cached" key)
        assert r1.json().get("cached") is None
        assert r2.json().get("cached") is None

    def test_cache_expires_after_ttl(self, client):
        """After the TTL expires, the cache should miss and hit Spoonacular again."""
        spoonacular_response = {"results": [{"id": 1, "title": "Soup"}]}

        call_count = {"n": 0}

        def get_side_effect(url, **kwargs):
            if "complexSearch" in url:
                call_count["n"] += 1
                return _mock_resp(200, spoonacular_response)
            return _mock_resp(200, {})

        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
        ):
            # First call — populates cache
            client.get("/recipes/search", params={"query": "soup", "number": "5"})
            assert call_count["n"] == 1

            # Expire the cache entry manually
            cache_key = "soup:5"
            recipes_mod._search_cache[cache_key]["expires_at"] = time.time() - 1

            # Second call — cache expired, should hit API again
            r2 = client.get("/recipes/search", params={"query": "soup", "number": "5"})

        assert call_count["n"] == 2
        assert r2.json().get("cached") is None


class TestByIngredientsCacheHit:
    def test_second_call_returns_cached_result(self, client):
        """Calling /recipes/by-ingredients/scored twice should hit Spoonacular once."""

        call_count = {"spoonacular": 0, "supabase": 0}

        inventory_items = [
            {
                "id": "i1",
                "canonical_name": "chicken",
                "display_name": "Chicken",
                "expiration_date": "2099-12-31",
            }
        ]
        spoonacular_recipes = [
            {
                "id": 10,
                "title": "Chicken Soup",
                "usedIngredients": [{"name": "chicken", "amount": 1, "unit": "lb"}],
                "missedIngredients": [],
                "usedIngredientCount": 1,
                "missedIngredientCount": 0,
            }
        ]

        def get_side_effect(url, **kwargs):
            if "inventory_items" in url:
                call_count["supabase"] += 1
                return _mock_resp(200, inventory_items)
            if "findByIngredients" in url:
                call_count["spoonacular"] += 1
                return _mock_resp(200, spoonacular_recipes)
            return _mock_resp(200, [])

        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
        ):
            r1 = client.get(
                "/recipes/by-ingredients/scored",
                params={"household_id": "hh-1", "ingredients": "chicken", "number": "10"},
            )
            r2 = client.get(
                "/recipes/by-ingredients/scored",
                params={"household_id": "hh-1", "ingredients": "chicken", "number": "10"},
            )

        body1 = r1.json()
        body2 = r2.json()

        assert body1["ok"] is True
        assert body2["ok"] is True
        assert body2.get("cached") is True
        assert body2["results"] == body1["results"]
        # Spoonacular called once; Supabase called twice (inventory always fresh)
        assert call_count["spoonacular"] == 1
        assert call_count["supabase"] == 2


class TestQuotaTracking:
    def test_search_blocked_when_over_quota(self, client):
        """When the daily call count exceeds the limit, search should return an error."""
        from datetime import date

        recipes_mod._api_call_count = recipes_mod.SPOONACULAR_DAILY_LIMIT
        recipes_mod._api_call_day = date.today().isoformat()

        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.api.recipes.requests.get") as mget,
        ):
            r = client.get("/recipes/search", params={"query": "pizza", "number": "5"})
            # Spoonacular should never have been called
            spoonacular_calls = [c for c in mget.call_args_list if "spoonacular" in str(c)]
            assert len(spoonacular_calls) == 0

        body = r.json()
        assert body["ok"] is False
        assert "quota" in body["message"].lower()

    def test_by_ingredients_blocked_when_over_quota(self, client):
        """When over quota, by-ingredients should still fetch inventory but block Spoonacular."""
        from datetime import date

        recipes_mod._api_call_count = recipes_mod.SPOONACULAR_DAILY_LIMIT
        recipes_mod._api_call_day = date.today().isoformat()

        inventory_items = [
            {"id": "i1", "canonical_name": "egg", "display_name": "Eggs", "expiration_date": None}
        ]

        def get_side_effect(url, **kwargs):
            if "inventory_items" in url:
                return _mock_resp(200, inventory_items)
            # This should not be reached
            return _mock_resp(200, [])

        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
        ):
            r = client.get(
                "/recipes/by-ingredients/scored",
                params={"household_id": "hh-1", "ingredients": "eggs", "number": "5"},
            )

        body = r.json()
        assert body["ok"] is False
        assert "quota" in body["message"].lower()

    def test_quota_increments_per_api_call(self, client):
        """Each search call should increment the quota counter."""
        assert recipes_mod._api_call_count == 0

        def get_side_effect(url, **kwargs):
            return _mock_resp(200, {"results": []})

        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
        ):
            client.get("/recipes/search", params={"query": "a", "number": "5"})
            client.get("/recipes/search", params={"query": "b", "number": "5"})

        # Two unique searches = 2 API calls
        assert recipes_mod._api_call_count == 2

    def test_quota_resets_on_new_day(self):
        """Quota counter should reset when the date changes."""
        recipes_mod._api_call_count = 100
        recipes_mod._api_call_day = "2020-01-01"

        result = recipes_mod._check_and_increment_quota()
        assert result is None  # No error — counter reset
        assert recipes_mod._api_call_count == 1


class TestQuotaEndpoint:
    def test_returns_quota_info(self, client):
        """GET /recipes/quota should return current usage."""
        from datetime import date

        recipes_mod._api_call_count = 42
        recipes_mod._api_call_day = date.today().isoformat()

        r = client.get("/recipes/quota")
        body = r.json()

        assert body["ok"] is True
        assert body["calls_today"] == 42
        assert body["daily_limit"] == 150
        assert body["warning_threshold"] == recipes_mod.SPOONACULAR_DAILY_LIMIT

    def test_returns_zero_when_no_calls_today(self, client):
        """If no calls have been made today, calls_today should be 0."""
        recipes_mod._api_call_count = 50
        recipes_mod._api_call_day = "1999-01-01"  # stale day

        r = client.get("/recipes/quota")
        body = r.json()

        assert body["ok"] is True
        assert body["calls_today"] == 0


class TestFetchRecipeInfoQuota:
    def test_recipe_info_returns_none_when_over_quota(self, client):
        """_fetch_recipe_information should return (None, None) when over quota."""
        from datetime import date

        recipes_mod._api_call_count = recipes_mod.SPOONACULAR_DAILY_LIMIT
        recipes_mod._api_call_day = date.today().isoformat()

        with patch("app.api.recipes.requests.get") as mget:
            recipe, status = recipes_mod._fetch_recipe_information(999)
            assert mget.call_count == 0

        assert recipe is None
        assert status is None
