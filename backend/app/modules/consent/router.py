from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.http import client_ip
from app.models import AccessGrant, ConsentRequest, Organization, Patient
from app.modules.auth.dependencies import get_patient_context, get_staff_context
from app.modules.auth.service import ActorContext
from app.modules.consent import service
from app.modules.consent.schemas import (
    AccessGrantPatientOut,
    AccessGrantProviderOut,
    AccessGrantSummary,
    ApproveConsentIn,
    ConsentDurationOption,
    ConsentOptionsOut,
    ConsentRequestCreateIn,
    ConsentRequestCreateOut,
    ConsentRequestPatientOut,
    ConsentRequestProviderOut,
    OrganizationBrief,
    PatientBrief,
    ProviderPatientOut,
)
from app.modules.patients.service import to_profile_out

router = APIRouter(prefix="/consent", tags=["consent"])


def _request_provider_out(
    request: ConsentRequest,
    patient: Patient,
    now: datetime,
) -> ConsentRequestProviderOut:
    return ConsentRequestProviderOut(
        id=request.id,
        patient=PatientBrief.model_validate(patient),
        channels=request.channels,
        duration_minutes=request.duration_minutes,
        status=service.effective_status(request, now),
        created_at=request.created_at,
        code_sent_at=request.code_sent_at,
        code_expires_at=request.code_expires_at,
        approved_at=request.approved_at,
    )


def _request_patient_out(
    request: ConsentRequest,
    organization: Organization,
    now: datetime,
) -> ConsentRequestPatientOut:
    return ConsentRequestPatientOut(
        id=request.id,
        organization=OrganizationBrief.model_validate(organization),
        channels=request.channels,
        duration_minutes=request.duration_minutes,
        status=service.effective_status(request, now),
        created_at=request.created_at,
        code_sent_at=request.code_sent_at,
        code_expires_at=request.code_expires_at,
        approved_at=request.approved_at,
    )


def _grant_provider_out(
    grant: AccessGrant,
    patient: Patient,
    now: datetime,
) -> AccessGrantProviderOut:
    return AccessGrantProviderOut(
        id=grant.id,
        patient=PatientBrief.model_validate(patient),
        scopes=grant.scopes,
        starts_at=grant.starts_at,
        expires_at=grant.expires_at,
        revoked_at=grant.revoked_at,
        is_active=service.grant_is_active(grant, now),
        created_at=grant.created_at,
    )


def _grant_patient_out(
    grant: AccessGrant,
    organization: Organization,
    now: datetime,
) -> AccessGrantPatientOut:
    return AccessGrantPatientOut(
        id=grant.id,
        organization=OrganizationBrief.model_validate(organization),
        scopes=grant.scopes,
        starts_at=grant.starts_at,
        expires_at=grant.expires_at,
        revoked_at=grant.revoked_at,
        is_active=service.grant_is_active(grant, now),
        created_at=grant.created_at,
    )


@router.get("/options", response_model=ConsentOptionsOut)
async def get_consent_options(
    context: Annotated[ActorContext, Depends(get_staff_context)],
) -> ConsentOptionsOut:
    assert context.organization is not None
    return ConsentOptionsOut(
        organization_type=context.organization.type,
        durations=[
            ConsentDurationOption(minutes=minutes, label=label)
            for minutes, label in service.allowed_durations(context.organization.type)
        ],
    )


@router.post("/requests", response_model=ConsentRequestCreateOut)
async def create_consent_request(
    payload: ConsentRequestCreateIn,
    request: Request,
    context: Annotated[ActorContext, Depends(get_staff_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ConsentRequestCreateOut:
    assert context.organization is not None
    assert context.staff is not None

    consent_request, demo_code = await service.create_request(
        db,
        organization=context.organization,
        staff=context.staff,
        payload=payload,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    patient = await db.get(Patient, consent_request.patient_id)
    assert patient is not None

    base = _request_provider_out(consent_request, patient, datetime.now(UTC))
    return ConsentRequestCreateOut(**base.model_dump(), demo_code=demo_code)


@router.post("/requests/{request_id}/verify", response_model=AccessGrantPatientOut)
async def verify_consent_request(
    request_id: UUID,
    payload: ApproveConsentIn,
    request: Request,
    context: Annotated[ActorContext, Depends(get_staff_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AccessGrantPatientOut:
    assert context.staff is not None
    assert context.organization is not None

    grant = await service.approve_request(
        db,
        request_id=request_id,
        code=payload.code,
        staff=context.staff,
        organization=context.organization,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    organization = await db.get(Organization, grant.organization_id)
    assert organization is not None
    return _grant_patient_out(grant, organization, datetime.now(UTC))


@router.get("/requests", response_model=list[ConsentRequestProviderOut])
async def list_org_consent_requests(
    context: Annotated[ActorContext, Depends(get_staff_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[ConsentRequestProviderOut]:
    assert context.organization is not None
    rows = await service.list_requests_for_org(db, context.organization.id)
    now = datetime.now(UTC)
    return [_request_provider_out(request, patient, now) for request, patient in rows]


@router.get("/grants", response_model=list[AccessGrantProviderOut])
async def list_org_access_grants(
    context: Annotated[ActorContext, Depends(get_staff_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[AccessGrantProviderOut]:
    assert context.organization is not None
    rows = await service.list_grants_for_org(db, context.organization.id)
    now = datetime.now(UTC)
    return [_grant_provider_out(grant, patient, now) for grant, patient in rows]


@router.post("/grants/{grant_id}/revoke", response_model=AccessGrantPatientOut)
async def revoke_org_access_grant(
    grant_id: UUID,
    request: Request,
    context: Annotated[ActorContext, Depends(get_staff_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AccessGrantPatientOut:
    assert context.staff is not None
    assert context.organization is not None

    grant = await service.revoke_grant(
        db,
        grant_id=grant_id,
        staff=context.staff,
        organization=context.organization,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    organization = await db.get(Organization, grant.organization_id)
    assert organization is not None
    return _grant_patient_out(grant, organization, datetime.now(UTC))


@router.get("/patients/{patient_id}", response_model=ProviderPatientOut)
async def get_provider_patient_view(
    patient_id: UUID,
    request: Request,
    context: Annotated[ActorContext, Depends(get_staff_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ProviderPatientOut:
    assert context.organization is not None
    assert context.staff is not None

    patient, grant = await service.get_patient_for_provider(
        db,
        staff=context.staff,
        organization=context.organization,
        patient_id=patient_id,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    return ProviderPatientOut(
        patient=to_profile_out(patient),
        grant=AccessGrantSummary(
            id=grant.id,
            scopes=grant.scopes,
            starts_at=grant.starts_at,
            expires_at=grant.expires_at,
        ),
    )


@router.get("/my/requests", response_model=list[ConsentRequestPatientOut])
async def list_my_consent_requests(
    context: Annotated[ActorContext, Depends(get_patient_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[ConsentRequestPatientOut]:
    assert context.patient is not None
    rows = await service.list_requests_for_patient(db, context.patient.id)
    now = datetime.now(UTC)
    return [_request_patient_out(request, organization, now) for request, organization in rows]


@router.post("/my/requests/{request_id}/approve", response_model=AccessGrantPatientOut)
async def approve_my_consent_request(
    request_id: UUID,
    payload: ApproveConsentIn,
    request: Request,
    context: Annotated[ActorContext, Depends(get_patient_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AccessGrantPatientOut:
    assert context.patient is not None

    grant = await service.approve_request(
        db,
        patient=context.patient,
        request_id=request_id,
        code=payload.code,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    organization = await db.get(Organization, grant.organization_id)
    assert organization is not None
    return _grant_patient_out(grant, organization, datetime.now(UTC))


@router.get("/my/grants", response_model=list[AccessGrantPatientOut])
async def list_my_access_grants(
    context: Annotated[ActorContext, Depends(get_patient_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[AccessGrantPatientOut]:
    assert context.patient is not None
    rows = await service.list_grants_for_patient(db, context.patient.id)
    now = datetime.now(UTC)
    return [_grant_patient_out(grant, organization, now) for grant, organization in rows]


@router.post("/my/grants/{grant_id}/revoke", response_model=AccessGrantPatientOut)
async def revoke_my_access_grant(
    grant_id: UUID,
    request: Request,
    context: Annotated[ActorContext, Depends(get_patient_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AccessGrantPatientOut:
    assert context.patient is not None

    grant = await service.revoke_grant(
        db,
        patient=context.patient,
        grant_id=grant_id,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    organization = await db.get(Organization, grant.organization_id)
    assert organization is not None
    return _grant_patient_out(grant, organization, datetime.now(UTC))
