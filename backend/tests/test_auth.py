from __future__ import annotations

from datetime import UTC, datetime, timedelta

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Organization, OtpCode, Patient, Staff

API = "/api/v1/auth"


async def request_code(
    client: AsyncClient,
    phone: str,
    purpose: str = "patient_login",
) -> str:
    response = await client.post(
        f"{API}/otp/request",
        json={"phone": phone, "purpose": purpose},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["demo_code"] is not None
    return body["demo_code"]


async def verify_code(
    client: AsyncClient,
    phone: str,
    code: str,
    purpose: str = "patient_login",
):
    return await client.post(
        f"{API}/otp/verify",
        json={"phone": phone, "purpose": purpose, "code": code},
    )


async def test_patient_otp_login_creates_patient(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    phone = "919876543210"
    code = await request_code(client, phone)

    response = await verify_code(client, phone, code)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["actor_type"] == "patient"
    assert body["patient"]["phone"] == phone
    assert body["patient"]["onboarding_required"] is True

    me = await client.get(f"{API}/me")
    assert me.status_code == 200
    assert me.json()["patient"]["phone"] == phone

    patient = await db_session.scalar(select(Patient).where(Patient.phone == phone))
    assert patient is not None
    assert patient.phone_verified_at is not None


async def test_wrong_code_then_correct(client: AsyncClient) -> None:
    phone = "919876543211"
    code = await request_code(client, phone)
    wrong = "000000" if code != "000000" else "111111"

    failed = await verify_code(client, phone, wrong)
    assert failed.status_code == 400
    assert failed.json()["code"] == "otp_invalid"

    success = await verify_code(client, phone, code)
    assert success.status_code == 200


async def test_expired_code_rejected(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    phone = "919876543212"
    code = await request_code(client, phone)

    otp = await db_session.scalar(select(OtpCode).where(OtpCode.destination == phone))
    assert otp is not None
    otp.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    await db_session.commit()

    response = await verify_code(client, phone, code)
    assert response.status_code == 400
    assert response.json()["code"] == "otp_expired"


async def test_attempt_cap(client: AsyncClient) -> None:
    phone = "919876543213"
    code = await request_code(client, phone)
    wrong = "000000" if code != "000000" else "111111"

    for _ in range(5):
        response = await verify_code(client, phone, wrong)
        assert response.status_code == 400

    response = await verify_code(client, phone, code)
    assert response.status_code == 429
    assert response.json()["code"] == "otp_attempts_exceeded"


async def test_resend_cooldown(client: AsyncClient) -> None:
    phone = "919876543214"
    await request_code(client, phone)

    response = await client.post(
        f"{API}/otp/request",
        json={"phone": phone, "purpose": "patient_login"},
    )
    assert response.status_code == 429
    assert response.json()["code"] == "otp_cooldown"


async def test_staff_login_with_organization(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    organization = Organization(
        name="Test Clinic",
        type="clinic",
        owner_phone="919876543220",
    )
    db_session.add(organization)
    await db_session.flush()

    staff = Staff(
        organization_id=organization.id,
        phone="919876543221",
        full_name="Dr Test",
        role="doctor",
    )
    db_session.add(staff)
    await db_session.commit()

    code = await request_code(client, staff.phone, purpose="staff_login")
    response = await verify_code(client, staff.phone, code, purpose="staff_login")
    assert response.status_code == 200, response.text

    body = response.json()
    assert body["actor_type"] == "staff"
    assert body["staff"]["role"] == "doctor"
    assert body["staff"]["organization"]["name"] == "Test Clinic"

    me = await client.get(f"{API}/me")
    assert me.status_code == 200
    assert me.json()["staff"]["organization"]["type"] == "clinic"


async def test_staff_login_unknown_phone(client: AsyncClient) -> None:
    response = await client.post(
        f"{API}/otp/request",
        json={"phone": "919876543222", "purpose": "staff_login"},
    )
    assert response.status_code == 404
    assert response.json()["code"] == "staff_not_found"


async def test_logout_revokes_session(client: AsyncClient) -> None:
    phone = "919876543215"
    code = await request_code(client, phone)
    assert (await verify_code(client, phone, code)).status_code == 200
    assert (await client.get(f"{API}/me")).status_code == 200

    logout = await client.post(f"{API}/logout")
    assert logout.status_code == 200

    me = await client.get(f"{API}/me")
    assert me.status_code == 401


async def test_invalid_phone_rejected(client: AsyncClient) -> None:
    response = await client.post(
        f"{API}/otp/request",
        json={"phone": "0000000000", "purpose": "patient_login"},
    )
    assert response.status_code == 422
    assert response.json()["code"] == "invalid_phone"


async def test_disallowed_origin_rejected(client: AsyncClient) -> None:
    response = await client.post(
        f"{API}/otp/request",
        headers={"origin": "https://evil.example"},
        json={"phone": "919876543216", "purpose": "patient_login"},
    )
    assert response.status_code == 403
    assert response.json()["code"] == "origin_not_allowed"
