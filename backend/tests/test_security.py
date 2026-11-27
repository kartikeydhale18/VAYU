from datetime import timedelta
import bcrypt
import pytest
from fastapi import HTTPException

from backend.app.core.security import (
    get_password_hash,
    verify_password,
    create_access_token,
    decode_access_token,
)


def test_password_hash_and_verify_roundtrip():
    secret = "Vayu@2026!Strong"
    hashed = get_password_hash(secret)

    assert hashed != secret
    assert verify_password(secret, hashed) is True
    assert verify_password("WrongPassword123", hashed) is False


def test_legacy_bcrypt_verification_supported():
    secret = "LegacyPass#1"
    legacy_hash = bcrypt.hashpw(secret.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

    assert verify_password(secret, legacy_hash) is True
    assert verify_password("bad-guess", legacy_hash) is False


def test_jwt_create_and_decode_roundtrip():
    token = create_access_token({"sub": "user-123", "email": "a@b.com"})
    payload = decode_access_token(token)

    assert payload["sub"] == "user-123"
    assert payload["email"] == "a@b.com"
    assert "exp" in payload


def test_jwt_expired_raises_401():
    expired_token = create_access_token(
        {"sub": "user-123"},
        expires_delta=timedelta(seconds=-10),
    )
    with pytest.raises(HTTPException) as exc_info:
        decode_access_token(expired_token)
    assert exc_info.value.status_code == 401


def test_jwt_tampered_raises_401():
    token = create_access_token({"sub": "user-123"})
    tampered = token[:-4] + "XXXX"
    with pytest.raises(HTTPException) as exc_info:
        decode_access_token(tampered)
    assert exc_info.value.status_code == 401
