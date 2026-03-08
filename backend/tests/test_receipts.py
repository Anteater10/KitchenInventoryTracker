"""API tests for app.api.receipts (scan endpoint) and _is_heif helper."""

from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

# Import after conftest has set up path/env so app is importable
from app.main import app


def _is_heif(data: bytes) -> bool:
    """Re-export from receipts module for testing."""
    from app.api import receipts

    return receipts._is_heif(data)


class TestIsHeif:
    """Unit tests for _is_heif in receipts module."""

    def test_returns_false_for_short_data(self):
        assert _is_heif(b"") is False
        assert _is_heif(b"12345") is False
        assert _is_heif(b"0" * 11) is False

    def test_returns_false_when_no_ftyp(self):
        data = b"0" * 4 + b"xxxx" + b"0" * 12  # 20 bytes, no ftyp at 4:8
        assert _is_heif(data) is False

    def test_returns_true_for_heic_ftyp(self):
        # Minimal ftyp box: 4 byte length, "ftyp", then brand (e.g. heic)
        data = b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00"
        assert len(data) >= 12
        assert data[4:8] == b"ftyp"
        assert b"heic" in data[8:24]
        assert _is_heif(data) is True

    def test_returns_true_for_mif1_ftyp(self):
        data = b"\x00\x00\x00\x18ftypmif1\x00\x00\x00\x00"
        assert _is_heif(data) is True

    def test_returns_true_for_heix_ftyp(self):
        data = b"\x00\x00\x00\x18ftypheix\x00\x00\x00\x00"
        assert _is_heif(data) is True

    def test_returns_true_for_msf1_ftyp(self):
        data = b"\x00\x00\x00\x18ftypmsf1\x00\x00\x00\x00"
        assert _is_heif(data) is True

    def test_returns_false_when_ftyp_but_wrong_brand(self):
        data = b"\x00\x00\x00\x18ftypiso5\x00\x00\x00\x00"  # not heic/mif1/heix/msf1
        assert _is_heif(data) is False


class TestScanReceiptEndpoint:
    """Tests for POST /receipts/scan. Uses TestClient for multipart file upload."""

    @pytest.fixture
    def client(self):
        return TestClient(app)

    def test_401_when_no_authorization(self, client):
        # No auth header
        response = client.post(
            "/receipts/scan",
            files={"image": ("receipt.jpg", b"\xff\xd8\xff", "image/jpeg")},
        )
        assert response.status_code == 401

    def test_400_when_empty_image(self, client):
        with patch("app.main.get_user_headers") as mheaders:
            mheaders.return_value = ({"Authorization": "Bearer x"}, None)
            response = client.post(
                "/receipts/scan",
                files={"image": ("empty.jpg", b"", "image/jpeg")},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert response.status_code == 400
        data = response.json()
        assert data.get("ok") is False
        assert "empty" in data.get("message", "").lower()
        assert data.get("items") == []

    def test_200_returns_items_and_purchase_date_when_vision_succeeds(self, client):
        mock_result = {
            "items": [
                {"name": "Oat Milk", "quantity": 1, "unit": "ea"},
                {"name": "Bananas", "quantity": 2, "unit": "lb"},
            ],
            "purchase_date": "2026-01-10",
        }
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.services.receipt_vision.parse_receipt_image") as mparse,
        ):
            mheaders.return_value = ({"Authorization": "Bearer x"}, None)
            mparse.return_value = mock_result
            # Minimal JPEG magic bytes
            jpeg_bytes = (
                b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
            )
            response = client.post(
                "/receipts/scan",
                files={"image": ("receipt.jpg", jpeg_bytes, "image/jpeg")},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert response.status_code == 200
        data = response.json()
        assert data.get("ok") is True
        assert len(data["items"]) == 2
        assert data["items"][0]["name"] == "Oat Milk"
        assert data["items"][1]["name"] == "Bananas"
        assert data["purchase_date"] == "2026-01-10"

    def test_200_returns_empty_items_when_vision_returns_empty(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.services.receipt_vision.parse_receipt_image") as mparse,
        ):
            mheaders.return_value = ({"Authorization": "Bearer x"}, None)
            mparse.return_value = {"items": [], "purchase_date": None}
            jpeg_bytes = b"\xff\xd8\xff\xd9"
            response = client.post(
                "/receipts/scan",
                files={"image": ("r.jpg", jpeg_bytes, "image/jpeg")},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert response.status_code == 200
        data = response.json()
        assert data["ok"] is True
        assert data["items"] == []
        assert data.get("purchase_date") is None

    def test_400_when_heif_content_and_conversion_fails(self, client):
        # Send bytes that look like HEIF (ftyp + heic) so the endpoint tries heif_to_jpeg
        heif_like = b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00\x00\x00\x00\x00"
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.api.receipts.heif_to_jpeg") as mheif,
        ):
            mheaders.return_value = ({"Authorization": "Bearer x"}, None)
            mheif.side_effect = Exception("Invalid HEIF")
            response = client.post(
                "/receipts/scan",
                files={"image": ("photo.heic", heif_like, "image/heic")},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert response.status_code == 400
        data = response.json()
        assert data.get("ok") is False
        assert "HEIC" in data.get("message", "")
        assert data.get("items") == []

    def test_200_when_heif_conversion_succeeds(self, client):
        heif_like = b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00\x00\x00\x00\x00"
        jpeg_after_convert = (
            b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
        )
        mock_result = {
            "items": [{"name": "Coffee", "quantity": 1, "unit": "ea"}],
            "purchase_date": None,
        }
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.api.receipts.heif_to_jpeg", return_value=jpeg_after_convert),
            patch("app.services.receipt_vision.parse_receipt_image") as mparse,
        ):
            mheaders.return_value = ({"Authorization": "Bearer x"}, None)
            mparse.return_value = mock_result
            response = client.post(
                "/receipts/scan",
                files={"image": ("photo.heic", heif_like, "image/heic")},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert response.status_code == 200
        assert response.json()["ok"] is True
        assert response.json()["items"][0]["name"] == "Coffee"

    def test_200_treats_unknown_mime_as_jpeg(self, client):
        with (
            patch("app.main.get_user_headers") as mheaders,
            patch("app.services.receipt_vision.parse_receipt_image") as mparse,
        ):
            mheaders.return_value = ({"Authorization": "Bearer x"}, None)
            mparse.return_value = {"items": [], "purchase_date": None}
            response = client.post(
                "/receipts/scan",
                files={"image": ("file.bin", b"\xff\xd8\xff\xd9", "application/octet-stream")},
                headers={"Authorization": "Bearer fake-jwt"},
            )
        assert response.status_code == 200
        assert response.json()["ok"] is True
