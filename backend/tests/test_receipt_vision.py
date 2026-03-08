"""Unit tests for app.services.receipt_vision (HEIF conversion, JSON parsing, OpenRouter integration)."""

import io
import os
from unittest.mock import MagicMock, patch

import pytest
import requests
from PIL import Image


# Import module to test private helpers and public API
def _import_vision():
    from app.services import receipt_vision

    return receipt_vision


def _parse_json_from_response(text):
    return _import_vision()._parse_json_from_response(text)


class TestParseJsonFromResponse:
    """Tests for _parse_json_from_response."""

    def test_returns_none_for_empty_string(self):
        assert _parse_json_from_response("") is None
        assert _parse_json_from_response("   ") is None

    def test_parses_plain_json_object(self):
        out = _parse_json_from_response('{"items": [], "purchase_date": null}')
        assert out is not None
        assert out["items"] == []
        assert out["purchase_date"] is None

    def test_parses_json_with_items(self):
        out = _parse_json_from_response(
            '{"items": [{"name": "Milk", "quantity": 1}], "purchase_date": "2026-01-10"}'
        )
        assert out is not None
        assert len(out["items"]) == 1
        assert out["items"][0]["name"] == "Milk"
        assert out["purchase_date"] == "2026-01-10"

    def test_strips_markdown_code_block_json(self):
        out = _parse_json_from_response(
            '```json\n{"items": [{"name": "Bread"}], "purchase_date": null}\n```'
        )
        assert out is not None
        assert out["items"][0]["name"] == "Bread"

    def test_strips_markdown_code_block_no_lang(self):
        out = _parse_json_from_response('```\n{"items": [], "purchase_date": null}\n```')
        assert out is not None
        assert out["items"] == []

    def test_returns_none_for_invalid_json(self):
        assert _parse_json_from_response("not json at all") is None
        assert _parse_json_from_response("{ invalid }") is None

    def test_extracts_json_object_from_surrounding_text(self):
        out = _parse_json_from_response(
            'Here is the result:\n{"items": [{"name": "Eggs"}], "purchase_date": null}\nDone.'
        )
        assert out is not None
        assert len(out["items"]) == 1
        assert out["items"][0]["name"] == "Eggs"


class TestHeifToJpeg:
    """Tests for heif_to_jpeg. Uses JPEG input as stand-in when no HEIF fixture available."""

    def test_returns_jpeg_bytes_for_valid_image_input(self):
        rv = _import_vision()
        # Create minimal RGB image and save as JPEG in memory
        img = Image.new("RGB", (10, 10), color=(128, 128, 128))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=90)
        jpeg_bytes = buf.getvalue()
        # heif_to_jpeg expects HEIF; PIL can open JPEG too, so this exercises the pipeline
        result = rv.heif_to_jpeg(jpeg_bytes)
        assert isinstance(result, bytes)
        assert len(result) > 0
        assert result[:2] == b"\xff\xd8"  # JPEG magic

    def test_raises_on_invalid_image_bytes(self):
        rv = _import_vision()
        with pytest.raises(Exception):
            rv.heif_to_jpeg(b"not an image")

    def test_converts_rgba_image_to_jpeg(self):
        rv = _import_vision()
        img = Image.new("RGBA", (10, 10), color=(128, 128, 128, 255))
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        png_bytes = buf.getvalue()
        # PIL opens PNG as RGBA; heif_to_jpeg converts to RGB and saves as JPEG
        result = rv.heif_to_jpeg(png_bytes)
        assert isinstance(result, bytes)
        assert len(result) > 0
        assert result[:2] == b"\xff\xd8"


class TestParseReceiptImage:
    """Tests for parse_receipt_image (with mocked OpenRouter)."""

    def test_returns_error_when_api_key_not_set(self):
        rv = _import_vision()

        def getenv(key, default=None):
            if key == "OPENROUTER_API_KEY":
                return None
            return os.environ.get(key, default)

        with patch("app.services.receipt_vision.os.getenv", side_effect=getenv):
            result = rv.parse_receipt_image(b"\xff\xd8\xff", mime_type="image/jpeg")
        assert "error" in result
        assert result.get("items") == []
        assert result.get("purchase_date") is None

    def test_returns_mocked_result_when_openrouter_called(self):
        rv = _import_vision()
        mock_result = {
            "items": [{"name": "Organic Milk", "quantity": 1, "unit": "ea"}],
            "purchase_date": "2026-01-15",
        }
        with patch.dict(os.environ, {"OPENROUTER_API_KEY": "test-key"}, clear=False):
            with patch.object(rv, "_call_openrouter", return_value=mock_result):
                result = rv.parse_receipt_image(b"\xff\xd8\xff", mime_type="image/jpeg")
        assert result == mock_result
        assert len(result["items"]) == 1
        assert result["items"][0]["name"] == "Organic Milk"
        assert result["purchase_date"] == "2026-01-15"


class TestCallOpenrouter:
    """Tests for _call_openrouter (with mocked requests)."""

    def test_returns_error_when_api_key_not_set(self):
        rv = _import_vision()

        def getenv(key, default=None):
            if key == "OPENROUTER_API_KEY":
                return None
            return os.environ.get(key, default)

        with patch("app.services.receipt_vision.os.getenv", side_effect=getenv):
            result = rv._call_openrouter(b"\xff\xd8\xff", "image/jpeg")
        assert "error" in result
        assert result.get("items") == []

    def test_returns_parsed_items_on_200_response(self):
        rv = _import_vision()
        mock_response = {
            "choices": [
                {
                    "message": {
                        "content": '{"items": [{"name": "Yogurt", "quantity": 2, "unit": "ea"}], "purchase_date": "2026-02-01"}'
                    }
                }
            ]
        }
        with patch.dict(os.environ, {"OPENROUTER_API_KEY": "test-key"}, clear=False):
            with patch("app.services.receipt_vision.requests.post") as mpost:
                mpost.return_value.json.return_value = mock_response
                mpost.return_value.raise_for_status = lambda: None
                result = rv._call_openrouter(b"\xff\xd8\xff", "image/jpeg")
        assert "error" not in result
        assert len(result["items"]) == 1
        assert result["items"][0]["name"] == "Yogurt"
        assert result["purchase_date"] == "2026-02-01"

    def test_returns_error_on_429_rate_limit(self):
        rv = _import_vision()
        err = requests.exceptions.HTTPError("429")
        err.response = MagicMock(status_code=429)
        with patch.dict(os.environ, {"OPENROUTER_API_KEY": "test-key"}, clear=False):
            with patch("app.services.receipt_vision.requests.post", side_effect=err):
                result = rv._call_openrouter(b"\xff\xd8\xff", "image/jpeg")
        assert "error" in result
        assert result["items"] == []

    def test_handles_content_as_list_of_parts(self):
        rv = _import_vision()
        mock_response = {
            "choices": [
                {
                    "message": {
                        "content": [
                            {
                                "type": "text",
                                "text": '{"items": [{"name": "Bread"}], "purchase_date": null}',
                            }
                        ]
                    }
                }
            ]
        }
        with patch.dict(os.environ, {"OPENROUTER_API_KEY": "test-key"}, clear=False):
            with patch("app.services.receipt_vision.requests.post") as mpost:
                mpost.return_value.json.return_value = mock_response
                mpost.return_value.raise_for_status = lambda: None
                result = rv._call_openrouter(b"\xff\xd8\xff", "image/jpeg")
        assert len(result["items"]) == 1
        assert result["items"][0]["name"] == "Bread"

    def test_returns_empty_when_api_returns_empty_content(self):
        rv = _import_vision()
        mock_response = {"choices": [{"message": {"content": ""}}]}
        with patch.dict(os.environ, {"OPENROUTER_API_KEY": "test-key"}, clear=False):
            with patch("app.services.receipt_vision.requests.post") as mpost:
                mpost.return_value.json.return_value = mock_response
                mpost.return_value.raise_for_status = lambda: None
                result = rv._call_openrouter(b"\xff\xd8\xff", "image/jpeg")
        assert result["items"] == []
        assert result["purchase_date"] is None

    def test_returns_empty_when_api_returns_invalid_json(self):
        rv = _import_vision()
        mock_response = {"choices": [{"message": {"content": "not valid json at all"}}]}
        with patch.dict(os.environ, {"OPENROUTER_API_KEY": "test-key"}, clear=False):
            with patch("app.services.receipt_vision.requests.post") as mpost:
                mpost.return_value.json.return_value = mock_response
                mpost.return_value.raise_for_status = lambda: None
                result = rv._call_openrouter(b"\xff\xd8\xff", "image/jpeg")
        assert result["items"] == []
        assert result["purchase_date"] is None

    def test_returns_error_on_non_429_http_error(self):
        rv = _import_vision()
        err = requests.exceptions.HTTPError("400 Bad Request")
        err.response = MagicMock(status_code=400)
        with patch.dict(os.environ, {"OPENROUTER_API_KEY": "test-key"}, clear=False):
            with patch("app.services.receipt_vision.requests.post", side_effect=err):
                result = rv._call_openrouter(b"\xff\xd8\xff", "image/jpeg")
        assert "error" in result
        assert result["items"] == []

    def test_returns_error_on_generic_exception(self):
        rv = _import_vision()
        with patch.dict(os.environ, {"OPENROUTER_API_KEY": "test-key"}, clear=False):
            with patch(
                "app.services.receipt_vision.requests.post",
                side_effect=RuntimeError("Network error"),
            ):
                result = rv._call_openrouter(b"\xff\xd8\xff", "image/jpeg")
        assert "error" in result
        assert "Scan failed" in result["error"]
        assert result["items"] == []
