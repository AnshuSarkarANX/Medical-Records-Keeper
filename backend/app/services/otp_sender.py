from typing import Protocol

from app.core.config import settings
from app.core.errors import AppError


class OtpSender(Protocol):
    async def send(self, *, destination: str, code: str, purpose: str) -> None: ...


class DemoOtpSender:
    """Demo sender. The code is returned to the client by the API instead."""

    async def send(self, *, destination: str, code: str, purpose: str) -> None:
        return None


class DisabledOtpSender:
    """Fails loudly until a real SMS/email provider is configured."""

    async def send(self, *, destination: str, code: str, purpose: str) -> None:
        raise AppError(
            "OTP delivery provider is not configured",
            status_code=503,
            code="otp_provider_unavailable",
        )


def get_otp_sender() -> OtpSender:
    if settings.demo_mode:
        return DemoOtpSender()
    return DisabledOtpSender()
