"""Tests for backend/app/api/account.py — DELETE /account endpoint."""

from unittest.mock import MagicMock, patch

import pytest


class TestDeleteAccount:
    def test_401_when_no_auth(self, client):
        r = client.delete("/account")
        assert r.status_code == 401 or r.json().get("ok") is False

    def test_500_when_supabase_url_missing(self, client):
        with (
            patch("app.api.account._main") as mock_main,
        ):
            mock_main.return_value.SUPABASE_URL = None
            mock_main.return_value.SUPABASE_KEY = "key"
            r = client.delete("/account", headers={"Authorization": "Bearer x"})
        assert r.status_code == 500
        assert r.json()["ok"] is False

    def test_500_when_supabase_key_missing(self, client):
        with (
            patch("app.api.account._main") as mock_main,
        ):
            mock_main.return_value.SUPABASE_URL = "http://test"
            mock_main.return_value.SUPABASE_KEY = None
            r = client.delete("/account", headers={"Authorization": "Bearer x"})
        assert r.status_code == 500

    def test_403_when_user_owns_households(self, client):
        mock_owner_r = MagicMock()
        mock_owner_r.status_code = 200
        mock_owner_r.json.return_value = [{"household_id": "hh-1"}]
        with (
            patch("app.api.account._main") as mock_main,
            patch("app.api.account.requests.get", return_value=mock_owner_r),
        ):
            mock_main.return_value.SUPABASE_URL = "http://test"
            mock_main.return_value.SUPABASE_KEY = "key"
            mock_main.return_value.get_user_id.return_value = "user-1"
            r = client.delete("/account", headers={"Authorization": "Bearer x"})
        assert r.status_code == 403
        assert "ownership" in r.json()["message"].lower() or "Transfer" in r.json()["message"]

    def test_200_when_no_owned_households(self, client):
        mock_owner_r = MagicMock()
        mock_owner_r.status_code = 200
        mock_owner_r.json.return_value = []

        mock_del = MagicMock()
        mock_del.status_code = 204
        mock_del.text = ""

        with (
            patch("app.api.account._main") as mock_main,
            patch("app.api.account.requests.get", return_value=mock_owner_r),
            patch("app.api.account.requests.delete", return_value=mock_del),
        ):
            mock_main.return_value.SUPABASE_URL = "http://test"
            mock_main.return_value.SUPABASE_KEY = "key"
            mock_main.return_value.get_user_id.return_value = "user-1"
            r = client.delete("/account", headers={"Authorization": "Bearer x"})
        assert r.status_code == 200
        assert r.json()["ok"] is True

    def test_500_when_admin_delete_fails(self, client):
        mock_owner_r = MagicMock()
        mock_owner_r.status_code = 200
        mock_owner_r.json.return_value = []

        mock_del_ok = MagicMock()
        mock_del_ok.status_code = 204
        mock_del_ok.text = ""

        mock_admin_fail = MagicMock()
        mock_admin_fail.status_code = 500
        mock_admin_fail.text = "admin error"

        with (
            patch("app.api.account._main") as mock_main,
            patch("app.api.account.requests.get", return_value=mock_owner_r),
            patch(
                "app.api.account.requests.delete",
                side_effect=[mock_del_ok, mock_del_ok, mock_admin_fail],
            ),
        ):
            mock_main.return_value.SUPABASE_URL = "http://test"
            mock_main.return_value.SUPABASE_KEY = "key"
            mock_main.return_value.get_user_id.return_value = "user-1"
            r = client.delete("/account", headers={"Authorization": "Bearer x"})
        assert r.status_code == 500
        assert r.json()["ok"] is False

    def test_handles_owner_json_value_error(self, client):
        mock_owner_r = MagicMock()
        mock_owner_r.status_code = 200
        mock_owner_r.json.side_effect = ValueError("bad json")

        mock_del = MagicMock()
        mock_del.status_code = 204
        mock_del.text = ""

        with (
            patch("app.api.account._main") as mock_main,
            patch("app.api.account.requests.get", return_value=mock_owner_r),
            patch("app.api.account.requests.delete", return_value=mock_del),
        ):
            mock_main.return_value.SUPABASE_URL = "http://test"
            mock_main.return_value.SUPABASE_KEY = "key"
            mock_main.return_value.get_user_id.return_value = "user-1"
            r = client.delete("/account", headers={"Authorization": "Bearer x"})
        # Should proceed to deletion since ValueError is caught
        assert r.status_code == 200
        assert r.json()["ok"] is True

    def test_proceeds_when_owner_check_non_200(self, client):
        mock_owner_r = MagicMock()
        mock_owner_r.status_code = 500

        mock_del = MagicMock()
        mock_del.status_code = 204
        mock_del.text = ""

        with (
            patch("app.api.account._main") as mock_main,
            patch("app.api.account.requests.get", return_value=mock_owner_r),
            patch("app.api.account.requests.delete", return_value=mock_del),
        ):
            mock_main.return_value.SUPABASE_URL = "http://test"
            mock_main.return_value.SUPABASE_KEY = "key"
            mock_main.return_value.get_user_id.return_value = "user-1"
            r = client.delete("/account", headers={"Authorization": "Bearer x"})
        # Non-200 owner check skips ownership block, proceeds to deletion
        assert r.status_code == 200
        assert r.json()["ok"] is True
