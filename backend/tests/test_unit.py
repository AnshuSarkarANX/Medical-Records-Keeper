from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from types import SimpleNamespace

import pytest

from app.core.errors import AppError
from app.core.security import (
    generate_otp,
    generate_session_token,
    hash_otp,
    hash_session_token,
    verify_otp_hash,
)
from app.modules.auth.service import normalize_phone
from app.modules.clinical.service import _verification_code
from app.modules.consent.service import effective_status, grant_is_active
from app.modules.patients.service import calculate_age


def test_generate_otp_is_six_digits() -> None:
    code = generate_otp()
    assert len(code) == 6
    assert code.isdigit()


def test_otp_hash_is_deterministic_and_bound_to_context() -> None:
    code = "123456"
    expected = hash_otp("patient_login", "919876543210", code)

    assert hash_otp("patient_login", "919876543210", code) == expected
    assert verify_otp_hash("patient_login", "919876543210", code, expected) is True
    assert verify_otp_hash("patient_login", "919876543210", "654321", expected) is False
    assert verify_otp_hash("org_signup", "919876543210", code, expected) is False
    assert verify_otp_hash("patient_login", "919876543211", code, expected) is False


def test_session_token_hashing() -> None:
    token = generate_session_token()
    token_hash = hash_session_token(token)

    assert len(token) >= 40
    assert len(token_hash) == 64
    assert hash_session_token(token) == token_hash
    assert hash_session_token(generate_session_token()) != token_hash


def test_normalize_phone_accepts_common_formats() -> None:
    assert normalize_phone("+1 (415) 555-0123") == "+14155550123"
    assert normalize_phone(" 415-555-0123 ") == "4155550123"


@pytest.mark.parametrize("phone", ["12345", "abcdef", "0123456789", ""])
def test_normalize_phone_rejects_invalid(phone: str) -> None:
    with pytest.raises(AppError) as exc:
        normalize_phone(phone)
    assert exc.value.code == "invalid_phone"


def test_app_error_fields() -> None:
    error = AppError("Nope", status_code=418, code="teapot")
    assert str(error) == "Nope"
    assert error.status_code == 418
    assert error.code == "teapot"


def test_effective_status() -> None:
    now = datetime.now(UTC)
    expired = SimpleNamespace(status="pending", code_expires_at=now - timedelta(seconds=1))
    pending = SimpleNamespace(status="pending", code_expires_at=now + timedelta(minutes=5))
    approved = SimpleNamespace(status="approved", code_expires_at=now - timedelta(minutes=5))

    assert effective_status(expired, now) == "expired"
    assert effective_status(pending, now) == "pending"
    assert effective_status(approved, now) == "approved"


def test_grant_is_active() -> None:
    now = datetime.now(UTC)
    active = SimpleNamespace(
        revoked_at=None,
        starts_at=now - timedelta(minutes=1),
        expires_at=now + timedelta(minutes=5),
    )
    revoked = SimpleNamespace(
        revoked_at=now,
        starts_at=now - timedelta(minutes=1),
        expires_at=now + timedelta(minutes=5),
    )
    expired = SimpleNamespace(
        revoked_at=None,
        starts_at=now - timedelta(hours=2),
        expires_at=now - timedelta(minutes=1),
    )
    future = SimpleNamespace(
        revoked_at=None,
        starts_at=now + timedelta(minutes=5),
        expires_at=now + timedelta(hours=2),
    )

    assert grant_is_active(active, now) is True
    assert grant_is_active(revoked, now) is False
    assert grant_is_active(expired, now) is False
    assert grant_is_active(future, now) is False


def test_calculate_age() -> None:
    today = date(2026, 11, 24)
    assert calculate_age(date(2000, 1, 1), today) == 26
    assert calculate_age(date(2000, 12, 1), today) == 25
    assert calculate_age(None, today) is None


def test_verification_code_format() -> None:
    code = _verification_code()
    assert len(code) == 8
    assert code == code.upper()
    assert all(character in "0123456789ABCDEF" for character in code)
