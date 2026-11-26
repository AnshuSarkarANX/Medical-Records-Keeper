from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import AppError
from app.core.security import generate_otp, hash_otp, verify_otp_hash
from app.models import AccessGrant, ConsentRequest, Organization, Patient, Staff
from app.modules.auth import service as auth_service
from app.modules.consent.schemas import ConsentRequestCreateIn
from app.services.audit import record_audit
from app.services.consent_sender import get_consent_sender
from app.services.notifications import notify_patient, notify_staff

CONSENT_DURATION_OPTIONS: dict[str, tuple[tuple[int, str], ...]] = {
    "clinic": ((30, "30 minutes"), (60, "1 hour"), (120, "2 hours")),
    "hospital": ((10080, "1 week"), (20160, "2 weeks"), (43200, "1 month")),
    "diagnostic_center": ((4320, "3 days"), (7200, "5 days"), (10080, "7 days")),
}

CONSENT_CODE_PURPOSE = "consent_grant"


def allowed_durations(organization_type: str) -> tuple[tuple[int, str], ...]:
    return CONSENT_DURATION_OPTIONS.get(organization_type, ())


def duration_label(organization_type: str, minutes: int) -> str:
    for option_minutes, label in allowed_durations(organization_type):
        if option_minutes == minutes:
            return label
    return f"{minutes} minutes"


def validate_duration(organization_type: str, minutes: int) -> None:
    if minutes not in {option[0] for option in allowed_durations(organization_type)}:
        raise AppError(
            "Duration is not allowed for this organization type",
            status_code=422,
            code="invalid_duration",
        )


def effective_status(request: ConsentRequest, now: datetime | None = None) -> str:
    now = now or datetime.now(UTC)
    if request.status == "pending" and request.code_expires_at <= now:
        return "expired"
    return request.status


def grant_is_active(grant: AccessGrant, now: datetime | None = None) -> bool:
    now = now or datetime.now(UTC)
    return grant.revoked_at is None and grant.starts_at <= now < grant.expires_at


async def create_request(
    db: AsyncSession,
    *,
    organization: Organization,
    staff: Staff,
    payload: ConsentRequestCreateIn,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> tuple[ConsentRequest, str | None]:
    phone = auth_service.normalize_phone(payload.patient_phone)
    channels = list(dict.fromkeys(payload.channels))
    if not channels:
        raise AppError("Select at least one channel", status_code=422, code="channels_required")

    validate_duration(organization.type, payload.duration_minutes)

    patient = await db.scalar(select(Patient).where(Patient.phone == phone))
    if patient is None or not patient.is_active:
        raise AppError(
            "No patient found for this phone",
            status_code=404,
            code="patient_not_found",
        )

    now = datetime.now(UTC)
    request_id = uuid.uuid4()
    code = generate_otp()

    request = ConsentRequest(
        id=request_id,
        patient_id=patient.id,
        organization_id=organization.id,
        requested_by_staff_id=staff.id,
        channels=channels,
        duration_minutes=payload.duration_minutes,
        code_hash=hash_otp(CONSENT_CODE_PURPOSE, str(request_id), code),
        code_expires_at=now + timedelta(minutes=settings.consent_code_ttl_minutes),
        code_sent_at=now,
        attempts=0,
        max_attempts=settings.consent_code_max_attempts,
        status="pending",
    )
    db.add(request)
    await db.flush()

    await record_audit(
        db,
        actor_type="staff",
        actor_id=staff.id,
        organization_id=organization.id,
        patient_id=patient.id,
        action="consent.requested",
        entity_type="consent_request",
        entity_id=request.id,
        metadata={
            "channels": channels,
            "duration_minutes": payload.duration_minutes,
        },
        ip_address=ip_address,
        user_agent=user_agent,
    )
    await notify_patient(
        db,
        patient_id=patient.id,
        type="consent_requested",
        title=f"{organization.name} requested access to your records",
        body=(
            f"Requested access for {duration_label(organization.type, payload.duration_minutes)}. "
            "Approve with the code sent to you."
        ),
        payload={"consent_request_id": str(request.id), "organization_id": str(organization.id)},
    )

    try:
        await get_consent_sender().send(
            patient_phone=patient.phone,
            patient_email=patient.email,
            channels=channels,
            code=code,
            organization_name=organization.name,
        )
    except Exception:
        await db.rollback()
        raise

    await db.commit()
    await db.refresh(request)

    return request, code if settings.demo_mode else None


async def list_requests_for_org(
    db: AsyncSession,
    organization_id: uuid.UUID,
) -> list[tuple[ConsentRequest, Patient]]:
    rows = await db.execute(
        select(ConsentRequest, Patient)
        .join(Patient, Patient.id == ConsentRequest.patient_id)
        .where(ConsentRequest.organization_id == organization_id)
        .order_by(ConsentRequest.created_at.desc())
        .limit(100)
    )
    return list(rows.all())


async def list_requests_for_patient(
    db: AsyncSession,
    patient_id: uuid.UUID,
) -> list[tuple[ConsentRequest, Organization]]:
    rows = await db.execute(
        select(ConsentRequest, Organization)
        .join(Organization, Organization.id == ConsentRequest.organization_id)
        .where(ConsentRequest.patient_id == patient_id)
        .order_by(ConsentRequest.created_at.desc())
        .limit(100)
    )
    return list(rows.all())


async def list_grants_for_org(
    db: AsyncSession,
    organization_id: uuid.UUID,
) -> list[tuple[AccessGrant, Patient]]:
    rows = await db.execute(
        select(AccessGrant, Patient)
        .join(Patient, Patient.id == AccessGrant.patient_id)
        .where(AccessGrant.organization_id == organization_id)
        .order_by(AccessGrant.created_at.desc())
        .limit(100)
    )
    return list(rows.all())


async def list_grants_for_patient(
    db: AsyncSession,
    patient_id: uuid.UUID,
) -> list[tuple[AccessGrant, Organization]]:
    rows = await db.execute(
        select(AccessGrant, Organization)
        .join(Organization, Organization.id == AccessGrant.organization_id)
        .where(AccessGrant.patient_id == patient_id)
        .order_by(AccessGrant.created_at.desc())
        .limit(100)
    )
    return list(rows.all())


async def approve_request(
    db: AsyncSession,
    *,
    request_id: uuid.UUID,
    code: str,
    patient: Patient | None = None,
    staff: Staff | None = None,
    organization: Organization | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> AccessGrant:
    statement = select(ConsentRequest).where(ConsentRequest.id == request_id)
    if patient is not None:
        statement = statement.where(ConsentRequest.patient_id == patient.id)
        actor_type = "patient"
        actor_id = patient.id
    elif staff is not None and organization is not None:
        statement = statement.where(ConsentRequest.organization_id == organization.id)
        actor_type = "staff"
        actor_id = staff.id
    else:
        raise AppError("Invalid approver", status_code=400, code="invalid_approver")

    now = datetime.now(UTC)
    request = await db.scalar(statement.with_for_update())
    if request is None:
        raise AppError(
            "Consent request not found",
            status_code=404,
            code="consent_not_found",
        )

    patient = await db.get(Patient, request.patient_id)
    assert patient is not None

    if request.status == "approved":
        raise AppError(
            "Consent already approved",
            status_code=409,
            code="consent_already_approved",
        )
    if request.status != "pending":
        raise AppError(
            "Consent request is not pending",
            status_code=409,
            code="consent_not_pending",
        )
    if request.code_expires_at <= now:
        request.status = "expired"
        await db.commit()
        raise AppError(
            "Consent code expired. Ask the provider for a new request.",
            status_code=400,
            code="consent_code_expired",
        )
    if request.attempts >= request.max_attempts:
        raise AppError(
            "Too many attempts. Ask the provider for a new request.",
            status_code=429,
            code="consent_attempts_exceeded",
        )

    if not verify_otp_hash(CONSENT_CODE_PURPOSE, str(request.id), code, request.code_hash):
        request.attempts += 1
        await db.commit()
        raise AppError(
            "Invalid consent code",
            status_code=400,
            code="consent_code_invalid",
        )

    request.status = "approved"
    request.approved_at = now

    grant = AccessGrant(
        patient_id=request.patient_id,
        organization_id=request.organization_id,
        consent_request_id=request.id,
        scopes=["read", "write"],
        starts_at=now,
        expires_at=now + timedelta(minutes=request.duration_minutes),
    )
    db.add(grant)
    await db.flush()

    await record_audit(
        db,
        actor_type=actor_type,
        actor_id=actor_id,
        organization_id=request.organization_id,
        patient_id=patient.id,
        action="consent.approved",
        entity_type="access_grant",
        entity_id=grant.id,
        metadata={
            "consent_request_id": str(request.id),
            "duration_minutes": request.duration_minutes,
        },
        ip_address=ip_address,
        user_agent=user_agent,
    )
    if request.requested_by_staff_id is not None:
        await notify_staff(
            db,
            staff_id=request.requested_by_staff_id,
            type="consent_approved",
            title="Access approved",
            body=(
                f"Access for {patient.full_name or patient.phone} approved until "
                f"{grant.expires_at.isoformat()}."
            ),
            payload={
                "grant_id": str(grant.id),
                "patient_id": str(patient.id),
                "consent_request_id": str(request.id),
            },
        )

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError(
            "Consent already approved",
            status_code=409,
            code="consent_already_approved",
        ) from None

    await db.refresh(grant)
    return grant


async def revoke_grant(
    db: AsyncSession,
    *,
    grant_id: uuid.UUID,
    patient: Patient | None = None,
    staff: Staff | None = None,
    organization: Organization | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> AccessGrant:
    statement = select(AccessGrant).where(AccessGrant.id == grant_id)
    if patient is not None:
        statement = statement.where(AccessGrant.patient_id == patient.id)
        actor_type = "patient"
        actor_id = patient.id
    elif staff is not None and organization is not None:
        statement = statement.where(AccessGrant.organization_id == organization.id)
        actor_type = "staff"
        actor_id = staff.id
    else:
        raise AppError("Invalid revoker", status_code=400, code="invalid_revoker")

    now = datetime.now(UTC)
    grant = await db.scalar(statement.with_for_update())
    if grant is None:
        raise AppError(
            "Access grant not found",
            status_code=404,
            code="grant_not_found",
        )
    if grant.revoked_at is not None:
        raise AppError(
            "Access already revoked",
            status_code=409,
            code="grant_already_revoked",
        )

    subject = await db.get(Patient, grant.patient_id)
    assert subject is not None

    grant.revoked_at = now
    await record_audit(
        db,
        actor_type=actor_type,
        actor_id=actor_id,
        organization_id=grant.organization_id,
        patient_id=grant.patient_id,
        action="grant.revoked",
        entity_type="access_grant",
        entity_id=grant.id,
        metadata={"consent_request_id": str(grant.consent_request_id)},
        ip_address=ip_address,
        user_agent=user_agent,
    )

    request = await db.get(ConsentRequest, grant.consent_request_id)
    if request is not None and request.requested_by_staff_id is not None:
        await notify_staff(
            db,
            staff_id=request.requested_by_staff_id,
            type="access_revoked",
            title="Access revoked",
            body=f"Access for {subject.full_name or subject.phone} was revoked.",
            payload={"grant_id": str(grant.id), "patient_id": str(subject.id)},
        )

    await db.commit()
    await db.refresh(grant)
    return grant


async def find_active_grant(
    db: AsyncSession,
    *,
    patient_id: uuid.UUID,
    organization_id: uuid.UUID,
    now: datetime | None = None,
) -> AccessGrant | None:
    now = now or datetime.now(UTC)
    return await db.scalar(
        select(AccessGrant)
        .where(
            AccessGrant.patient_id == patient_id,
            AccessGrant.organization_id == organization_id,
            AccessGrant.revoked_at.is_(None),
            AccessGrant.starts_at <= now,
            AccessGrant.expires_at > now,
        )
        .order_by(AccessGrant.expires_at.desc())
        .limit(1)
    )


async def get_patient_for_provider(
    db: AsyncSession,
    *,
    staff: Staff,
    organization: Organization,
    patient_id: uuid.UUID,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> tuple[Patient, AccessGrant]:
    now = datetime.now(UTC)
    grant = await find_active_grant(
        db,
        patient_id=patient_id,
        organization_id=organization.id,
        now=now,
    )
    if grant is None:
        raise AppError(
            "No active access grant for this patient",
            status_code=403,
            code="no_active_grant",
        )

    patient = await db.get(Patient, patient_id)
    if patient is None or not patient.is_active:
        raise AppError(
            "Patient not found",
            status_code=404,
            code="patient_not_found",
        )

    await record_audit(
        db,
        actor_type="staff",
        actor_id=staff.id,
        organization_id=organization.id,
        patient_id=patient.id,
        action="patient.viewed",
        entity_type="patient",
        entity_id=patient.id,
        metadata={"grant_id": str(grant.id)},
        ip_address=ip_address,
        user_agent=user_agent,
    )
    await db.commit()

    return patient, grant
