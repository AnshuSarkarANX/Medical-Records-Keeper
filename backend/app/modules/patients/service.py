from __future__ import annotations

from datetime import UTC, date, datetime

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.models import Patient
from app.modules.patients.schemas import MedicalHistoryIn, ProfileOut, ProfileUpdateIn


def calculate_age(date_of_birth: date | None, today: date | None = None) -> int | None:
    if date_of_birth is None:
        return None
    today = today or date.today()
    return (
        today.year
        - date_of_birth.year
        - ((today.month, today.day) < (date_of_birth.month, date_of_birth.day))
    )


def to_profile_out(patient: Patient) -> ProfileOut:
    return ProfileOut(
        id=patient.id,
        phone=patient.phone,
        email=patient.email,
        full_name=patient.full_name,
        date_of_birth=patient.date_of_birth,
        sex=patient.sex,
        blood_group=patient.blood_group,
        medical_history=MedicalHistoryIn.model_validate(patient.medical_history or {}),
        phone_verified_at=patient.phone_verified_at,
        profile_completed_at=patient.profile_completed_at,
        onboarding_required=patient.profile_completed_at is None,
    )


async def update_profile(
    db: AsyncSession,
    patient: Patient,
    payload: ProfileUpdateIn,
) -> Patient:
    email = str(payload.email).lower() if payload.email is not None else None

    if email is not None:
        conflict = await db.scalar(
            select(Patient.id).where(
                func.lower(Patient.email) == email,
                Patient.id != patient.id,
            )
        )
        if conflict is not None:
            raise AppError("Email already in use", status_code=409, code="email_in_use")

    patient.full_name = payload.full_name
    patient.date_of_birth = payload.date_of_birth
    patient.sex = payload.sex
    patient.blood_group = payload.blood_group
    patient.email = email
    patient.medical_history = payload.medical_history.model_dump()

    if patient.profile_completed_at is None:
        patient.profile_completed_at = datetime.now(UTC)

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError("Email already in use", status_code=409, code="email_in_use") from None

    await db.refresh(patient)
    return patient
