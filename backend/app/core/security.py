from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
import base64
import binascii
import hashlib
import hmac
import json
import logging
import os
import bcrypt
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from jose import jwt, JWTError
from fastapi import HTTPException, status
from sqlalchemy import JSON
from sqlalchemy.types import TypeDecorator
from backend.app.core.config import settings

logger = logging.getLogger("vayu.security")

try:
    from argon2 import PasswordHasher  # type: ignore[import-not-found]
    _argon2_hasher = PasswordHasher(
        time_cost=3,
        memory_cost=65536,  # 64 MiB
        parallelism=4,
    )
except ImportError:
    _argon2_hasher = None


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify plain password against Argon2id, scrypt, or legacy bcrypt hash."""
    try:
        if hashed_password.startswith("$argon2") and _argon2_hasher is not None:
            return _argon2_hasher.verify(hashed_password, plain_password)

        if hashed_password.startswith("scrypt$"):
            _, n_str, r_str, p_str, salt_b64, digest_b64 = hashed_password.split("$", 5)
            salt = base64.b64decode(salt_b64)
            expected = base64.b64decode(digest_b64)
            derived = hashlib.scrypt(
                plain_password.encode("utf-8"),
                salt=salt,
                n=int(n_str),
                r=int(r_str),
                p=int(p_str),
                dklen=len(expected),
            )
            return hmac.compare_digest(derived, expected)

        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except Exception:
        return False


def get_password_hash(password: str) -> str:
    """
    Hash password using Argon2id when available, falling back to
    memory-hard RFC 7914 scrypt (stdlib) instead of bcrypt.
    """
    if _argon2_hasher is not None:
        return _argon2_hasher.hash(password)

    n, r, p = 16384, 8, 1
    salt = os.urandom(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=n,
        r=r,
        p=p,
        dklen=32,
    )
    salt_b64 = base64.b64encode(salt).decode("ascii")
    digest_b64 = base64.b64encode(derived).decode("ascii")
    return f"scrypt${n}${r}${p}${salt_b64}${digest_b64}"


def create_access_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    """Generate signed JWT access token."""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)

    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and validate JWT access token."""
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.ALGORITHM])
        return payload
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )


_ENC_PREFIX = "enc::v1::"
_DEV_STATIC_DATA_KEY = hashlib.sha256(b"vayu-dev-only-static-data-key-set-DATA_ENCRYPTION_KEY-in-prod").digest()


def _get_aes256_key() -> bytes:
    """
    Return the 32-byte AES-256 key strictly from DATA_ENCRYPTION_KEY (independent of JWT_SECRET_KEY)
    so rotating JWT_SECRET_KEY never breaks encrypted database rows.
    """
    raw_secret = (settings.DATA_ENCRYPTION_KEY or "").strip()
    if raw_secret:
        try:
            decoded = base64.urlsafe_b64decode(raw_secret.encode("ascii"))
            if len(decoded) == 32:
                return decoded
        except (ValueError, TypeError, binascii.Error):
            pass
        return hashlib.sha256(raw_secret.encode("utf-8")).digest()
    return _DEV_STATIC_DATA_KEY


def encrypt_text(plaintext: Optional[str]) -> Optional[str]:
    """Encrypt text with AES-256-GCM (authenticated encryption)."""
    if plaintext is None or plaintext == "" or plaintext.startswith(_ENC_PREFIX):
        return plaintext
    aesgcm = AESGCM(_get_aes256_key())
    nonce = os.urandom(12)
    ct = aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)
    token = base64.urlsafe_b64encode(nonce + ct).decode("ascii")
    return f"{_ENC_PREFIX}{token}"


def decrypt_text(value: Optional[str]) -> Optional[str]:
    """Decrypt AES-256-GCM ciphertext; returns legacy plaintext values unchanged."""
    if value is None or not value.startswith(_ENC_PREFIX):
        return value
    try:
        raw = base64.urlsafe_b64decode(value[len(_ENC_PREFIX):].encode("ascii"))
        nonce, ct = raw[:12], raw[12:]
        aesgcm = AESGCM(_get_aes256_key())
        return aesgcm.decrypt(nonce, ct, None).decode("utf-8")
    except (InvalidTag, ValueError, TypeError, binascii.Error) as exc:
        logger.warning("Failed to decrypt field (%r); returning raw value.", exc)
        return value


class EncryptedJSON(TypeDecorator):
    """
    Transparently encrypts JSON values with AES-256-GCM before storing in PostgreSQL
    and decrypts them on read, while remaining backward-compatible with plaintext rows.
    """

    impl = JSON
    cache_ok = True

    def process_bind_param(self, value: Any, dialect: Any) -> Any:
        if value is None:
            return None
        serialized = json.dumps(value, separators=(",", ":"))
        return {"_enc": encrypt_text(serialized)}

    def process_result_value(self, value: Any, dialect: Any) -> Any:
        if isinstance(value, dict) and isinstance(value.get("_enc"), str):
            decrypted = decrypt_text(value["_enc"])
            if decrypted and not decrypted.startswith(_ENC_PREFIX):
                return json.loads(decrypted)
        return value
