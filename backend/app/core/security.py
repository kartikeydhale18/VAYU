from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
import hashlib
import hmac
import os
import base64
import bcrypt
from jose import jwt, JWTError
from fastapi import HTTPException, status
from backend.app.core.config import settings

try:
    from argon2 import PasswordHasher
    from argon2.exceptions import VerifyMismatchError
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
