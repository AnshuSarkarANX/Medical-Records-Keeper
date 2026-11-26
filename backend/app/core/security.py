import hashlib
import hmac
import secrets

from app.core.config import settings


def generate_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _otp_message(purpose: str, destination: str, code: str) -> bytes:
    return f"{purpose}:{destination}:{code}".encode()


def hash_otp(purpose: str, destination: str, code: str) -> str:
    return hmac.new(
        settings.otp_hmac_secret.encode(),
        _otp_message(purpose, destination, code),
        hashlib.sha256,
    ).hexdigest()


def verify_otp_hash(purpose: str, destination: str, code: str, expected_hash: str) -> bool:
    return hmac.compare_digest(
        hash_otp(purpose, destination, code),
        expected_hash,
    )


def generate_session_token() -> str:
    return secrets.token_urlsafe(32)


def hash_session_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
