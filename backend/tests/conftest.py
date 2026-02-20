"""Pytest fixtures for backend tests. Run from backend/ so app is on path."""
import os
import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

# Ensure backend (for "app") and backend/app (for "services", "utils") on path
_backend_dir = Path(__file__).resolve().parents[1]
_app_dir = _backend_dir / "app"
for d in (_backend_dir, _app_dir):
    if str(d) not in sys.path:
        sys.path.insert(0, str(d))

os.environ.setdefault("SUPABASE_URL", "https://test.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-service-key")
os.environ.setdefault("SUPABASE_ANON_KEY", "test-anon-key")

from app.main import app


@pytest.fixture
def client():
    """FastAPI TestClient for the app."""
    return TestClient(app)


@pytest.fixture
def mock_requests():
    """Context manager that mocks requests.get/post/patch/delete for Supabase/Spoonacular."""
    with patch("app.main.requests") as m:
        yield m
