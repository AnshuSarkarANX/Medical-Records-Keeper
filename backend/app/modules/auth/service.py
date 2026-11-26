from __future__ import annotations

import re
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import AppError
from app.core.security import (
    generate_otp,
    generate_session_token,
    hash_otp,
    hash_session_token,
    verify_otp_hash,
)
from app.models import Organization, OtpCode, Patient, Session, Staff
from app.services.otp_sender import get_otp_sender

_PHONE_PATTERN = re.compile(r"^\+?[1-9]\d{6,14}$")


@dataclass
class OtpRequestResult:
    code: str | None
    expires_in: int


@dataclass
class ActorContext:
    session: Session
    actor_type: str
    patient: Patient | None = None
    staff: Staff | None = None
    organization: Organization | None = None


@dataclass
class AuthResult:
    context: ActorContext
    token: str


def normalize_phone(raw: str) -> str:
    cleaned = re.sub(r"[^\d+]", "", raw.strip())
    if not _PHONE_PATTERN.match(cleaned):
        raise AppError("Invalid phone number", status_code=422, code="invalid_phone")
    return cleaned


def _now() -> datetime:
    return datetime.now(UTC)


async def _enforce_request_limits(
    db: AsyncSession,
    *,
    phone: str,
    purpose: str,
    ip_address: str | None,
) -> None:
    now = _now()

    cooldown_cutoff = now - timedelta(seconds=settings.otp_resend_seconds)
    recent_id = await db.scalar(
        select(OtpCode.id)
        .where(
            OtpCode.destination == phone,
            OtpCode.purpose == purpose,
            OtpCode.created_at > cooldown_cutoff,
        )
        .limit(1)
    )
    if recent_id is not None:
        raise AppError(
            "Please wait before requesting another code",
            status_code=429,
            code="otp_cooldown",
        )

    if ip_address:
        hour_cutoff = now - timedelta(hours=1)
        count = await db.scalar(
            select(func.count())
            .select_from(OtpCode)
            .where(OtpCode.ip_address == ip_address, OtpCode.created_at > hour_cutoff)
        )
        if count is not None and count >= settings.otp_ip_hourly_limit:
            raise AppError(
                "Too many code requests. Try again later.",
                status_code=429,
                code="otp_rate_limited",
            )


async def request_otp(
    db: AsyncSession,
    *,
    phone: str,
    purpose: str,
    ip_address: str | None = None,
) -> OtpRequestResult:
    phone = normalize_phone(phone)

    if purpose == "patient_login":
        patient = await db.scalar(select(Patient).where(Patient.phone == phone))
        if patient is not None and not patient.is_active:
            raise AppError("Account is inactive", status_code=403, code="account_inactive")
    elif purpose == "staff_login":
        staff = await db.scalar(select(Staff).where(Staff.phone == phone))
        if staff is None or not staff.is_active:
            raise AppError(
                "No active staff account for this phone",
                status_code=404,
                code="staff_not_found",
            )
    elif purpose == "org_signup":
        existing_staff = await db.scalar(select(Staff.id).where(Staff.phone == phone))
        if existing_staff is not None:
            raise AppError(
                "Phone already belongs to a staff account",
                status_code=409,
                code="phone_in_use",
            )
    else:
        raise AppError("Invalid OTP purpose", status_code=422, code="invalid_purpose")

    await _enforce_request_limits(db, phone=phone, purpose=purpose, ip_address=ip_address)

    now = _now()
    await db.execute(
        update(OtpCode)
        .where(
            OtpCode.destination == phone,
            OtpCode.purpose == purpose,
            OtpCode.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )

    code = generate_otp()
    otp = OtpCode(
        purpose=purpose,
        channel="sms",
        destination=phone,
        code_hash=hash_otp(purpose, phone, code),
        expires_at=now + timedelta(minutes=settings.otp_ttl_minutes),
        max_attempts=settings.otp_max_attempts,
        ip_address=ip_address,
    )
    db.add(otp)
    await db.commit()

    await get_otp_sender().send(destination=phone, code=code, purpose=purpose)

    return OtpRequestResult(
        code=code if settings.demo_mode else None,
        expires_in=settings.otp_ttl_minutes * 60,
    )


async def consume_otp(
    db: AsyncSession,
    *,
    phone: str,
    purpose: str,
    code: str,
) -> OtpCode:
    """Validate and consume a code without committing the caller's transaction."""
    phone = normalize_phone(phone)
    now = _now()

    otp = await db.scalar(
        select(OtpCode)
        .where(
            OtpCode.destination == phone,
            OtpCode.purpose == purpose,
            OtpCode.consumed_at.is_(None),
        )
        .order_by(OtpCode.created_at.desc())
        .limit(1)
        .with_for_update()
    )
    if otp is None:
        raise AppError("Invalid or expired code", status_code=400, code="otp_invalid")
    if otp.expires_at <= now:
        raise AppError("Code expired. Request a new one.", status_code=400, code="otp_expired")
    if otp.attempts >= otp.max_attempts:
        raise AppError(
            "Too many attempts. Request a new code.",
            status_code=429,
            code="otp_attempts_exceeded",
        )

    if not verify_otp_hash(purpose, phone, code, otp.code_hash):
        otp.attempts += 1
        await db.commit()
        raise AppError("Invalid code", status_code=400, code="otp_invalid")

    otp.consumed_at = now
    return otp


async def issue_session(
    db: AsyncSession,
    *,
    actor_type: str,
    expires_at: datetime,
    patient_id: uuid.UUID | None = None,
    staff_id: uuid.UUID | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> tuple[str, Session]:
    token = generate_session_token()
    session_row = Session(
        token_hash=hash_session_token(token),
        actor_type=actor_type,
        patient_id=patient_id,
        staff_id=staff_id,
        expires_at=expires_at,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.add(session_row)
    return token, session_row


async def verify_otp(
    db: AsyncSession,
    *,
    phone: str,
    purpose: str,
    code: str,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> AuthResult:
    if purpose not in ("patient_login", "staff_login"):
        raise AppError("Invalid OTP purpose", status_code=422, code="invalid_purpose")

    phone = normalize_phone(phone)
    now = _now()
    await consume_otp(db, phone=phone, purpose=purpose, code=code)

    patient: Patient | None = None
    staff: Staff | None = None
    organization: Organization | None = None

    if purpose == "patient_login":
        patient = await db.scalar(select(Patient).where(Patient.phone == phone))
        if patient is None:
            patient = Patient(phone=phone, phone_verified_at=now)
            db.add(patient)
            await db.flush()
        elif not patient.is_active:
            raise AppError("Account is inactive", status_code=403, code="account_inactive")
        if patient.phone_verified_at is None:
            patient.phone_verified_at = now

        expires_at = now + timedelta(days=settings.patient_session_days)
    else:
        staff = await db.scalar(select(Staff).where(Staff.phone == phone))
        if staff is None or not staff.is_active:
            raise AppError(
                "No active staff account for this phone",
                status_code=403,
                code="staff_not_found",
            )
        staff.last_login_at = now
        organization = await db.get(Organization, staff.organization_id)

        expires_at = now + timedelta(hours=settings.staff_session_hours)

    token, session_row = await issue_session(
        db,
        actor_type="patient" if patient is not None else "staff",
        patient_id=patient.id if patient is not None else None,
        staff_id=staff.id if staff is not None else None,
        expires_at=expires_at,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    await db.commit()

    return AuthResult(
        context=ActorContext(
            session=session_row,
            actor_type=session_row.actor_type,
            patient=patient,
            staff=staff,
            organization=organization,
        ),
        token=token,
    )


async def resolve_session(db: AsyncSession, token: str | None) -> ActorContext | None:
    if not token:
        return None

    now = _now()
    session_row = await db.scalar(
        select(Session).where(
            Session.token_hash == hash_session_token(token),
            Session.revoked_at.is_(None),
            Session.expires_at > now,
        )
    )
    if session_row is None:
        return None

    if session_row.actor_type == "patient" and session_row.patient_id is not None:
        patient = await db.get(Patient, session_row.patient_id)
        if patient is None or not patient.is_active:
            return None
        return ActorContext(
            session=session_row,
            actor_type="patient",
            patient=patient,
        )

    if session_row.actor_type == "staff" and session_row.staff_id is not None:
        staff = await db.get(Staff, session_row.staff_id)
        if staff is None or not staff.is_active:
            return None
        organization = await db.get(Organization, staff.organization_id)
        return ActorContext(
            session=session_row,
            actor_type="staff",
            staff=staff,
            organization=organization,
        )

    return None


async def revoke_session(db: AsyncSession, token: str | None) -> None:
    if not token:
        return

    session_row = await db.scalar(
        select(Session).where(Session.token_hash == hash_session_token(token))
    )
    if session_row is not None and session_row.revoked_at is None:
        session_row.revoked_at = _now()
        await db.commit()
