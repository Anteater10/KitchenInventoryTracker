"""Tests for POST /auth/reset-password endpoint."""

from unittest.mock import MagicMock, patch

import pytest


class TestResetPassword:
    def test_returns_ok_with_valid_email(self, client):
        with patch("app.api.auth.http_requests.post") as mock_post:
            mock_post.return_value = MagicMock(status_code=200)
            r = client.post("/auth/reset-password", json={"email": "user@example.com"})
        assert r.status_code == 200
        data = r.json()
        assert data["ok"] is True
        assert "reset link" in data["message"].lower()
        mock_post.assert_called_once()

    def test_returns_ok_with_nonexistent_email(self, client):
        """Must not leak whether an account exists."""
        with patch("app.api.auth.http_requests.post") as mock_post:
            mock_post.return_value = MagicMock(status_code=200)
            r = client.post("/auth/reset-password", json={"email": "nobody@example.com"})
        assert r.status_code == 200
        data = r.json()
        assert data["ok"] is True

    def test_returns_ok_with_invalid_email_format(self, client):
        """Invalid format still returns 200 to prevent enumeration."""
        r = client.post("/auth/reset-password", json={"email": "not-an-email"})
        assert r.status_code == 200
        data = r.json()
        assert data["ok"] is True

    def test_returns_ok_when_supabase_call_fails(self, client):
        """Network errors should not leak to the client."""
        with patch("app.api.auth.http_requests.post", side_effect=Exception("timeout")):
            r = client.post("/auth/reset-password", json={"email": "user@example.com"})
        assert r.status_code == 200
        data = r.json()
        assert data["ok"] is True

    def test_422_when_email_missing(self, client):
        r = client.post("/auth/reset-password", json={})
        assert r.status_code == 422
