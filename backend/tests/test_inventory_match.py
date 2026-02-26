"""Unit tests for app.services.inventory_match."""

import pytest

from app.services.inventory_match import (
    build_inventory_index,
    enrich_findbyingredients_recipe,
    find_inventory_match,
    score_and_sort_findbyingredients,
)


class TestFindInventoryMatch:
    def test_exact_match(self):
        index = {"milk": {"id": "1", "canonical_name": "milk"}}
        assert find_inventory_match("milk", index) == {
            "id": "1",
            "canonical_name": "milk",
        }

    def test_no_match_empty_index(self):
        assert find_inventory_match("milk", {}) is None

    def test_no_match_missing_key(self):
        index = {"eggs": {"id": "1"}}
        assert find_inventory_match("milk", index) is None

    def test_substring_match_key_in_name(self):
        index = {"milk": {"id": "1"}}
        assert find_inventory_match("whole milk", index) == {"id": "1"}

    def test_substring_match_name_in_key(self):
        index = {"whole milk": {"id": "1"}}
        assert find_inventory_match("milk", index) == {"id": "1"}


class TestBuildInventoryIndex:
    def test_empty_list_returns_empty_dict(self):
        assert build_inventory_index([]) == {}

    def test_single_item_by_canonical_name(self):
        items = [
            {
                "canonical_name": "milk",
                "display_name": "Milk",
                "expiration_date": "2025-03-01",
            }
        ]
        idx = build_inventory_index(items)
        assert "milk" in idx
        assert idx["milk"]["canonical_name"] == "milk"

    def test_keeps_earliest_expiring_batch(self):
        items = [
            {"canonical_name": "milk", "expiration_date": "2025-03-10"},
            {"canonical_name": "milk", "expiration_date": "2025-03-01"},
        ]
        idx = build_inventory_index(items)
        assert idx["milk"]["expiration_date"] == "2025-03-01"

    def test_uses_display_name_when_canonical_missing(self):
        items = [{"display_name": "Milk", "expiration_date": "2025-03-01"}]
        idx = build_inventory_index(items)
        assert "milk" in idx


class TestEnrichFindbyingredientsRecipe:
    def test_adds_kit_match_with_used_and_missing(self):
        recipe = {
            "id": 1,
            "title": "Pasta",
            "usedIngredients": [{"name": "milk", "original": "milk"}],
            "missedIngredients": [{"name": "cream"}],
        }
        index = {"milk": {"expiration_date": "2025-03-01"}}
        out = enrich_findbyingredients_recipe(recipe, index)
        assert "kit_match" in out
        assert out["kit_match"]["used_count"] == 1
        assert out["kit_match"]["missed_count"] == 1
        assert "milk" in out["kit_match"]["uses"]
        assert "cream" in out["kit_match"]["missing"]

    def test_match_ratio_and_score_present(self):
        recipe = {
            "usedIngredients": [{"name": "milk"}],
            "missedIngredients": [],
        }
        index = {"milk": {}}
        out = enrich_findbyingredients_recipe(recipe, index)
        assert out["kit_match"]["match_ratio"] == 1.0
        assert "score" in out["kit_match"]


class TestScoreAndSortFindbyingredients:
    def test_returns_sorted_by_score_desc(self):
        recipes = [
            {"id": 1, "usedIngredients": [], "missedIngredients": [{"name": "x"}]},
            {"id": 2, "usedIngredients": [{"name": "milk"}], "missedIngredients": []},
        ]
        inventory = [{"canonical_name": "milk", "expiration_date": "2025-03-01"}]
        result = score_and_sort_findbyingredients(recipes, inventory)
        assert len(result) == 2
        # Better match (id 2) should be first
        assert result[0]["id"] == 2
        assert result[0]["kit_match"]["used_count"] == 1

    def test_empty_recipes_returns_empty_list(self):
        assert score_and_sort_findbyingredients([], []) == []
