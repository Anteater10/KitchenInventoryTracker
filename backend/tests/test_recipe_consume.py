"""Tests for POST /recipes/{recipe_id}/consume endpoint.

Covers auth, role checking, error handling, batch consumption,
partial splits, earliest-expiring-first logic, unit conversion,
scaling, and matched_ingredients override.
"""

from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

from app.api.recipes import _recipe_info_cache

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_AUTH_HEADERS = {"apikey": "x", "Authorization": "Bearer x"}
_USER_HEADERS_OK = (_AUTH_HEADERS, None)
_FAKE_JWT = "Bearer fake-jwt"


def _mock_resp(status: int, body):
    m = MagicMock()
    m.status_code = status
    m.json.return_value = body
    m.text = str(body)
    return m


RECIPE_INFO = {
    "id": 100,
    "title": "Test Recipe",
    "servings": 2,
    "extendedIngredients": [
        {"name": "milk", "amount": 2, "unit": "cups"},
        {"name": "flour", "amount": 200, "unit": "g"},
    ],
}

INVENTORY_ROWS = [
    {
        "id": "batch-1",
        "household_id": "hh-1",
        "canonical_name": "milk",
        "display_name": "Whole Milk",
        "category": "dairy",
        "category_id": "cat-1",
        "quantity": 1000,
        "unit": "ml",
        "purchase_date": "2025-03-01",
        "expiration_date": "2025-03-10",
        "created_by": "user-123",
    },
    {
        "id": "batch-2",
        "household_id": "hh-1",
        "canonical_name": "milk",
        "display_name": "Whole Milk",
        "category": "dairy",
        "category_id": "cat-1",
        "quantity": 500,
        "unit": "ml",
        "purchase_date": "2025-03-03",
        "expiration_date": "2025-03-15",
        "created_by": "user-123",
    },
    {
        "id": "batch-3",
        "household_id": "hh-1",
        "canonical_name": "flour",
        "display_name": "All-Purpose Flour",
        "category": "baking",
        "category_id": "cat-2",
        "quantity": 500,
        "unit": "g",
        "purchase_date": "2025-03-01",
        "expiration_date": "2025-06-01",
        "created_by": "user-123",
    },
]


@pytest.fixture(autouse=True)
def clear_recipe_cache():
    _recipe_info_cache.clear()
    yield
    _recipe_info_cache.clear()


def _consume_patches(**overrides):
    """Return a context manager stack with standard consume-endpoint patches.

    Callers can override specific patches via keyword args.
    """
    from contextlib import ExitStack

    defaults = {
        "app.main.get_user_headers": MagicMock(return_value=_USER_HEADERS_OK),
        "app.main.get_user_id": MagicMock(return_value="user-123"),
        "app.main.get_user_role_in_household": MagicMock(return_value="member"),
        "app.main.SPOONACULAR_API_KEY": "test-key",
        "app.main.SUPABASE_URL": "https://test.supabase.co",
        "app.main.SUPABASE_KEY": "test-key",
    }
    defaults.update(overrides)

    stack = ExitStack()
    mocks = {}
    for target, value in defaults.items():
        if callable(value) and not isinstance(value, str):
            mocks[target] = stack.enter_context(patch(target, value))
        else:
            mocks[target] = stack.enter_context(patch(target, value))
    return stack, mocks


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


class TestConsumeRecipe:
    """POST /recipes/{recipe_id}/consume"""

    def test_401_no_auth(self, client):
        with patch(
            "app.main.get_user_headers",
            return_value=(None, {"ok": False, "message": "Missing Authorization header"}),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
            )
        assert r.status_code == 401

    def test_403_viewer_role(self, client):
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="viewer"),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        assert r.status_code == 403
        assert "Viewers" in r.json()["message"]

    def test_missing_spoonacular_key(self, client):
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", ""),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["ok"] is False
        assert "SPOONACULAR" in body["message"]

    def test_502_recipe_info_fetch_fails(self, client):
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.api.recipes.requests.get", return_value=_mock_resp(502, {})),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        assert r.status_code == 502
        assert r.json()["ok"] is False

    def test_502_inventory_fetch_fails(self, client):
        def side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, RECIPE_INFO)
            return _mock_resp(500, {"error": "db down"})

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=side_effect),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        assert r.status_code == 502

    def test_empty_ingredients(self, client):
        recipe_no_ingredients = {**RECIPE_INFO, "extendedIngredients": []}

        def side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, recipe_no_ingredients)
            return _mock_resp(200, INVENTORY_ROWS)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=side_effect),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["ok"] is True
        assert body["inventory_updates"] == []

    def test_single_batch_full_consumption(self, client):
        """Recipe needs exactly 500g flour, inventory has 500g → fully consumed."""
        recipe = {
            **RECIPE_INFO,
            "extendedIngredients": [{"name": "flour", "amount": 500, "unit": "g"}],
        }
        inv = [INVENTORY_ROWS[2]]  # batch-3: 500g flour

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, recipe)
            return _mock_resp(200, inv)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
            patch("app.api.recipes.requests.patch", return_value=_mock_resp(200, [{}])),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["ok"] is True
        updates = body["inventory_updates"]
        assert len(updates) == 1
        assert updates[0]["action"] == "marked_consumed"
        assert updates[0]["item_id"] == "batch-3"

    def test_partial_consumption_splits_batch(self, client):
        """Recipe needs 100g flour, inventory has 500g → split into consumed + remaining."""
        recipe = {
            **RECIPE_INFO,
            "extendedIngredients": [{"name": "flour", "amount": 100, "unit": "g"}],
        }
        inv = [INVENTORY_ROWS[2]]  # batch-3: 500g flour

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, recipe)
            return _mock_resp(200, inv)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
            patch("app.api.recipes.requests.patch", return_value=_mock_resp(200, [{}])),
            patch(
                "app.api.recipes.requests.post",
                return_value=_mock_resp(201, [{"id": "batch-3-remainder"}]),
            ),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["ok"] is True
        updates = body["inventory_updates"]
        assert len(updates) == 1
        assert updates[0]["action"] == "split_partial_consumption"
        assert updates[0]["remaining_quantity"] == pytest.approx(400, abs=1)
        assert updates[0]["remaining_item_id"] == "batch-3-remainder"

    def test_multi_batch_earliest_expiring_first(self, client):
        """With two milk batches, the earlier-expiring one (batch-1) is consumed first."""
        recipe = {
            **RECIPE_INFO,
            "extendedIngredients": [{"name": "milk", "amount": 100, "unit": "ml"}],
        }
        inv = [INVENTORY_ROWS[0], INVENTORY_ROWS[1]]  # batch-1 (exp 03-10) + batch-2 (exp 03-15)

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, recipe)
            return _mock_resp(200, inv)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
            patch("app.api.recipes.requests.patch", return_value=_mock_resp(200, [{}])) as mpatch,
            patch(
                "app.api.recipes.requests.post",
                return_value=_mock_resp(201, [{"id": "batch-1-remainder"}]),
            ),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["ok"] is True
        # Only batch-1 should be touched (100ml << 1000ml)
        updates = body["inventory_updates"]
        assert len(updates) == 1
        assert updates[0]["item_id"] == "batch-1"

    def test_unit_kind_mismatch_skips_ingredient(self, client):
        """Recipe wants milk in cups (volume) but inventory only has it in grams (mass) → skipped."""
        recipe = {
            **RECIPE_INFO,
            "extendedIngredients": [{"name": "milk", "amount": 1, "unit": "cups"}],
        }
        # Inventory with milk in grams (mass) instead of ml (volume)
        mass_milk = {**INVENTORY_ROWS[0], "unit": "g", "quantity": 500}
        inv = [mass_milk]

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, recipe)
            return _mock_resp(200, inv)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        skipped = body["ingredients_skipped"]
        reasons = [s["reason"] for s in skipped]
        assert "unit_kind_mismatch" in reasons

    def test_ingredient_not_in_inventory_skipped(self, client):
        """Recipe needs truffle oil which isn't in inventory → skipped."""
        recipe = {
            **RECIPE_INFO,
            "extendedIngredients": [{"name": "truffle oil", "amount": 1, "unit": "tbsp"}],
        }

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, recipe)
            return _mock_resp(200, INVENTORY_ROWS)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        skipped = body["ingredients_skipped"]
        assert any(s["reason"] == "not_found_in_inventory" for s in skipped)

    def test_scaling_factor(self, client):
        """Recipe serves 2, request 4 servings → scale = 2.0."""
        recipe = {
            **RECIPE_INFO,
            "extendedIngredients": [{"name": "flour", "amount": 100, "unit": "g"}],
        }
        inv = [INVENTORY_ROWS[2]]  # 500g flour

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, recipe)
            return _mock_resp(200, inv)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
            patch("app.api.recipes.requests.patch", return_value=_mock_resp(200, [{}])),
            patch(
                "app.api.recipes.requests.post",
                return_value=_mock_resp(201, [{"id": "remainder"}]),
            ),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 4},
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["scale_factor"] == pytest.approx(2.0)
        # Scaled need = 200g from 500g → partial split with 300g remaining
        applied = body["ingredients_applied"]
        assert len(applied) == 1
        assert applied[0]["requested_amount"] == pytest.approx(200, abs=1)

    def test_matched_ingredients_override(self, client):
        """When matched_ingredients is provided, it's used instead of extendedIngredients."""
        recipe = {**RECIPE_INFO}
        matched = [{"name": "flour", "amount": 50, "unit": "g"}]
        inv = [INVENTORY_ROWS[2]]  # 500g flour

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, recipe)
            return _mock_resp(200, inv)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
            patch("app.api.recipes.requests.patch", return_value=_mock_resp(200, [{}])),
            patch(
                "app.api.recipes.requests.post",
                return_value=_mock_resp(201, [{"id": "remainder"}]),
            ),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={
                    "household_id": "hh-1",
                    "servings": 2,
                    "matched_ingredients": matched,
                },
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["ingredient_source"] == "matched_ingredients"
        # Only flour should be applied (from matched), not milk (from extendedIngredients)
        applied_names = [a["ingredient"] for a in body["ingredients_applied"]]
        assert "flour" in applied_names
        assert "milk" not in applied_names

    def test_supabase_patch_failure_recorded(self, client):
        """When Supabase PATCH fails, the error is recorded in update_errors."""
        recipe = {
            **RECIPE_INFO,
            "extendedIngredients": [{"name": "flour", "amount": 500, "unit": "g"}],
        }
        inv = [INVENTORY_ROWS[2]]

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, recipe)
            return _mock_resp(200, inv)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
            patch("app.api.recipes.requests.patch", return_value=_mock_resp(500, {"error": "db"})),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["ok"] is False
        assert len(body["update_errors"]) > 0
        assert body["update_errors"][0]["reason"] == "failed_to_mark_consumed"


class TestItemDeductions:
    """Tests for the item_deductions path in POST /recipes/{recipe_id}/consume."""

    def test_item_deductions_full_consumption_marks_consumed(self, client):
        """item_deductions with full consumption of a batch marks it consumed."""

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, RECIPE_INFO)
            return _mock_resp(200, INVENTORY_ROWS)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
            patch("app.api.recipes.requests.patch", return_value=_mock_resp(200, [{}])),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={
                    "household_id": "hh-1",
                    "servings": 2,
                    "item_deductions": [
                        # batch-3 has 500g flour; deduct all of it
                        {"item_id": "batch-3", "amount": 500, "unit": "g"},
                    ],
                },
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["ok"] is True
        updates = body["inventory_updates"]
        assert len(updates) == 1
        assert updates[0]["item_id"] == "batch-3"
        assert updates[0]["action"] == "marked_consumed"

    def test_item_deductions_partial_consumption_splits_batch(self, client):
        """item_deductions with partial consumption of a batch splits it into consumed + remaining."""

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, RECIPE_INFO)
            return _mock_resp(200, INVENTORY_ROWS)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
            patch("app.api.recipes.requests.patch", return_value=_mock_resp(200, [{}])),
            patch(
                "app.api.recipes.requests.post",
                return_value=_mock_resp(201, [{"id": "batch-3-remainder"}]),
            ),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={
                    "household_id": "hh-1",
                    "servings": 2,
                    "item_deductions": [
                        # batch-3 has 500g flour; deduct only 100g → split
                        {"item_id": "batch-3", "amount": 100, "unit": "g"},
                    ],
                },
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["ok"] is True
        updates = body["inventory_updates"]
        assert len(updates) == 1
        assert updates[0]["item_id"] == "batch-3"
        assert updates[0]["action"] == "split_partial_consumption"
        assert updates[0]["remaining_quantity"] == pytest.approx(400, abs=1)
        assert updates[0]["remaining_item_id"] == "batch-3-remainder"

    def test_item_deductions_invalid_item_id_skipped_gracefully(self, client):
        """item_deductions with an item_id not in the household inventory is skipped gracefully."""

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, RECIPE_INFO)
            return _mock_resp(200, INVENTORY_ROWS)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={
                    "household_id": "hh-1",
                    "servings": 2,
                    "item_deductions": [
                        # no such item in inventory
                        {"item_id": "nonexistent-batch", "amount": 100, "unit": "g"},
                    ],
                },
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        # Should succeed but with no inventory changes
        assert body["ok"] is True
        assert body["inventory_updates"] == []

    def test_item_deductions_bypasses_name_matching(self, client):
        """When item_deductions is provided, name-matching is bypassed entirely.

        Send matched_ingredients with a name that would NOT match any inventory
        item, but provide a valid item_deductions entry with a real item_id.
        The deduction should succeed because item_deductions path doesn't name-match.
        """

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, RECIPE_INFO)
            return _mock_resp(200, INVENTORY_ROWS)

        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
            patch("app.api.recipes.requests.patch", return_value=_mock_resp(200, [{}])),
            patch(
                "app.api.recipes.requests.post",
                return_value=_mock_resp(201, [{"id": "batch-3-remainder"}]),
            ),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={
                    "household_id": "hh-1",
                    "servings": 2,
                    # matched_ingredients has a name that would never match inventory
                    "matched_ingredients": [
                        {"name": "xyzzy-no-such-ingredient", "amount": 100, "unit": "g"}
                    ],
                    # but item_deductions has a valid batch ID
                    "item_deductions": [
                        {"item_id": "batch-3", "amount": 100, "unit": "g"},
                    ],
                },
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["ok"] is True
        # The deduction went through via item_deductions, not via name-matching
        updates = body["inventory_updates"]
        assert len(updates) == 1
        assert updates[0]["item_id"] == "batch-3"

    def test_item_deductions_empty_falls_back_to_name_matching(self, client):
        """When item_deductions is absent or empty, the existing name-matching path is used."""
        recipe = {
            **RECIPE_INFO,
            "extendedIngredients": [{"name": "flour", "amount": 500, "unit": "g"}],
        }
        inv = [INVENTORY_ROWS[2]]  # 500g flour

        def get_side_effect(url, **kwargs):
            if "spoonacular" in url:
                return _mock_resp(200, recipe)
            return _mock_resp(200, inv)

        # No item_deductions field at all → falls back to name-matching
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
            patch("app.api.recipes.requests.patch", return_value=_mock_resp(200, [{}])),
        ):
            r = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2},
                headers={"Authorization": _FAKE_JWT},
            )
        body = r.json()
        assert body["ok"] is True
        updates = body["inventory_updates"]
        # Name-matching should find flour and mark it consumed
        assert len(updates) == 1
        assert updates[0]["item_id"] == "batch-3"
        assert updates[0]["action"] == "marked_consumed"

        # Empty list also falls back to name-matching
        with (
            patch("app.main.get_user_headers", return_value=_USER_HEADERS_OK),
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.SUPABASE_URL", "https://test.supabase.co"),
            patch("app.api.recipes.requests.get", side_effect=get_side_effect),
            patch("app.api.recipes.requests.patch", return_value=_mock_resp(200, [{}])),
        ):
            r2 = client.post(
                "/recipes/100/consume",
                json={"household_id": "hh-1", "servings": 2, "item_deductions": []},
                headers={"Authorization": _FAKE_JWT},
            )
        body2 = r2.json()
        assert body2["ok"] is True
        updates2 = body2["inventory_updates"]
        assert len(updates2) == 1
        assert updates2[0]["item_id"] == "batch-3"
