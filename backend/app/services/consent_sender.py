from __future__ import annotations

from typing import Protocol

from app.core.config import settings
from app.core.errors import AppError


class ConsentSender(Protocol):
    async def send(
        self,
        *,
        patient_phone: str,
        patient_email: str | None,
        channels: list[str],
        code: str,
        organization_name: str,
    ) -> None: ...


class DemoConsentSender:
    """Demo sender. The API returns the code to the provider screen instead."""

    async def send(
        self,
        *,
        patient_phone: str,
        patient_email: str | None,
        channels: list[str],
        code: str,
        organization_name: str,
    ) -> None:
        return None


class DisabledConsentSender:
    """Fails loudly until a real SMS/email provider is configured."""

    async def send(
        self,
        *,
        patient_phone: str,
        patient_email: str | None,
        channels: list[str],
        code: str,
        organization_name: str,
    ) -> None:
        raise AppError(
            "Consent delivery provider is not configured",
            status_code=503,
            code="consent_provider_unavailable",
        )


def get_consent_sender() -> ConsentSender:
    if settings.demo_mode:
        return DemoConsentSender()
    return DisabledConsentSender()
