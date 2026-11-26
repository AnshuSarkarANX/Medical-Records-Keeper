from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.http import client_ip
from app.models import Organization, Patient, Prescription, Staff
from app.modules.auth.dependencies import (
    get_actor_context,
    get_patient_context,
    get_staff_context,
    require_roles,
)
from app.modules.auth.service import ActorContext
from app.modules.clinical import service
from app.modules.clinical.schemas import (
    ClinicBrief,
    PrescriberBrief,
    PrescriptionCreateIn,
    PrescriptionOut,
    PrescriptionPatientBrief,
    VisitCreateIn,
    VisitOut,
)
from app.modules.patients.service import calculate_age

router = APIRouter(prefix="/clinical", tags=["clinical"])


async def _prescription_out_with_details(
    db: AsyncSession,
    prescription: Prescription,
) -> PrescriptionOut:
    doctor = None
    if prescription.doctor_staff_id is not None:
        doctor = await db.get(Staff, prescription.doctor_staff_id)

    clinic = await db.get(Organization, prescription.organization_id)
    patient = await db.get(Patient, prescription.patient_id)

    base = PrescriptionOut.model_validate(prescription)
    base.doctor = PrescriberBrief.model_validate(doctor) if doctor is not None else None
    base.clinic = ClinicBrief.model_validate(clinic) if clinic is not None else None
    base.patient = (
        PrescriptionPatientBrief(
            id=patient.id,
            full_name=patient.full_name,
            phone=patient.phone,
            date_of_birth=patient.date_of_birth,
            age=calculate_age(patient.date_of_birth),
            sex=patient.sex,
            blood_group=patient.blood_group,
        )
        if patient is not None
        else None
    )
    return base


@router.post("/visits", response_model=VisitOut)
async def create_visit(
    payload: VisitCreateIn,
    request: Request,
    context: Annotated[ActorContext, Depends(require_roles("doctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> VisitOut:
    assert context.staff is not None
    assert context.organization is not None
    visit = await service.create_visit(
        db,
        staff=context.staff,
        organization=context.organization,
        payload=payload,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    return VisitOut.model_validate(visit)


@router.post("/prescriptions", response_model=PrescriptionOut)
async def create_prescription(
    payload: PrescriptionCreateIn,
    request: Request,
    context: Annotated[ActorContext, Depends(require_roles("doctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PrescriptionOut:
    assert context.staff is not None
    assert context.organization is not None
    prescription = await service.create_prescription(
        db,
        staff=context.staff,
        organization=context.organization,
        payload=payload,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    return PrescriptionOut.model_validate(prescription)


@router.get("/patients/{patient_id}/visits", response_model=list[VisitOut])
async def list_provider_visits(
    patient_id: UUID,
    context: Annotated[ActorContext, Depends(get_staff_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[VisitOut]:
    assert context.organization is not None
    visits = await service.list_visits_for_provider(
        db,
        patient_id=patient_id,
        organization=context.organization,
    )
    return [VisitOut.model_validate(visit) for visit in visits]


@router.get("/patients/{patient_id}/prescriptions", response_model=list[PrescriptionOut])
async def list_provider_prescriptions(
    patient_id: UUID,
    context: Annotated[ActorContext, Depends(get_staff_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[PrescriptionOut]:
    assert context.organization is not None
    prescriptions = await service.list_prescriptions_for_provider(
        db,
        patient_id=patient_id,
        organization=context.organization,
    )
    return [PrescriptionOut.model_validate(item) for item in prescriptions]


@router.get("/my/visits", response_model=list[VisitOut])
async def list_my_visits(
    context: Annotated[ActorContext, Depends(get_patient_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[VisitOut]:
    assert context.patient is not None
    visits = await service.list_visits_for_patient(db, context.patient.id)
    return [VisitOut.model_validate(visit) for visit in visits]


@router.get("/my/prescriptions", response_model=list[PrescriptionOut])
async def list_my_prescriptions(
    context: Annotated[ActorContext, Depends(get_patient_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[PrescriptionOut]:
    assert context.patient is not None
    prescriptions = await service.list_prescriptions_for_patient(db, context.patient.id)
    return [PrescriptionOut.model_validate(item) for item in prescriptions]


@router.get("/prescriptions/{prescription_id}", response_model=PrescriptionOut)
async def get_prescription(
    prescription_id: UUID,
    request: Request,
    context: Annotated[ActorContext, Depends(get_actor_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> PrescriptionOut:
    prescription = await service.get_prescription(
        db,
        prescription_id=prescription_id,
        context=context,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    return await _prescription_out_with_details(db, prescription)
