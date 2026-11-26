from __future__ import annotations

import asyncio
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select

from app.core.db import SessionLocal, engine
from app.models import Organization, Patient, Prescription, Staff, Visit

ORGANIZATIONS = (
    ("Demo Clinic", "clinic", "919900000001", "Clinic Owner", "12 Main Street", "CL-1001"),
    ("Demo Hospital", "hospital", "919900000002", "Hospital Owner", "1 Health Road", "HOSP-2002"),
    (
        "Demo Diagnostic Center",
        "diagnostic_center",
        "919900000003",
        "Lab Owner",
        "5 Lab Lane",
        "LAB-3003",
    ),
)

EXTRA_STAFF = (
    ("919900000011", "919900000001", "Dr Clinic", "doctor"),
    ("919900000012", "919900000002", "Dr Hospital", "doctor"),
    ("919900000013", "919900000003", "Lab Tech", "lab_tech"),
)

PATIENT_PHONE = "919900000021"

# Stable code makes the clinical sample idempotent across repeated seed runs.
SAMPLE_VERIFICATION_CODE = "DEMO1234"


async def seed() -> None:
    now = datetime.now(UTC)

    async with SessionLocal() as db:
        for name, org_type, owner_phone, owner_name, address, license_number in ORGANIZATIONS:
            organization = await db.scalar(
                select(Organization).where(Organization.owner_phone == owner_phone)
            )
            if organization is not None:
                if not organization.address:
                    organization.address = address
                if not organization.license_number:
                    organization.license_number = license_number
                continue

            organization = Organization(
                name=name,
                type=org_type,
                owner_phone=owner_phone,
                address=address,
                license_number=license_number,
                is_verified=False,
            )
            db.add(organization)
            await db.flush()
            db.add(
                Staff(
                    organization_id=organization.id,
                    phone=owner_phone,
                    full_name=owner_name,
                    role="org_admin",
                    is_active=True,
                    last_login_at=now,
                )
            )

        for phone, owner_phone, full_name, role in EXTRA_STAFF:
            organization = await db.scalar(
                select(Organization).where(Organization.owner_phone == owner_phone)
            )
            if organization is None:
                continue

            existing = await db.scalar(select(Staff).where(Staff.phone == phone))
            if existing is not None:
                continue

            db.add(
                Staff(
                    organization_id=organization.id,
                    phone=phone,
                    full_name=full_name,
                    role=role,
                    is_active=True,
                )
            )

        patient = await db.scalar(select(Patient).where(Patient.phone == PATIENT_PHONE))
        if patient is None:
            patient = Patient(
                phone=PATIENT_PHONE,
                full_name="Demo Patient",
                date_of_birth=date(1990, 1, 1),
                sex="male",
                blood_group="O+",
                email=None,
                medical_history={
                    "allergies": ["Penicillin"],
                    "conditions": ["Asthma"],
                    "lifelong_diseases": ["Asthma"],
                    "past_records": "Demo record. No real patient data.",
                },
                phone_verified_at=now,
                profile_completed_at=now,
                is_active=True,
            )
            db.add(patient)
            await db.flush()

        # One completed visit and one issued prescription so a freshly seeded
        # environment has records to inspect and print without any setup clicks.
        # No access grant is created: the consent flow stays clean to test.
        existing_sample = await db.scalar(
            select(Prescription.id).where(
                Prescription.verification_code == SAMPLE_VERIFICATION_CODE
            )
        )
        if existing_sample is None:
            clinic = await db.scalar(
                select(Organization).where(Organization.owner_phone == "919900000001")
            )
            doctor = await db.scalar(select(Staff).where(Staff.phone == "919900000011"))
            if clinic is not None and doctor is not None:
                visited_at = now - timedelta(days=2)
                visit = Visit(
                    patient_id=patient.id,
                    organization_id=clinic.id,
                    doctor_staff_id=doctor.id,
                    visited_at=visited_at,
                    chief_complaint="Fever and cough",
                    vitals={"temperature": "38.2 C", "bp": "120/80", "pulse": "88 /min"},
                    diagnosis="Upper respiratory infection",
                    notes="Demo visit. No real patient data.",
                    status="completed",
                )
                db.add(visit)
                await db.flush()
                db.add(
                    Prescription(
                        patient_id=patient.id,
                        visit_id=visit.id,
                        organization_id=clinic.id,
                        doctor_staff_id=doctor.id,
                        diagnosis=visit.diagnosis,
                        content={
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
                            "advice": "Rest, drink water",
                            "follow_up": "Review after 5 days",
                        },
                        notes="Demo prescription. No real patient data.",
                        status="issued",
                        verification_code=SAMPLE_VERIFICATION_CODE,
                        issued_at=visited_at,
                    )
                )

        await db.commit()

    await engine.dispose()

    print("Demo data ready (idempotent):")
    print("  Clinic owner: 919900000001 | doctor: 919900000011")
    print("  Hospital owner: 919900000002 | doctor: 919900000012")
    print("  Diagnostic center owner: 919900000003 | lab tech: 919900000013")
    print("  Patient: 919900000021")
    print("  Sample data: 1 visit + 1 issued prescription (code DEMO1234)")
    print("Log in with any phone above. Demo OTP codes appear on screen.")


if __name__ == "__main__":
    asyncio.run(seed())
