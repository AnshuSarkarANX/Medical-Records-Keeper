from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import AuditLog, Prescription
from tests.helpers import (
    AUTH_API,
    ORG_API,
    create_patient_with_profile,
    login_patient,
    login_staff,
    signup_org,
)

CLINICAL_API = "/api/v1/clinical"
CONSENT_API = "/api/v1/consent"

CONTENT = {
    "medications": [
        {
            "name": "Paracetamol",
            "dose": "500 mg",
            "frequency": "3 times daily",
            "duration": "5 days",
            "instructions": "After food",
        }
    ],
    "tests": ["CBC", "Blood sugar fasting"],
    "advice": "Rest and drink water",
    "follow_up": "Review after 5 days",
}


@pytest.fixture(autouse=True)
def no_otp_cooldown(monkeypatch: pytest.MonkeyPatch) -> None:
    """Clinical tests switch roles repeatedly; OTP cooldown is tested elsewhere."""
    monkeypatch.setattr(settings, "otp_resend_seconds", 0)


async def setup_consented_clinic(
    client: AsyncClient,
    *,
    patient_phone: str,
    org_phone: str,
    doctor_phone: str,
) -> dict:
    patient = await create_patient_with_profile(client, patient_phone, "Clinical Patient")
    await client.post(f"{AUTH_API}/logout")

    assert (await signup_org(client, org_phone, name="Clinical Clinic")).status_code == 200
    added = await client.post(
        f"{ORG_API}/me/staff",
        json={"phone": doctor_phone, "full_name": "Dr Clinical", "role": "doctor"},
    )
    assert added.status_code == 201, added.text

    request = await client.post(
        f"{CONSENT_API}/requests",
        json={
            "patient_phone": patient_phone,
            "channels": ["sms"],
            "duration_minutes": 120,
        },
    )
    assert request.status_code == 200, request.text
    consent = request.json()

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, patient_phone)
    approved = await client.post(
        f"{CONSENT_API}/my/requests/{consent['id']}/approve",
        json={"code": consent["demo_code"]},
    )
    assert approved.status_code == 200, approved.text

    await client.post(f"{AUTH_API}/logout")
    await login_staff(client, doctor_phone)
    return {"patient": patient, "grant": approved.json()}


async def create_visit_and_prescription(client: AsyncClient, patient_id: str) -> tuple[dict, dict]:
    visit_response = await client.post(
        f"{CLINICAL_API}/visits",
        json={
            "patient_id": patient_id,
            "chief_complaint": "Fever and cough",
            "vitals": {"bp": "120/80", "temp": "38.5"},
            "diagnosis": "Viral fever",
            "notes": "Rest for 3 days",
        },
    )
    assert visit_response.status_code == 200, visit_response.text
    visit = visit_response.json()

    prescription_response = await client.post(
        f"{CLINICAL_API}/prescriptions",
        json={"visit_id": visit["id"], "content": CONTENT},
    )
    assert prescription_response.status_code == 200, prescription_response.text
    return visit, prescription_response.json()


async def test_doctor_creates_visit_and_prescription(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    data = await setup_consented_clinic(
        client,
        patient_phone="919878000001",
        org_phone="919878000002",
        doctor_phone="919878000003",
    )
    visit, prescription = await create_visit_and_prescription(client, data["patient"]["id"])

    assert visit["status"] == "completed"
    assert visit["vitals"]["bp"] == "120/80"
    assert visit["doctor_staff_id"] is not None
    assert prescription["status"] == "issued"
    assert prescription["issued_at"] is not None
    assert len(prescription["verification_code"]) == 8
    assert prescription["content"] == CONTENT
    assert prescription["visit_id"] == visit["id"]
    assert prescription["patient_id"] == data["patient"]["id"]

    visits = await client.get(f"{CLINICAL_API}/patients/{data['patient']['id']}/visits")
    assert visits.status_code == 200
    assert len(visits.json()) == 1

    prescriptions = await client.get(
        f"{CLINICAL_API}/patients/{data['patient']['id']}/prescriptions"
    )
    assert prescriptions.status_code == 200
    assert len(prescriptions.json()) == 1

    visit_audits = await db_session.scalar(
        select(func.count()).select_from(AuditLog).where(AuditLog.action == "visit.created")
    )
    assert visit_audits == 1
    issue_audits = await db_session.scalar(
        select(func.count()).select_from(AuditLog).where(AuditLog.action == "prescription.issued")
    )
    assert issue_audits == 1


async def test_patient_views_records_and_prescription(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    data = await setup_consented_clinic(
        client,
        patient_phone="919878000010",
        org_phone="919878000011",
        doctor_phone="919878000012",
    )
    _, prescription = await create_visit_and_prescription(client, data["patient"]["id"])

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, "919878000010")

    visits = await client.get(f"{CLINICAL_API}/my/visits")
    assert visits.status_code == 200
    assert len(visits.json()) == 1

    prescriptions = await client.get(f"{CLINICAL_API}/my/prescriptions")
    assert prescriptions.status_code == 200
    assert len(prescriptions.json()) == 1

    printed = await client.get(f"{CLINICAL_API}/prescriptions/{prescription['id']}")
    assert printed.status_code == 200
    details = printed.json()
    assert details["content"] == CONTENT
    assert details["doctor"]["full_name"] == "Dr Clinical"
    assert details["clinic"]["name"] == "Clinical Clinic"
    assert details["patient"]["full_name"] == "Clinical Patient"
    assert details["patient"]["age"] is not None
    assert details["patient"]["sex"] == "male"

    viewed_audits = await db_session.scalar(
        select(func.count()).select_from(AuditLog).where(AuditLog.action == "prescription.viewed")
    )
    assert viewed_audits == 1

    await client.post(f"{AUTH_API}/logout")
    await create_patient_with_profile(client, "919878000013", "Other Patient")
    blocked = await client.get(f"{CLINICAL_API}/prescriptions/{prescription['id']}")
    assert blocked.status_code == 404
    assert blocked.json()["code"] == "prescription_not_found"


async def test_reception_cannot_write(client: AsyncClient) -> None:
    await create_patient_with_profile(client, "919878000020", "Clinical Patient")
    await client.post(f"{AUTH_API}/logout")
    assert (await signup_org(client, "919878000021")).status_code == 200

    added = await client.post(
        f"{ORG_API}/me/staff",
        json={
            "phone": "919878000022",
            "full_name": "Front Desk",
            "role": "reception",
        },
    )
    assert added.status_code == 201
    await client.post(f"{AUTH_API}/logout")
    await login_staff(client, "919878000022")

    visit = await client.post(
        f"{CLINICAL_API}/visits",
        json={"patient_id": "00000000-0000-0000-0000-000000000001"},
    )
    assert visit.status_code == 403
    assert visit.json()["code"] == "role_required"

    prescription = await client.post(
        f"{CLINICAL_API}/prescriptions",
        json={"visit_id": "00000000-0000-0000-0000-000000000001", "content": {}},
    )
    assert prescription.status_code == 403
    assert prescription.json()["code"] == "role_required"


async def test_grant_required_and_revoke_blocks_new_records(client: AsyncClient) -> None:
    patient = await create_patient_with_profile(client, "919878000030", "Clinical Patient")
    await client.post(f"{AUTH_API}/logout")
    assert (await signup_org(client, "919878000031")).status_code == 200
    added = await client.post(
        f"{ORG_API}/me/staff",
        json={"phone": "919878000032", "full_name": "Dr No Grant", "role": "doctor"},
    )
    assert added.status_code == 201
    await client.post(f"{AUTH_API}/logout")
    await login_staff(client, "919878000032")

    blocked = await client.post(
        f"{CLINICAL_API}/visits",
        json={"patient_id": patient["id"]},
    )
    assert blocked.status_code == 403
    assert blocked.json()["code"] == "no_active_grant"


async def test_revoked_grant_blocks_new_records_but_keeps_own_visits(
    client: AsyncClient,
) -> None:
    data = await setup_consented_clinic(
        client,
        patient_phone="919878000040",
        org_phone="919878000041",
        doctor_phone="919878000042",
    )
    patient_id = data["patient"]["id"]
    await create_visit_and_prescription(client, patient_id)

    await client.post(f"{AUTH_API}/logout")
    await login_patient(client, "919878000040")
    revoke = await client.post(f"{CONSENT_API}/my/grants/{data['grant']['id']}/revoke")
    assert revoke.status_code == 200

    await client.post(f"{AUTH_API}/logout")
    await login_staff(client, "919878000042")
    blocked = await client.post(f"{CLINICAL_API}/visits", json={"patient_id": patient_id})
    assert blocked.status_code == 403
    assert blocked.json()["code"] == "no_active_grant"

    own_visits = await client.get(f"{CLINICAL_API}/patients/{patient_id}/visits")
    assert own_visits.status_code == 200
    assert len(own_visits.json()) == 1


async def test_cross_org_cannot_access_records(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    data = await setup_consented_clinic(
        client,
        patient_phone="919878000050",
        org_phone="919878000051",
        doctor_phone="919878000052",
    )
    _, prescription = await create_visit_and_prescription(client, data["patient"]["id"])
    visit_id = prescription["visit_id"]
    patient_id = data["patient"]["id"]

    await client.post(f"{AUTH_API}/logout")
    assert (await signup_org(client, "919878000053", name="Other Org")).status_code == 200
    added = await client.post(
        f"{ORG_API}/me/staff",
        json={"phone": "919878000054", "full_name": "Dr Other", "role": "doctor"},
    )
    assert added.status_code == 201
    await client.post(f"{AUTH_API}/logout")
    await login_staff(client, "919878000054")

    visits = await client.get(f"{CLINICAL_API}/patients/{patient_id}/visits")
    assert visits.status_code == 200
    assert visits.json() == []

    printed = await client.get(f"{CLINICAL_API}/prescriptions/{prescription['id']}")
    assert printed.status_code == 403
    assert printed.json()["code"] == "no_active_grant"

    new_prescription = await client.post(
        f"{CLINICAL_API}/prescriptions",
        json={"visit_id": visit_id, "content": CONTENT},
    )
    assert new_prescription.status_code == 403
    assert new_prescription.json()["code"] == "no_active_grant"

    stored = await db_session.scalar(
        select(func.count()).select_from(Prescription).where(Prescription.id == prescription["id"])
    )
    assert stored == 1
