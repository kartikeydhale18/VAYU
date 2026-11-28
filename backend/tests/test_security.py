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


def test_aes256_gcm_field_encryption_and_legacy_passthrough():
    from backend.app.core.security import EncryptedJSON, decrypt_text, encrypt_text

    secret = "asthma_patient_sensitive_note"
    encrypted = encrypt_text(secret)
    assert encrypted is not None
    assert encrypted.startswith("enc::v1::")
    assert secret not in encrypted
    assert decrypt_text(encrypted) == secret

    # Legacy unencrypted values pass through unchanged
    assert decrypt_text("legacy_plaintext") == "legacy_plaintext"
    assert decrypt_text(None) is None

    # EncryptedJSON TypeDecorator roundtrip + legacy list passthrough
    col = EncryptedJSON()
    bound = col.process_bind_param(["asthma", "pregnant"], None)
    assert isinstance(bound, dict)
    assert isinstance(bound["_enc"], str) and bound["_enc"].startswith("enc::v1::")
    assert col.process_result_value(bound, None) == ["asthma", "pregnant"]
    assert col.process_result_value(["asthma"], None) == ["asthma"]

    # Rotating JWT_SECRET_KEY must not break decrypting existing data
    from unittest.mock import patch
    with patch("backend.app.core.security.settings.JWT_SECRET_KEY", "completely-new-rotated-jwt-secret-key"):
        assert decrypt_text(encrypted) == secret
