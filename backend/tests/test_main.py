"""API tests for app.main. External calls (Supabase, Spoonacular) are mocked."""

from datetime import date
from unittest.mock import MagicMock, patch

import pytest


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

    def test_201_when_auth_and_supabase_success(self, client):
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
        # Should include a human-readable confirmation message
        assert "message" in r.json()
        assert "My House" in r.json()["message"]


class TestJoinHousehold:
    def test_401_when_no_authorization(self, client):
        r = client.post("/households/join", json={"invite_code": "KIT-XXXX"})
        assert r.status_code == 401

    def test_404_when_invite_code_not_found(self, client):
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

    def test_success_includes_confirmation_message(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.requests.get") as mget,
            patch("app.main.requests.post") as mpost,
        ):
            # lookup household by invite code
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [{"id": "hh-1", "name": "Test Home"}]
            # membership insert ok
            mpost.return_value.status_code = 201

            r = client.post(
                "/households/join",
                json={"invite_code": "KIT-ABCD"},
                headers={"Authorization": "Bearer fake-jwt"},
            )

        assert r.status_code == 200
        data = r.json()
        assert data["ok"] is True
        assert data["household"]["id"] == "hh-1"
        assert "message" in data
        # message should reference joining a household
        assert "join" in data["message"].lower()
        assert "test home" in data["message"].lower()


class TestGenerateInviteCode:
    def test_returns_existing_code_with_message(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.requests.get") as mget,
        ):
            # first GET: membership check
            mem_resp = mget.return_value
            mem_resp.status_code = 200
            mem_resp.json.return_value = [{"household_id": "hh-1"}]

            def side_effect(url, **kwargs):
                class Resp:
                    status_code = 200

                if "household_memberships" in url:
                    r = Resp()
                    r.json = lambda: [{"household_id": "hh-1"}]
                    return r
                # households lookup returns existing invite_code
                r = Resp()
                r.json = lambda: [{"id": "hh-1", "name": "My House", "invite_code": "KIT-EXIST"}]
                return r

            mget.side_effect = side_effect

            # SimpleASGITestClient does not expose .patch(), so use request()
            r = client.request(
                "PATCH",
                "/households/hh-1/invite-code",
                headers={"Authorization": "Bearer fake-jwt"},
            )

        assert r.status_code == 200
        data = r.json()
        assert data["ok"] is True
        assert data["invite_code"] == "KIT-EXIST"
        assert "message" in data
        assert "invite code" in data["message"].lower()


class TestGetHouseholdInventory:
    def test_returns_error_when_no_auth_header(self, client):
        r = client.get("/households/hh-1/inventory")
        assert r.status_code == 200  # main returns error dict, not 401 for get_user_headers
        assert r.json().get("ok") is False
        assert (
            "authorization" in r.json().get("message", "").lower()
            or "missing" in r.json().get("message", "").lower()
        )

    def test_returns_items_when_supabase_returns_list(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.requests.get") as mget,
            patch("app.api.households.ensure_default_categories", return_value=([], None)),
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

    def test_items_include_added_by_display_name(self, client):
        mock_inv = MagicMock()
        mock_inv.status_code = 200
        mock_inv.json.return_value = [
            {"id": "i1", "display_name": "Milk", "created_by": "u1"},
            {"id": "i2", "display_name": "Eggs", "created_by": "u2"},
            {"id": "i3", "display_name": "Bread", "created_by": None},
        ]
        mock_prof = MagicMock()
        mock_prof.status_code = 200
        mock_prof.json.return_value = [
            {"user_id": "u1", "display_name": "Alice", "avatar_url": "avatars/u1.png"},
            {"user_id": "u2", "display_name": "", "avatar_url": None},
        ]

        def side_effect(url, **kwargs):
            if "inventory_items" in url:
                return mock_inv
            if "profiles" in url:
                return mock_prof
            return MagicMock(status_code=404)

        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.requests.get", side_effect=side_effect),
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            r = client.get(
                "/households/hh-1/inventory",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        items = r.json()["items"]
        milk = next(i for i in items if i["id"] == "i1")
        eggs = next(i for i in items if i["id"] == "i2")
        bread = next(i for i in items if i["id"] == "i3")
        assert milk["added_by_display_name"] == "Alice"
        assert milk["added_by_avatar_url"] == "avatars/u1.png"
        assert eggs["added_by_display_name"] is None  # no profile name; N+1 email fallback removed
        assert eggs["added_by_avatar_url"] is None
        assert bread["added_by_display_name"] is None
        assert bread["added_by_avatar_url"] is None


class TestCreateItem:
    def test_returns_error_when_no_auth(self, client):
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

    def test_201_with_inferred_expiration(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch(
                "app.api.items.resolve_item_category",
                return_value=(None, "Other", None),
            ),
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
        # Should include a confirmation message for UI to surface
        assert "message" in r.json()
        assert "milk" in r.json()["message"].lower()

    def test_insert_body_includes_created_by(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.get_user_id", return_value="user-abc"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
            patch(
                "app.api.items.resolve_item_category",
                return_value=(None, "Other", None),
            ),
            patch("app.main.requests.post") as mpost,
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            mpost.return_value.status_code = 201
            mpost.return_value.json.return_value = [
                {"id": "item-1", "display_name": "Eggs", "created_by": "user-abc"}
            ]
            client.post(
                "/items",
                json={
                    "household_id": "hh-1",
                    "name": "Eggs",
                    "quantity": 12,
                    "unit": "ea",
                },
                headers={"Authorization": "Bearer fake-jwt"},
            )
            # First call is item insert, second is event write
            first_call = mpost.call_args_list[0]
            sent_body = first_call.kwargs.get("json") or first_call[1].get("json")
            assert sent_body["created_by"] == "user-abc"


class TestCategoryCrud:
    def test_list_categories_403_for_non_member(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value=None),
        ):
            r = client.get(
                "/households/hh-1/categories",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 403

    def test_list_categories_200_for_member(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch(
                "app.api.categories.ensure_default_categories",
                return_value=([{"id": "c1", "name": "Snack"}], None),
            ),
        ):
            r = client.get(
                "/households/hh-1/categories",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert r.json()["categories"][0]["name"] == "Snack"

    def test_create_category_rejects_case_insensitive_duplicates(self, client):
        # Use a custom (non-default) category so the duplicate check runs, not the reserved-name check
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch(
                "app.api.categories.ensure_default_categories",
                return_value=([{"id": "c1", "name": "Snack Foods"}], None),
            ),
        ):
            r = client.post(
                "/households/hh-1/categories",
                json={"name": "snack foods"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 409
        assert "already exists" in r.json()["message"].lower()

    def test_create_category_rejects_reserved_default_name(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
        ):
            r = client.post(
                "/households/hh-1/categories",
                json={"name": "Other"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 409
        assert "reserved" in r.json()["message"].lower()

    def test_rename_category_200(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
            patch("app.main.requests.get") as mget,
            patch("app.api.categories.ensure_default_categories", return_value=([], None)),
            patch("app.main.requests.patch") as mpatch,
        ):
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [
                {"id": "cat-1", "household_id": "hh-1", "name": "Old"}
            ]
            mpatch.return_value.status_code = 200
            mpatch.return_value.json.return_value = [
                {"id": "cat-1", "household_id": "hh-1", "name": "New"}
            ]
            r = client.put(
                "/households/hh-1/categories/cat-1",
                json={"name": "New"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        assert r.json()["category"]["name"] == "New"

    def test_rename_category_rejects_default_category(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
            patch("app.main.requests.get") as mget,
        ):
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [
                {"id": "cat-default", "household_id": "hh-1", "name": "Produce"}
            ]
            r = client.put(
                "/households/hh-1/categories/cat-default",
                json={"name": "Fresh Produce"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 403
        assert "default" in r.json()["message"].lower()

    def test_delete_category_reassigns_items_to_uncategorized(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
            patch("app.main.requests.get") as mget,
            patch("app.main.requests.patch") as mpatch,
            patch("app.main.requests.delete") as mdelete,
        ):
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [
                {"id": "cat-1", "household_id": "hh-1", "name": "Snack Foods"}
            ]
            mpatch.return_value.status_code = 200
            mpatch.return_value.json.return_value = [{"id": "item-1"}, {"id": "item-2"}]
            mdelete.return_value.status_code = 204
            r = client.delete(
                "/households/hh-1/categories/cat-1",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert r.json()["reassigned_items"] == 2

    def test_delete_category_rejects_default_category(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
            patch("app.main.requests.get") as mget,
        ):
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [
                {"id": "cat-default", "household_id": "hh-1", "name": "Dairy"}
            ]
            r = client.delete(
                "/households/hh-1/categories/cat-default",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 403
        assert "default" in r.json()["message"].lower()


class TestUpdateItem:
    def test_returns_error_when_no_auth(self, client):
        r = client.put("/items/item-1", json={"quantity": 2})
        assert r.json().get("ok") is False

    def test_200_on_success(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.requests.get") as mget,
            patch("app.main.requests.patch") as mpatch,
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [
                {"id": "item-1", "household_id": "hh-1", "display_name": "Milk"}
            ]
            mpatch.return_value.status_code = 200
            mpatch.return_value.json.return_value = [
                {"id": "item-1", "quantity": 2, "display_name": "Milk"}
            ]
            r = client.put(
                "/items/item-1",
                json={"quantity": 2},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert r.json()["item"]["quantity"] == 2
        # confirmation message should reference the item name, not only the id
        assert "message" in r.json()
        assert "milk" in r.json()["message"].lower()


class TestDeleteItem:
    def test_returns_error_when_no_auth(self, client):
        r = client.delete("/items/item-1")
        assert r.json().get("ok") is False

    def test_404_when_item_not_found(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.requests.get") as mget,
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = []
            r = client.delete("/items/item-1", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 404
        assert r.json()["ok"] is False
        assert "not found" in r.json().get("message", "").lower()


class TestRecipesSearch:
    def test_returns_message_when_spoonacular_key_missing(self, client):
        with patch("app.main.SPOONACULAR_API_KEY", ""):
            r = client.get("/recipes/search", params={"query": "pasta"})
        assert r.json().get("ok") is False
        assert "SPOONACULAR" in r.json().get("message", "")

    def test_returns_results_when_key_set_and_spoonacular_ok(self, client):
        with (
            patch("app.main.SPOONACULAR_API_KEY", "test-key"),
            patch("app.main.requests.get") as mget,
        ):
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = {"results": [{"id": 1, "title": "Pasta"}]}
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

    def test_returns_scored_results_when_ok(self, client):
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


class TestDeleteHousehold:
    def test_401_when_no_auth(self, client):
        r = client.delete("/households/hh-1")
        assert r.status_code == 401

    def test_403_when_not_owner(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
        ):
            r = client.delete("/households/hh-1", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 403
        assert "owner" in r.json()["message"].lower()

    def test_403_when_viewer(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="viewer"),
        ):
            r = client.delete("/households/hh-1", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 403

    def test_403_when_not_a_member(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value=None),
        ):
            r = client.delete("/households/hh-1", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 403

    def test_404_when_household_not_found(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
            patch("app.main.requests.get") as mget,
        ):
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = []
            r = client.delete("/households/hh-1", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 404

    def test_200_when_owner_deletes(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
            patch("app.main.requests.get") as mget,
            patch("app.main.requests.delete") as mdel,
        ):
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [{"id": "hh-1"}]
            mdel.return_value.status_code = 204
            r = client.delete("/households/hh-1", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert mdel.call_count == 2  # memberships + household
        assert "message" in r.json()
        assert "delete" in r.json()["message"].lower()


class TestLeaveHousehold:
    def test_401_when_no_auth(self, client):
        r = client.post("/households/hh-1/leave")
        assert r.status_code == 401

    def test_404_when_not_a_member(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value=None),
        ):
            r = client.post("/households/hh-1/leave", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 404

    def test_403_when_owner_tries_to_leave(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
        ):
            r = client.post("/households/hh-1/leave", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 403
        assert (
            "transfer" in r.json()["message"].lower() or "ownership" in r.json()["message"].lower()
        )

    def test_200_when_member_leaves(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.requests.delete") as mdel,
        ):
            mdel.return_value.status_code = 204
            r = client.post("/households/hh-1/leave", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert "message" in r.json()
        # should include a past-tense confirmation
        assert "left" in r.json()["message"].lower()

    def test_200_when_viewer_leaves(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="viewer"),
            patch("app.main.requests.delete") as mdel,
        ):
            mdel.return_value.status_code = 204
            r = client.post("/households/hh-1/leave", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert "message" in r.json()


class TestGetHouseholdMembers:
    def test_401_when_no_auth(self, client):
        r = client.get("/households/hh-1/members")
        assert r.status_code == 401

    def test_403_when_not_a_member(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value=None),
        ):
            r = client.get("/households/hh-1/members", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 403

    def test_200_returns_members(self, client):
        mock_mem = MagicMock()
        mock_mem.status_code = 200
        mock_mem.json.return_value = [
            {"user_id": "u1", "role": "owner"},
            {"user_id": "u2", "role": "member"},
        ]
        mock_prof = MagicMock()
        mock_prof.status_code = 200
        mock_prof.json.return_value = [
            {"user_id": "u1", "display_name": "Alice"},
            {"user_id": "u2", "display_name": ""},
        ]
        mock_auth_u1 = MagicMock()
        mock_auth_u1.status_code = 200
        mock_auth_u1.json.return_value = {"email": "alice@example.com"}
        mock_auth_u2 = MagicMock()
        mock_auth_u2.status_code = 200
        mock_auth_u2.json.return_value = {"email": "bob@example.com"}

        def side_effect(url, **kwargs):
            if "household_memberships" in url:
                return mock_mem
            if "profiles" in url:
                return mock_prof
            if "/admin/users/u1" in url:
                return mock_auth_u1
            if "/admin/users/u2" in url:
                return mock_auth_u2
            return MagicMock(status_code=404)

        with (
            patch("app.main.get_user_id", return_value="u1"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
            patch("app.main.requests.get", side_effect=side_effect),
        ):
            r = client.get("/households/hh-1/members", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 200
        data = r.json()
        assert data["ok"] is True
        assert len(data["members"]) == 2
        alice = next(m for m in data["members"] if m["user_id"] == "u1")
        bob = next(m for m in data["members"] if m["user_id"] == "u2")
        assert alice["display_name"] == "Alice"
        assert alice["email"] == "alice@example.com"
        assert alice["role"] == "owner"
        assert bob["display_name"] is None
        assert bob["email"] == "bob@example.com"


class TestRoleEnforcementOnItems:
    """Viewers (and non-members) get 403 on item create/update/delete."""

    def test_create_item_403_for_viewer(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="viewer"),
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            r = client.post(
                "/items",
                json={"household_id": "hh-1", "name": "Milk", "quantity": 1, "unit": "l"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 403
        assert "viewer" in r.json()["message"].lower()

    def test_create_item_403_for_non_member(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value=None),
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            r = client.post(
                "/items",
                json={"household_id": "hh-1", "name": "Milk", "quantity": 1, "unit": "l"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 403

    def test_update_item_403_for_viewer(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="viewer"),
            patch("app.main.requests.get") as mget,
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [{"id": "item-1", "household_id": "hh-1"}]
            r = client.put(
                "/items/item-1",
                json={"quantity": 5},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 403
        assert "viewer" in r.json()["message"].lower()

    def test_delete_item_403_for_viewer(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="viewer"),
            patch("app.main.requests.get") as mget,
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [{"id": "item-1", "household_id": "hh-1"}]
            r = client.delete("/items/item-1", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 403
        assert "viewer" in r.json()["message"].lower()

    def test_delete_item_200_for_owner(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.main.get_user_id", return_value="user-123"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
            patch("app.main.requests.get") as mget,
            patch("app.main.requests.delete") as mdel,
        ):
            mheaders.return_value = ({"apikey": "x", "Authorization": "Bearer x"}, None)
            mget.return_value.status_code = 200
            mget.return_value.json.return_value = [
                {"id": "item-1", "household_id": "hh-1", "display_name": "Milk"}
            ]
            mdel.return_value.status_code = 204
            r = client.delete("/items/item-1", headers={"Authorization": "Bearer fake-jwt"})
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert "message" in r.json()
        assert "milk" in r.json()["message"].lower()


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


class TestTransferOwnership:
    def test_401_when_no_auth(self, client):
        r = client.post("/households/hh-1/transfer-ownership", json={"target_user_id": "u2"})
        assert r.status_code == 401

    def test_403_when_not_owner(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="member"),
        ):
            r = client.post(
                "/households/hh-1/transfer-ownership",
                json={"target_user_id": "u2"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 403
        assert "owner" in r.json()["message"].lower()

    def test_400_when_self_transfer(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
        ):
            r = client.post(
                "/households/hh-1/transfer-ownership",
                json={"target_user_id": "user-1"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 400

    def test_404_when_target_not_member(self, client):
        roles = iter(["owner", None])
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch(
                "app.main.get_user_role_in_household",
                side_effect=lambda uid, hid: next(roles),
            ),
        ):
            r = client.post(
                "/households/hh-1/transfer-ownership",
                json={"target_user_id": "user-2"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 404

    def test_200_swaps_roles(self, client):
        roles = iter(["owner", "member"])
        with (
            patch("app.main.get_user_id", return_value="owner-id"),
            patch(
                "app.main.get_user_role_in_household",
                side_effect=lambda uid, hid: next(roles),
            ),
            patch("app.main.requests.patch") as mpatch,
        ):
            mpatch.return_value = MagicMock(status_code=204)
            r = client.post(
                "/households/hh-1/transfer-ownership",
                json={"target_user_id": "user-2"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert mpatch.call_count == 2

    def test_500_rolls_back_if_promote_fails(self, client):
        roles = iter(["owner", "member"])
        responses = iter(
            [
                MagicMock(status_code=204),  # demote succeeds
                MagicMock(status_code=500),  # promote fails
                MagicMock(status_code=204),  # rollback
            ]
        )
        with (
            patch("app.main.get_user_id", return_value="owner-id"),
            patch(
                "app.main.get_user_role_in_household",
                side_effect=lambda uid, hid: next(roles),
            ),
            patch(
                "app.main.requests.patch",
                side_effect=lambda *a, **kw: next(responses),
            ) as mpatch,
        ):
            r = client.post(
                "/households/hh-1/transfer-ownership",
                json={"target_user_id": "user-2"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 500
        assert mpatch.call_count == 3


class TestUpdateMemberRole:
    def test_401_when_no_auth(self, client):
        r = client.request("PATCH", "/households/hh-1/members/u2", json_body={"role": "viewer"})
        assert r.status_code == 401

    def test_403_when_not_owner(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="member"),
        ):
            r = client.request(
                "PATCH",
                "/households/hh-1/members/u2",
                json_body={"role": "viewer"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 403

    def test_400_when_self_update(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
        ):
            r = client.request(
                "PATCH",
                "/households/hh-1/members/user-1",
                json_body={"role": "viewer"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 400

    def test_404_when_target_not_member(self, client):
        roles = iter(["owner", None])
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch(
                "app.main.get_user_role_in_household",
                side_effect=lambda uid, hid: next(roles),
            ),
        ):
            r = client.request(
                "PATCH",
                "/households/hh-1/members/u2",
                json_body={"role": "viewer"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 404

    def test_422_when_invalid_role(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
        ):
            r = client.request(
                "PATCH",
                "/households/hh-1/members/u2",
                json_body={"role": "owner"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 422

    def test_200_updates_role(self, client):
        roles = iter(["owner", "member"])
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch(
                "app.main.get_user_role_in_household",
                side_effect=lambda uid, hid: next(roles),
            ),
            patch("app.main.requests.patch") as mpatch,
        ):
            mpatch.return_value = MagicMock(status_code=204)
            r = client.request(
                "PATCH",
                "/households/hh-1/members/u2",
                json_body={"role": "viewer"},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        assert r.json()["ok"] is True


class TestRemoveMember:
    def test_401_when_no_auth(self, client):
        r = client.delete("/households/hh-1/members/u2")
        assert r.status_code == 401

    def test_403_when_not_owner(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="member"),
        ):
            r = client.delete(
                "/households/hh-1/members/u2",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 403

    def test_400_when_self_remove(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="owner"),
        ):
            r = client.delete(
                "/households/hh-1/members/user-1",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 400

    def test_404_when_target_not_member(self, client):
        roles = iter(["owner", None])
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch(
                "app.main.get_user_role_in_household",
                side_effect=lambda uid, hid: next(roles),
            ),
        ):
            r = client.delete(
                "/households/hh-1/members/u2",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 404

    def test_200_removes_member(self, client):
        roles = iter(["owner", "member"])
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch(
                "app.main.get_user_role_in_household",
                side_effect=lambda uid, hid: next(roles),
            ),
            patch("app.main.requests.delete") as mdel,
        ):
            mdel.return_value = MagicMock(status_code=204)
            r = client.delete(
                "/households/hh-1/members/u2",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        assert r.json()["ok"] is True


class TestGetHouseholdActivity:
    def test_401_when_no_auth(self, client):
        r = client.get("/households/hh-1/activity")
        assert r.status_code == 401

    def test_403_when_not_member(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value=None),
        ):
            r = client.get(
                "/households/hh-1/activity",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 403

    def test_200_empty_events(self, client):
        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.requests.get") as mget,
        ):
            mget.return_value = MagicMock(status_code=200)
            mget.return_value.json.return_value = []
            r = client.get(
                "/households/hh-1/activity",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        assert r.json()["ok"] is True
        assert r.json()["events"] == []

    def test_200_enriched_events(self, client):
        def get_side_effect(url, **kwargs):
            mock = MagicMock()
            mock.status_code = 200
            if "inventory_events" in url:
                mock.json.return_value = [
                    {
                        "id": "ev-1",
                        "performed_by": "u1",
                        "item_id": "item-1",
                        "event_type": "consumed",
                        "created_at": "2026-03-10T12:00:00Z",
                        "delta_quantity": 2,
                        "unit": "ea",
                        "notes": None,
                    }
                ]
            elif "profiles" in url:
                mock.json.return_value = [{"user_id": "u1", "display_name": "Alice"}]
            elif "inventory_items" in url:
                mock.json.return_value = [{"id": "item-1", "display_name": "Milk"}]
            else:
                mock.json.return_value = []
            return mock

        with (
            patch("app.main.get_user_id", return_value="user-1"),
            patch("app.main.get_user_role_in_household", return_value="member"),
            patch("app.main.requests.get", side_effect=get_side_effect),
        ):
            r = client.get(
                "/households/hh-1/activity",
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert r.status_code == 200
        data = r.json()
        assert data["ok"] is True
        assert len(data["events"]) == 1
        assert data["events"][0]["performer_display_name"] == "Alice"
        assert data["events"][0]["item_display_name"] == "Milk"
