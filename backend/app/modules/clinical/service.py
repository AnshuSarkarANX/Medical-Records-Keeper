from __future__ import annotations

import secrets
import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.models import Organization, Patient, Prescription, Staff, Visit
from app.modules.auth.service import ActorContext
from app.modules.clinical.schemas import PrescriptionCreateIn, VisitCreateIn
from app.modules.consent import service as consent_service
from app.services.audit import record_audit


def _verification_code() -> str:
    return secrets.token_hex(4).upper()


async def _new_verification_code(db: AsyncSession) -> str:
    for _ in range(5):
        code = _verification_code()
        existing = await db.scalar(
            select(Prescription.id).where(Prescription.verification_code == code)
        )
        if existing is None:
            return code
    raise AppError(
        "Could not generate a verification code",
        status_code=500,
        code="verification_code_failed",
    )


async def _require_active_grant(
    db: AsyncSession,
    *,
    organization_id: uuid.UUID,
    patient_id: uuid.UUID,
) -> None:
    grant = await consent_service.find_active_grant(
        db,
        patient_id=patient_id,
        organization_id=organization_id,
    )
    if grant is None:
        raise AppError(
            "No active access grant for this patient",
            status_code=403,
            code="no_active_grant",
        )


async def create_visit(
    db: AsyncSession,
    *,
    staff: Staff,
    organization: Organization,
    payload: VisitCreateIn,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> Visit:
    patient = await db.get(Patient, payload.patient_id)
    if patient is None or not patient.is_active:
        raise AppError("Patient not found", status_code=404, code="patient_not_found")

    await _require_active_grant(
        db,
        organization_id=organization.id,
        patient_id=patient.id,
    )

    now = datetime.now(UTC)
    visit = Visit(
        patient_id=patient.id,
        organization_id=organization.id,
        doctor_staff_id=staff.id,
        visited_at=payload.visited_at or now,
        chief_complaint=payload.chief_complaint,
        vitals=payload.vitals or {},
        diagnosis=payload.diagnosis,
        notes=payload.notes,
        status="completed",
    )
    db.add(visit)
    await db.flush()

    await record_audit(
        db,
        actor_type="staff",
        actor_id=staff.id,
        organization_id=organization.id,
        patient_id=patient.id,
        action="visit.created",
        entity_type="visit",
        entity_id=visit.id,
        metadata={"visited_at": visit.visited_at.isoformat()},
        ip_address=ip_address,
        user_agent=user_agent,
    )

    await db.commit()
    await db.refresh(visit)
    return visit


async def create_prescription(
    db: AsyncSession,
    *,
    staff: Staff,
    organization: Organization,
    payload: PrescriptionCreateIn,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> Prescription:
    visit = await db.get(Visit, payload.visit_id)
    if visit is None:
        raise AppError("Visit not found", status_code=404, code="visit_not_found")

    grant = await consent_service.find_active_grant(
        db,
        patient_id=visit.patient_id,
        organization_id=organization.id,
    )
    if grant is None and visit.organization_id != organization.id:
        raise AppError(
            "No active access grant for this patient",
            status_code=403,
            code="no_active_grant",
        )

    now = datetime.now(UTC)
    prescription = Prescription(
        patient_id=visit.patient_id,
        visit_id=visit.id,
        organization_id=organization.id,
        doctor_staff_id=staff.id,
        diagnosis=payload.diagnosis or visit.diagnosis,
        content=payload.content,
        notes=payload.notes,
        status="issued",
        verification_code=await _new_verification_code(db),
        issued_at=now,
    )
    db.add(prescription)
    await db.flush()

    await record_audit(
        db,
        actor_type="staff",
        actor_id=staff.id,
        organization_id=organization.id,
        patient_id=prescription.patient_id,
        action="prescription.issued",
        entity_type="prescription",
        entity_id=prescription.id,
        metadata={"verification_code": prescription.verification_code},
        ip_address=ip_address,
        user_agent=user_agent,
    )

    await db.commit()
    await db.refresh(prescription)
    return prescription


async def list_visits_for_provider(
    db: AsyncSession,
    *,
    patient_id: uuid.UUID,
    organization: Organization,
) -> list[Visit]:
    grant = await consent_service.find_active_grant(
        db,
        patient_id=patient_id,
        organization_id=organization.id,
    )
    statement = select(Visit).where(Visit.patient_id == patient_id)
    if grant is None:
        statement = statement.where(Visit.organization_id == organization.id)

    result = await db.scalars(statement.order_by(Visit.visited_at.desc()).limit(100))
    return list(result)


async def list_prescriptions_for_provider(
    db: AsyncSession,
    *,
    patient_id: uuid.UUID,
    organization: Organization,
) -> list[Prescription]:
    grant = await consent_service.find_active_grant(
        db,
        patient_id=patient_id,
        organization_id=organization.id,
    )
    statement = select(Prescription).where(Prescription.patient_id == patient_id)
    if grant is None:
        statement = statement.where(Prescription.organization_id == organization.id)

    result = await db.scalars(statement.order_by(Prescription.issued_at.desc()).limit(100))
    return list(result)


async def list_visits_for_patient(db: AsyncSession, patient_id: uuid.UUID) -> list[Visit]:
    result = await db.scalars(
        select(Visit)
        .where(Visit.patient_id == patient_id)
        .order_by(Visit.visited_at.desc())
        .limit(100)
    )
    return list(result)


async def list_prescriptions_for_patient(
    db: AsyncSession,
    patient_id: uuid.UUID,
) -> list[Prescription]:
    result = await db.scalars(
        select(Prescription)
        .where(Prescription.patient_id == patient_id)
        .order_by(Prescription.issued_at.desc())
        .limit(100)
    )
    return list(result)


async def get_prescription(
    db: AsyncSession,
    *,
    prescription_id: uuid.UUID,
    context: ActorContext,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> Prescription:
    prescription = await db.get(Prescription, prescription_id)
    if prescription is None:
        raise AppError(
            "Prescription not found",
            status_code=404,
            code="prescription_not_found",
        )

    if context.patient is not None:
        if prescription.patient_id != context.patient.id:
            raise AppError(
                "Prescription not found",
                status_code=404,
                code="prescription_not_found",
            )
        actor_type = "patient"
        actor_id = context.patient.id
    elif context.staff is not None and context.organization is not None:
        grant = await consent_service.find_active_grant(
            db,
            patient_id=prescription.patient_id,
            organization_id=context.organization.id,
        )
        if grant is None and prescription.organization_id != context.organization.id:
            raise AppError(
                "No active access grant for this patient",
                status_code=403,
                code="no_active_grant",
            )
        actor_type = "staff"
        actor_id = context.staff.id
    else:
        raise AppError("Not authenticated", status_code=401, code="not_authenticated")

    await record_audit(
        db,
        actor_type=actor_type,
        actor_id=actor_id,
        organization_id=prescription.organization_id,
        patient_id=prescription.patient_id,
        action="prescription.viewed",
        entity_type="prescription",
        entity_id=prescription.id,
        metadata={"verification_code": prescription.verification_code},
        ip_address=ip_address,
        user_agent=user_agent,
    )
    await db.commit()
    return prescription
