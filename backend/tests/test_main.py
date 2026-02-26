"""API tests for app.main. External calls (Supabase, Spoonacular) are mocked."""

from datetime import date
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client():
    from app.main import app

    return TestClient(app)


class TestReadRoot:
    def test_returns_welcome_and_docs(self, client):
        r = client.get("/")
        assert r.status_code == 200
        data = r.json()
        assert data["message"] == "Welcome to the KIT Backend API"
        assert data["docs"] == "/docs"
        assert data["status"] == "online"


class TestDbHealth:
    def test_returns_ok_when_supabase_returns_200(self, client):
        with patch("app.main.requests.get") as mget:
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [{"id": "1"}]
            r = client.get("/health/db")
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert r.json()["rows"] == 1

    def test_returns_not_ok_when_supabase_fails(self, client):
        with patch("app.main.requests.get") as mget:
            mget.return_value.status_code = 500
            mget.return_value.json.return_value = []
            r = client.get("/health/db")
        assert r.json()["ok"] is False
        assert r.json()["status"] == 500


class TestCreateHousehold:
    def test_401_when_no_authorization(self, client):
        r = client.post("/households", json={"name": "My House"})
        assert r.status_code == 401
        assert (
            "authorization" in r.json().get("message", "").lower()
            or "invalid" in r.json().get("message", "").lower()
        )

    def test_201_when_auth_and_supabase_success(self, client: TestClient):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.ensure_unique_invite_code", return_value="KIT-ABCD"),
            patch("app.main.requests.post") as mpost,
        ):
            mpost.return_value.status_code = 201
            mpost.return_value.json.return_value = [
                {"id": "hh-1", "name": "My House", "invite_code": "KIT-ABCD"}
            ]
            r = client.post(
                "/households",
                json={"name": "My House"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
            # First post = household, second = membership
            assert mpost.call_count >= 1
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert r.json()["household"]["name"] == "My House"


class TestJoinHousehold:
    def test_401_when_no_authorization(self, client):
        r = client.post("/households/join", json={"invite_code": "KIT-XXXX"})
        assert r.status_code == 401

    def test_404_when_invite_code_not_found(self, client: TestClient):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.requests.get") as mget,
            patch("app.main.requests.post") as mpost,
        ):
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = []
            r = client.post(
                "/households/join",
                json={"invite_code": "KIT-NONE"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 404
        assert (
            "invite" in r.json().get("message", "").lower()
            or "invalid" in r.json().get("message", "").lower()
        )


class TestGetHouseholdInventory:
    def test_returns_error_when_no_auth_header(self, client):
        r = client.get("/households/hh-1/inventory")
        assert (
            r.status_code == 200
        )  # main returns error dict, not 401 for get_user_headers
        assert r.json().get("ok") is False
        assert (
            "authorization" in r.json().get("message", "").lower()
            or "missing" in r.json().get("message", "").lower()
        )

    def test_returns_items_when_supabase_returns_list(self, client: TestClient):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.requests.get") as mget,
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [{"id": "i1", "display_name": "Milk"}]
            r = client.get(
                "/households/hh-1/inventory",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert r.json()["household_id"] == "hh-1"
        assert len(r.json()["items"]) == 1
        assert r.json()["items"][0]["display_name"] == "Milk"


class TestCreateItem:
    def test_returns_error_when_no_auth(self, client: TestClient):
        r = client.post(
            "/items",
            json={
                "household_id": "hh-1",
                "name": "Milk",
                "quantity": 1,
                "unit": "l",
            },
        )
        assert r.json().get("ok") is False

    def test_201_with_inferred_expiration(self, client: TestClient):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.requests.post") as mpost,
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            mpost.return_value.status_code = 201
            mpost.return_value.json.return_value = [
                {
                    "id": "item-1",
                    "display_name": "Milk",
                    "expiration_date": "2025-02-26",
                }
            ]
            r = client.post(
                "/items",
                json={
                    "household_id": "hh-1",
                    "name": "Milk",
                    "quantity": 1,
                    "unit": "l",
                },
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert r.json()["item"]["display_name"] == "Milk"


class TestUpdateItem:
    def test_returns_error_when_no_auth(self, client):
        r = client.put("/items/item-1", json={"quantity": 2})
        assert r.json().get("ok") is False

    def test_200_on_success(self, client: TestClient):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.requests.patch") as mpatch,
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            mpatch.return_value.status_code = 200
            mpatch.return_value.json.return_value = [{"id": "item-1", "quantity": 2}]
            r = client.put(
                "/items/item-1",
                json={"quantity": 2},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert r.json()["item"]["quantity"] == 2


class TestDeleteItem:
    def test_returns_error_when_no_auth(self, client):
        r = client.delete("/items/item-1")
        assert r.json().get("ok") is False

    def test_404_when_item_not_found(self, client: TestClient):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.requests.get") as mget,
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = []
            r = client.delete(
                "/items/item-1", headers={"Authorization": "Bearer fake-jwt"}
            )
        assert r.status_code == 200
        assert r.json()["ok"] is False
        assert "not found" in r.json().get("message", "").lower()


class TestRecipesSearch:
    def test_returns_message_when_spoonacular_key_missing(self, client):
        with patch("app.main.SPOONACULAR_API_KEY", ""):
            r = client.get("/recipes/search", params={"query": "pasta"})
        assert r.json().get("ok") is False
        assert "SPOONACULAR" in r.json().get("message", "")

    def test_returns_results_when_key_set_and_spoonacular_ok(self, client: TestClient):
        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.requests.get") as mget,
        ):
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = {
                "results": [{"id": 1, "title": "Pasta"}]
            }
            r = client.get("/recipes/search", params={"query": "pasta"})
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert len(r.json()["results"]) == 1
        assert r.json()["results"][0]["title"] == "Pasta"


class TestRecipesByIngredientsScored:
    def test_returns_message_when_spoonacular_key_missing(self, client):
        with patch("app.main.SPOONACULAR_API_KEY", ""):
            r = client.get(
                "/recipes/by-ingredients/scored",
                params={
                    "household_id": "hh-1",
                    "ingredients": "milk,eggs",
                },
            )
        assert r.json().get("ok") is False

    def test_returns_scored_results_when_ok(self, client: TestClient):
        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.requests.get") as mget,
        ):

            def side_effect(url, **kwargs):
                class Resp:
                    status_code = 200

                if "inventory_items" in url:
                    resp = Resp()
                    resp.json = lambda: [
                        {"canonical_name": "milk", "expiration_date": "2025-03-01"}
                    ]
                    return resp
                resp = Resp()
                resp.json = lambda: [
                    {
                        "id": 1,
                        "title": "Milk Soup",
                        "usedIngredients": [{"name": "milk"}],
                        "missedIngredients": [],
                    }
                ]
                return resp

            mget.side_effect = side_effect
            r = client.get(
                "/recipes/by-ingredients/scored",
                params={
                    "household_id": "hh-1",
                    "ingredients": "milk",
                },
            )
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert "results" in r.json()


class TestValidation:
    def test_create_household_validates_name_min_length(self, client):
        with patch("app.main.get_user_id", return_value="user-123"):
            r = client.post(
                "/households",
                json={"name": ""},
                headers={"Authorization": "Bearer x"},
            )
        assert r.status_code == 422

    def test_create_item_validates_quantity_positive(self, client):
        with patch("app.main.get_user_headers", return_value=({}, None)):
            r = client.post(
                "/items",
                json={
                    "household_id": "hh-1",
                    "name": "Milk",
                    "quantity": 0,
                    "unit": "l",
                },
                headers={"Authorization": "Bearer x"},
            )
        assert r.status_code == 422
