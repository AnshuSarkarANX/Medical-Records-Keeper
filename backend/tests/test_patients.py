from __future__ import annotations

from datetime import date, timedelta

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Patient
from tests.helpers import login_patient, profile_payload

PATIENTS_API = "/api/v1/patients"


async def test_profile_requires_auth(client: AsyncClient) -> None:
    response = await client.get(f"{PATIENTS_API}/me")
    assert response.status_code == 401


async def test_onboarding_completes_profile(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    phone = "919876543240"
    await login_patient(client, phone)

    response = await client.put(f"{PATIENTS_API}/me", json=profile_payload())
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["full_name"] == "Test Patient"
    assert body["onboarding_required"] is False
    assert body["profile_completed_at"] is not None
    assert body["medical_history"]["allergies"] == ["Penicillin"]

    me = await client.get(f"{PATIENTS_API}/me")
    assert me.status_code == 200
    assert me.json()["medical_history"]["conditions"] == ["Diabetes"]

    patient = await db_session.scalar(select(Patient).where(Patient.phone == phone))
    assert patient is not None
    assert patient.full_name == "Test Patient"
    assert patient.profile_completed_at is not None


async def test_email_is_normalized(client: AsyncClient) -> None:
    phone = "919876543241"
    await login_patient(client, phone)

    response = await client.put(
        f"{PATIENTS_API}/me",
        json=profile_payload(email="Test.Patient@Example.COM"),
    )
    assert response.status_code == 200
    assert response.json()["email"] == "test.patient@example.com"


async def test_email_conflict_rejected(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    first_phone = "919876543242"
    second_phone = "919876543243"

    await login_patient(client, first_phone)
    first = await client.put(
        f"{PATIENTS_API}/me",
        json=profile_payload(email="shared@example.com"),
    )
    assert first.status_code == 200
    await client.post("/api/v1/auth/logout")

    await login_patient(client, second_phone)
    second = await client.put(
        f"{PATIENTS_API}/me",
        json=profile_payload(email="SHARED@example.com"),
    )
    assert second.status_code == 409
    assert second.json()["code"] == "email_in_use"

    stored = await db_session.scalar(select(Patient).where(Patient.phone == second_phone))
    assert stored is not None
    assert stored.email is None


async def test_future_date_of_birth_rejected(client: AsyncClient) -> None:
    phone = "919876543244"
    await login_patient(client, phone)

    future = date.today() + timedelta(days=1)
    response = await client.put(
        f"{PATIENTS_API}/me",
        json=profile_payload(date_of_birth=future.isoformat()),
    )
    assert response.status_code == 422


async def test_profile_can_be_updated_after_onboarding(client: AsyncClient) -> None:
    phone = "919876543245"
    await login_patient(client, phone)

    first = await client.put(f"{PATIENTS_API}/me", json=profile_payload())
    assert first.status_code == 200
    completed_at = first.json()["profile_completed_at"]

    second = await client.put(
        f"{PATIENTS_API}/me",
        json=profile_payload(full_name="Updated Name", blood_group="A+"),
    )
    assert second.status_code == 200
    assert second.json()["full_name"] == "Updated Name"
    assert second.json()["blood_group"] == "A+"
    assert second.json()["profile_completed_at"] == completed_at
