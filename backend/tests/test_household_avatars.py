"""Tests for avatar_url support in the household members endpoint."""

from unittest.mock import MagicMock, patch


class TestMembersReturnsAvatarUrl:
    """GET /households/{id}/members includes avatar_url from profiles."""

    def test_members_returns_avatar_url(self, client):
        """When a profile has avatar_url, the members response includes it."""
        mock_mem = MagicMock()
        mock_mem.status_code = 200
        mock_mem.json.return_value = [
            {"user_id": "u1", "role": "owner"},
            {"user_id": "u2", "role": "member"},
        ]
        mock_prof = MagicMock()
        mock_prof.status_code = 200
        mock_prof.json.return_value = [
            {"user_id": "u1", "display_name": "Alice", "avatar_url": "avatars/u1/photo.jpg"},
            {"user_id": "u2", "display_name": "Bob", "avatar_url": "avatars/u2/pic.png"},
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
        assert alice["avatar_url"] == "avatars/u1/photo.jpg"
        assert bob["avatar_url"] == "avatars/u2/pic.png"

    def test_members_handles_missing_avatar(self, client):
        """When a profile has no avatar_url, the field is null in the response."""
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
            {"user_id": "u2", "display_name": "Bob", "avatar_url": ""},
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
        alice = next(m for m in data["members"] if m["user_id"] == "u1")
        bob = next(m for m in data["members"] if m["user_id"] == "u2")
        # u1 has no avatar_url key at all, u2 has empty string — both should be None
        assert alice["avatar_url"] is None
        assert bob["avatar_url"] is None
