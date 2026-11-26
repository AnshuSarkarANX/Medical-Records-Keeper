from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.errors import AppError
from app.models import Organization, Staff
from app.modules.auth import service as auth_service
from app.modules.organizations.schemas import OrganizationSignupIn, StaffCreateIn


@dataclass
class SignupResult:
    organization: Organization
    staff: Staff
    token: str
    session_expires_at: datetime


async def _ensure_phone_available(db: AsyncSession, phone: str) -> None:
    existing = await db.scalar(select(Staff.id).where(Staff.phone == phone))
    if existing is not None:
        raise AppError(
            "Phone already belongs to a staff account",
            status_code=409,
            code="phone_in_use",
        )


async def signup(
    db: AsyncSession,
    payload: OrganizationSignupIn,
    *,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> SignupResult:
    phone = auth_service.normalize_phone(payload.owner_phone)
    await _ensure_phone_available(db, phone)

    await auth_service.consume_otp(
        db,
        phone=phone,
        purpose="org_signup",
        code=payload.code,
    )

    now = datetime.now(UTC)
    organization = Organization(
        name=payload.name,
        type=payload.type,
        owner_phone=phone,
    )
    db.add(organization)
    await db.flush()

    staff = Staff(
        organization_id=organization.id,
        phone=phone,
        full_name=payload.owner_full_name,
        role="org_admin",
        is_active=True,
        last_login_at=now,
    )
    db.add(staff)
    await db.flush()

    expires_at = now + timedelta(hours=settings.staff_session_hours)
    token, _ = await auth_service.issue_session(
        db,
        actor_type="staff",
        staff_id=staff.id,
        expires_at=expires_at,
        ip_address=ip_address,
        user_agent=user_agent,
    )

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError(
            "Phone already belongs to a staff account",
            status_code=409,
            code="phone_in_use",
        ) from None

    await db.refresh(organization)
    await db.refresh(staff)

    return SignupResult(
        organization=organization,
        staff=staff,
        token=token,
        session_expires_at=expires_at,
    )


async def list_staff(db: AsyncSession, organization_id: uuid.UUID) -> list[Staff]:
    result = await db.scalars(
        select(Staff)
        .where(Staff.organization_id == organization_id)
        .order_by(Staff.created_at.asc())
    )
    return list(result)


async def create_staff(
    db: AsyncSession,
    *,
    organization_id: uuid.UUID,
    payload: StaffCreateIn,
) -> Staff:
    phone = auth_service.normalize_phone(payload.phone)
    await _ensure_phone_available(db, phone)

    staff = Staff(
        organization_id=organization_id,
        phone=phone,
        full_name=payload.full_name,
        role=payload.role,
        is_active=True,
    )
    db.add(staff)

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError(
            "Phone already belongs to a staff account",
            status_code=409,
            code="phone_in_use",
        ) from None

    await db.refresh(staff)
    return staff
