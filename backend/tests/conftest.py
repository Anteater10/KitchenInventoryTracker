"""Pytest fixtures for backend tests. Run from backend/ so app is on path."""

import asyncio
import json
import os
import sys
from pathlib import Path
from typing import Any, Optional
from unittest.mock import patch

import pytest
import fastapi.routing as fastapi_routing

# Ensure backend (for "app") and backend/app (for "services", "utils") on path
_backend_dir = Path(__file__).resolve().parents[1]
_app_dir = _backend_dir / "app"
for d in (_backend_dir, _app_dir):
    if str(d) not in sys.path:
        sys.path.insert(0, str(d))

os.environ.setdefault("SUPABASE_URL", "https://test.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", "test-service-key")
os.environ.setdefault("SUPABASE_ANON_KEY", "test-anon-key")
os.environ.setdefault("KIT_DISABLE_SCHEDULER", "1")


async def _run_in_threadpool_inline(func, *args, **kwargs):
    return func(*args, **kwargs)


# Work around local anyio threadpool deadlocks when exercising sync FastAPI endpoints in tests.
fastapi_routing.run_in_threadpool = _run_in_threadpool_inline

from app.main import app


class _ASGIResponse:
    def __init__(self, status_code: int, headers: dict[str, str], body: bytes):
        self.status_code = status_code
        self.headers = headers
        self._body = body
        self.text = body.decode("utf-8", errors="replace")

    def json(self) -> Any:
        return json.loads(self.text) if self.text else None


class SimpleASGITestClient:
    """Minimal sync client for ASGI apps used in tests.

    This avoids FastAPI/Starlette TestClient deadlocks observed in this environment.
    """

    def __init__(self, asgi_app: Any):
        self._app = asgi_app

    def request(
        self,
        method: str,
        url: str,
        *,
        json_body: Optional[Any] = None,
        headers: Optional[dict[str, str]] = None,
        params: Optional[dict[str, Any]] = None,
    ) -> _ASGIResponse:
        from urllib.parse import urlencode, urlsplit

        query_string = ""
        if params:
            query_string = urlencode(params, doseq=True)
        parts = urlsplit(url)
        path = parts.path or "/"
        final_query = parts.query or query_string

        req_headers = {
            "host": "testserver",
            **({k.lower(): v for k, v in (headers or {}).items()}),
        }

        body = b""
        if json_body is not None:
            body = json.dumps(json_body).encode("utf-8")
            req_headers.setdefault("content-type", "application/json")
            req_headers.setdefault("content-length", str(len(body)))

        async def _run() -> _ASGIResponse:
            response_status = 500
            response_headers: dict[str, str] = {}
            response_body_chunks: list[bytes] = []
            received = False

            scope = {
                "type": "http",
                "asgi": {"version": "3.0"},
                "http_version": "1.1",
                "method": method.upper(),
                "scheme": "http",
                "path": path,
                "raw_path": path.encode("utf-8"),
                "query_string": final_query.encode("utf-8"),
                "headers": [
                    (k.encode("latin-1"), str(v).encode("latin-1")) for k, v in req_headers.items()
                ],
                "client": ("testclient", 50000),
                "server": ("testserver", 80),
                "root_path": "",
            }

            async def receive():
                nonlocal received
                if received:
                    return {"type": "http.disconnect"}
                received = True
                return {
                    "type": "http.request",
                    "body": body,
                    "more_body": False,
                }

            async def send(message):
                nonlocal response_status, response_headers
                if message["type"] == "http.response.start":
                    response_status = message["status"]
                    response_headers = {
                        k.decode("latin-1"): v.decode("latin-1")
                        for k, v in message.get("headers", [])
                    }
                elif message["type"] == "http.response.body":
                    response_body_chunks.append(message.get("body", b""))

            await self._app(scope, receive, send)
            return _ASGIResponse(
                status_code=response_status,
                headers=response_headers,
                body=b"".join(response_body_chunks),
            )

        return asyncio.run(_run())

    def get(self, url: str, **kwargs) -> _ASGIResponse:
        return self.request("GET", url, headers=kwargs.get("headers"), params=kwargs.get("params"))

    def post(self, url: str, **kwargs) -> _ASGIResponse:
        return self.request(
            "POST",
            url,
            json_body=kwargs.get("json"),
            headers=kwargs.get("headers"),
            params=kwargs.get("params"),
        )

    def put(self, url: str, **kwargs) -> _ASGIResponse:
        return self.request(
            "PUT",
            url,
            json_body=kwargs.get("json"),
            headers=kwargs.get("headers"),
            params=kwargs.get("params"),
        )

    def delete(self, url: str, **kwargs) -> _ASGIResponse:
        return self.request(
            "DELETE", url, headers=kwargs.get("headers"), params=kwargs.get("params")
        )


@pytest.fixture
def client():
    """ASGI client for the app with a TestClient-like sync interface."""
    yield SimpleASGITestClient(app)


@pytest.fixture
def mock_requests():
    """Context manager that mocks requests.get/post/patch/delete for Supabase/Spoonacular."""
    with patch("app.main.requests") as m:
        yield m
