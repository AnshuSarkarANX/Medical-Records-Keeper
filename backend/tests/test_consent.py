from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import AppError
from app.models import AccessGrant, AuditLog, ConsentRequest, Notification
from app.modules.consent.service import allowed_durations, validate_duration
from tests.helpers import (
    create_patient_with_profile as make_patient,
)
from tests.helpers import (
    login_patient,
    login_staff,
    signup_org,
)

CONSENT_API = "/api/v1/consent"
AUTH_API = "/api/v1/auth"


@pytest.fixture(autouse=True)
def no_otp_cooldown(monkeypatch: pytest.MonkeyPatch) -> None:
    """Consent tests switch roles repeatedly; OTP cooldown is tested elsewhere."""
    monkeypatch.setattr(settings, "otp_resend_seconds", 0)


async def create_provider_request(
    client: AsyncClient,
    patient_phone: str,
    *,
    duration: int = 60,
    channels: list[str] | None = None,
) -> dict:
    response = await client.post(
        f"{CONSENT_API}/requests",
        json={
            "patient_phone": patient_phone,
            "channels": channels or ["sms"],
            "duration_minutes": duration,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize(
    ("org_type", "minutes"),
    [
        ("clinic", 30),
        ("clinic", 60),
        ("clinic", 120),
        ("hospital", 10080),
        ("hospital", 20160),
        ("hospital", 43200),
        ("diagnostic_center", 4320),
        ("diagnostic_center", 7200),
        ("diagnostic_center", 10080),
    ],
)
def test_allowed_duration_matrix(org_type: str, minutes: int) -> None:
    assert minutes in {option[0] for option in allowed_durations(org_type)}
    validate_duration(org_type, minutes)


@pytest.mark.parametrize(
    ("org_type", "minutes"),
    [
        ("clinic", 10080),
        ("hospital", 60),
        ("diagnostic_center", 60),
    ],
)
def test_disallowed_duration_rejected(org_type: str, minutes: int) -> None:
    with pytest.raises(AppError) as exc:
        validate_duration(org_type, minutes)
    assert exc.value.code == "invalid_duration"


async def test_consent_options_for_org_type(client: AsyncClient) -> None:
    assert (await signup_org(client, "919879000001")).status_code == 200

    response = await client.get(f"{CONSENT_API}/options")
    assert response.status_code == 200
    body = response.json()
    assert body["organization_type"] == "clinic"
    assert [item["minutes"] for item in body["durations"]] == [30, 60, 120]
    assert body["durations"][1]["label"] == "1 hour"


async def test_request_approve_view_and_audit(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    patient_phone = "919879000010"
    patient = await make_patient(client, patient_phone, "Consent Patient")
    await client.post(f"{AUTH_API}/logout")

    assert (await signup_org(client, "919879000011", name="Requesting Clinic")).status_code == 200

    created = await create_provider_request(
        client,
        patient_phone,
        duration=60,
        channels=["sms", "email"],
    )
    assert created["demo_code"] and len(created["demo_code"]) == 6
    assert created["status"] == "pending"
    assert created["channels"] == ["sms", "email"]
    assert created["patient"]["id"] == patient["id"]

    request_audits = await db_session.scalar(
        select(func.count()).select_from(AuditLog).where(AuditLog.action == "consent.requested")
    )
    assert request_audits == 1
    patient_notification = await db_session.scalar(
        select(Notification).where(Notification.type == "consent_requested")
    )
    assert patient_notification is not None
    assert str(patient_notification.patient_id) == patient["id"]

    request_id = created["id"]
    code = created["demo_code"]

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, patient_phone)
    mine = await client.get(f"{CONSENT_API}/my/requests")
    assert mine.status_code == 200
    assert len(mine.json()) == 1
    assert mine.json()[0]["organization"]["name"] == "Requesting Clinic"

    approved = await client.post(
        f"{CONSENT_API}/my/requests/{request_id}/approve",
        json={"code": code},
    )
    assert approved.status_code == 200, approved.text
    grant = approved.json()
    assert grant["is_active"] is True
    assert grant["scopes"] == ["read", "write"]
    assert datetime.fromisoformat(grant["expires_at"]) > datetime.now(UTC)

    grants = await client.get(f"{CONSENT_API}/my/grants")
    assert len(grants.json()) == 1
    assert grants.json()[0]["id"] == grant["id"]

    approved_audits = await db_session.scalar(
        select(func.count()).select_from(AuditLog).where(AuditLog.action == "consent.approved")
    )
    assert approved_audits == 1
    staff_notification = await db_session.scalar(
        select(Notification).where(Notification.type == "consent_approved")
    )
    assert staff_notification is not None

    await client.post(f"{AUTH_API}/logout")
    assert (await login_staff(client, "919879000011"))["staff"]["role"] == "org_admin"

    org_requests = await client.get(f"{CONSENT_API}/requests")
    assert len(org_requests.json()) == 1
    assert org_requests.json()[0]["status"] == "approved"

    org_grants = await client.get(f"{CONSENT_API}/grants")
    assert len(org_grants.json()) == 1
    assert org_grants.json()[0]["patient"]["id"] == patient["id"]
    assert org_grants.json()[0]["is_active"] is True

    view = await client.get(f"{CONSENT_API}/patients/{patient['id']}")
    assert view.status_code == 200, view.text
    assert view.json()["patient"]["full_name"] == "Consent Patient"
    assert view.json()["grant"]["id"] == grant["id"]

    view_audits = await db_session.scalar(
        select(func.count()).select_from(AuditLog).where(AuditLog.action == "patient.viewed")
    )
    assert view_audits == 1


async def test_wrong_consent_code_and_attempt_cap(client: AsyncClient) -> None:
    patient_phone = "919879000020"
    await login_patient(client, patient_phone)
    await client.post(f"{AUTH_API}/logout")

    assert (await signup_org(client, "919879000021")).status_code == 200
    created = await create_provider_request(client, patient_phone)
    request_id = created["id"]
    correct = created["demo_code"]
    wrong = "000000" if correct != "000000" else "111111"

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, patient_phone)

    for _ in range(5):
        response = await client.post(
            f"{CONSENT_API}/my/requests/{request_id}/approve",
            json={"code": wrong},
        )
        assert response.status_code == 400
        assert response.json()["code"] == "consent_code_invalid"

    response = await client.post(
        f"{CONSENT_API}/my/requests/{request_id}/approve",
        json={"code": correct},
    )
    assert response.status_code == 429
    assert response.json()["code"] == "consent_attempts_exceeded"


async def test_expired_consent_code(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    patient_phone = "919879000030"
    await login_patient(client, patient_phone)
    await client.post(f"{AUTH_API}/logout")

    assert (await signup_org(client, "919879000031")).status_code == 200
    created = await create_provider_request(client, patient_phone)

    request = await db_session.scalar(
        select(ConsentRequest).where(ConsentRequest.id == UUID(created["id"]))
    )
    assert request is not None
    request.code_expires_at = datetime.now(UTC) - timedelta(seconds=1)
    await db_session.commit()

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, patient_phone)
    response = await client.post(
        f"{CONSENT_API}/my/requests/{created['id']}/approve",
        json={"code": created["demo_code"]},
    )
    assert response.status_code == 400
    assert response.json()["code"] == "consent_code_expired"

    mine = await client.get(f"{CONSENT_API}/my/requests")
    assert mine.json()[0]["status"] == "expired"


async def test_revoke_blocks_provider_access(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    patient_phone = "919879000040"
    patient = await make_patient(client, patient_phone, "Revoke Patient")
    await client.post(f"{AUTH_API}/logout")

    assert (await signup_org(client, "919879000041")).status_code == 200
    created = await create_provider_request(client, patient_phone)

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, patient_phone)
    approved = await client.post(
        f"{CONSENT_API}/my/requests/{created['id']}/approve",
        json={"code": created["demo_code"]},
    )
    assert approved.status_code == 200
    grant_id = approved.json()["id"]

    await client.post(f"{AUTH_API}/logout")
    await login_staff(client, "919879000041")
    assert (await client.get(f"{CONSENT_API}/patients/{patient['id']}")).status_code == 200

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, patient_phone)
    revoked = await client.post(f"{CONSENT_API}/my/grants/{grant_id}/revoke")
    assert revoked.status_code == 200, revoked.text
    assert revoked.json()["is_active"] is False

    again = await client.post(f"{CONSENT_API}/my/grants/{grant_id}/revoke")
    assert again.status_code == 409
    assert again.json()["code"] == "grant_already_revoked"

    revoke_audits = await db_session.scalar(
        select(func.count()).select_from(AuditLog).where(AuditLog.action == "grant.revoked")
    )
    assert revoke_audits == 1

    await client.post(f"{AUTH_API}/logout")
    await login_staff(client, "919879000041")
    blocked = await client.get(f"{CONSENT_API}/patients/{patient['id']}")
    assert blocked.status_code == 403
    assert blocked.json()["code"] == "no_active_grant"


async def test_cross_org_and_patient_isolation(client: AsyncClient) -> None:
    patient_phone = "919879000050"
    patient = await make_patient(client, patient_phone, "Isolation Patient")
    await client.post(f"{AUTH_API}/logout")

    assert (await signup_org(client, "919879000051", name="Org A")).status_code == 200
    request_a = await create_provider_request(client, patient_phone)

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, patient_phone)
    grant_a = (
        await client.post(
            f"{CONSENT_API}/my/requests/{request_a['id']}/approve",
            json={"code": request_a["demo_code"]},
        )
    ).json()
    await client.post(f"{AUTH_API}/logout")

    assert (await signup_org(client, "919879000052", name="Org B")).status_code == 200
    blocked = await client.get(f"{CONSENT_API}/patients/{patient['id']}")
    assert blocked.status_code == 403
    assert blocked.json()["code"] == "no_active_grant"

    org_b_grants = await client.get(f"{CONSENT_API}/grants")
    assert org_b_grants.json() == []

    request_b = await create_provider_request(client, patient_phone, duration=30)
    org_b_requests = await client.get(f"{CONSENT_API}/requests")
    assert len(org_b_requests.json()) == 1
    assert org_b_requests.json()[0]["id"] == request_b["id"]

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, "919879000053")
    foreign_revoke = await client.post(f"{CONSENT_API}/my/grants/{grant_a['id']}/revoke")
    assert foreign_revoke.status_code == 404
    assert foreign_revoke.json()["code"] == "grant_not_found"


async def test_expired_grant_blocks_provider_access(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    patient_phone = "919879000060"
    patient = await make_patient(client, patient_phone, "Expired Grant Patient")
    await client.post(f"{AUTH_API}/logout")

    assert (await signup_org(client, "919879000061")).status_code == 200
    created = await create_provider_request(client, patient_phone)

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, patient_phone)
    grant = (
        await client.post(
            f"{CONSENT_API}/my/requests/{created['id']}/approve",
            json={"code": created["demo_code"]},
        )
    ).json()

    grant_row = await db_session.scalar(
        select(AccessGrant).where(AccessGrant.id == UUID(grant["id"]))
    )
    assert grant_row is not None
    grant_row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    await db_session.commit()

    await client.post(f"{AUTH_API}/logout")
    await login_staff(client, "919879000061")
    blocked = await client.get(f"{CONSENT_API}/patients/{patient['id']}")
    assert blocked.status_code == 403
    assert blocked.json()["code"] == "no_active_grant"

    grants = await client.get(f"{CONSENT_API}/grants")
    assert grants.json()[0]["is_active"] is False


async def test_validation_and_role_guards(client: AsyncClient) -> None:
    assert (await signup_org(client, "919879000070")).status_code == 200

    invalid_duration = await client.post(
        f"{CONSENT_API}/requests",
        json={
            "patient_phone": "919879000071",
            "channels": ["sms"],
            "duration_minutes": 10080,
        },
    )
    assert invalid_duration.status_code == 422
    assert invalid_duration.json()["code"] == "invalid_duration"

    unknown_patient = await client.post(
        f"{CONSENT_API}/requests",
        json={
            "patient_phone": "919879000072",
            "channels": ["sms"],
            "duration_minutes": 60,
        },
    )
    assert unknown_patient.status_code == 404
    assert unknown_patient.json()["code"] == "patient_not_found"

    empty_channels = await client.post(
        f"{CONSENT_API}/requests",
        json={
            "patient_phone": "919879000073",
            "channels": [],
            "duration_minutes": 60,
        },
    )
    assert empty_channels.status_code == 422

    patient_guard = await client.get(f"{CONSENT_API}/my/grants")
    assert patient_guard.status_code == 403
    assert patient_guard.json()["code"] == "patient_required"

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, "919879000080")
    staff_guard = await client.get(f"{CONSENT_API}/options")
    assert staff_guard.status_code == 403
    assert staff_guard.json()["code"] == "staff_required"


async def test_staff_can_verify_request_and_code_sent_at(client: AsyncClient) -> None:
    patient_phone = "919879000090"
    await login_patient(client, patient_phone)
    await client.post(f"{AUTH_API}/logout")

    assert (await signup_org(client, "919879000091", name="Verify Clinic")).status_code == 200
    created = await create_provider_request(client, patient_phone, duration=60)
    assert created["code_sent_at"] is not None
    request_id = created["id"]

    response = await client.post(
        f"{CONSENT_API}/requests/{request_id}/verify",
        json={"code": created["demo_code"]},
    )
    assert response.status_code == 200, response.text
    grant = response.json()
    assert grant["is_active"] is True

    grants = await client.get(f"{CONSENT_API}/grants")
    assert len(grants.json()) == 1
    assert grants.json()[0]["id"] == grant["id"]

    again = await client.post(
        f"{CONSENT_API}/requests/{request_id}/verify",
        json={"code": created["demo_code"]},
    )
    assert again.status_code == 409
    assert again.json()["code"] == "consent_already_approved"


async def test_other_org_cannot_verify_request(client: AsyncClient) -> None:
    patient_phone = "919879000100"
    await login_patient(client, patient_phone)
    await client.post(f"{AUTH_API}/logout")

    assert (await signup_org(client, "919879000101", name="Org A")).status_code == 200
    created = await create_provider_request(client, patient_phone)

    await client.post(f"{AUTH_API}/logout")
    assert (await signup_org(client, "919879000102", name="Org B")).status_code == 200

    response = await client.post(
        f"{CONSENT_API}/requests/{created['id']}/verify",
        json={"code": created["demo_code"]},
    )
    assert response.status_code == 404
    assert response.json()["code"] == "consent_not_found"


async def test_staff_can_revoke_grant(client: AsyncClient) -> None:
    patient_phone = "919879000110"
    await login_patient(client, patient_phone)
    await client.post(f"{AUTH_API}/logout")

    assert (await signup_org(client, "919879000111")).status_code == 200
    created = await create_provider_request(client, patient_phone)
    verified = await client.post(
        f"{CONSENT_API}/requests/{created['id']}/verify",
        json={"code": created["demo_code"]},
    )
    assert verified.status_code == 200
    grant_id = verified.json()["id"]

    response = await client.post(f"{CONSENT_API}/grants/{grant_id}/revoke")
    assert response.status_code == 200, response.text
    assert response.json()["is_active"] is False

    again = await client.post(f"{CONSENT_API}/grants/{grant_id}/revoke")
    assert again.status_code == 409
    assert again.json()["code"] == "grant_already_revoked"

    grants = await client.get(f"{CONSENT_API}/grants")
    assert grants.json()[0]["is_active"] is False
