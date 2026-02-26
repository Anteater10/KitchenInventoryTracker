"""Unit tests for app.utils.expiration."""

from datetime import date

import pytest

from app.utils.expiration import (
    days_left,
    expiration_weight,
    parse_iso_date,
)


class TestParseIsoDate:
    def test_returns_none_for_none(self):
        assert parse_iso_date(None) is None

    def test_returns_none_for_empty_string(self):
        assert parse_iso_date("") is None

    def test_parses_iso_date_string(self):
        assert parse_iso_date("2025-03-15") == date(2025, 3, 15)

    def test_parses_iso_datetime_with_z(self):
        assert parse_iso_date("2025-03-15T00:00:00Z") == date(2025, 3, 15)

    def test_returns_none_for_invalid_string(self):
        assert parse_iso_date("not-a-date") is None
        assert parse_iso_date("2025-13-45") is None


class TestDaysLeft:
    def test_returns_none_for_none_input(self):
        assert days_left(None) is None

    def test_returns_none_for_invalid_date_string(self):
        assert days_left("invalid") is None

    def test_positive_days_when_future(self):
        today = date(2025, 2, 19)
        assert days_left("2025-02-25", today=today) == 6

    def test_zero_when_expires_today(self):
        today = date(2025, 2, 19)
        assert days_left("2025-02-19", today=today) == 0

    def test_negative_days_when_past(self):
        today = date(2025, 2, 19)
        assert days_left("2025-02-10", today=today) == -9

    def test_uses_today_when_not_provided(self):
        # Just ensure it returns an int when given valid date
        result = days_left("2030-01-01")
        assert result is not None
        assert isinstance(result, int)


class TestExpirationWeight:
    def test_none_returns_half(self):
        assert expiration_weight(None) == 0.5

    def test_expired_returns_zero(self):
        assert expiration_weight(-1) == 0.0
        assert expiration_weight(-10) == 0.0

    def test_0_or_1_days_returns_three(self):
        assert expiration_weight(0) == 3.0
        assert expiration_weight(1) == 3.0

    def test_2_or_3_days_returns_two(self):
        assert expiration_weight(2) == 2.0
        assert expiration_weight(3) == 2.0

    def test_4_to_7_days_returns_one(self):
        assert expiration_weight(4) == 1.0
        assert expiration_weight(7) == 1.0

    def test_over_7_days_returns_half(self):
        assert expiration_weight(8) == 0.5
        assert expiration_weight(100) == 0.5
