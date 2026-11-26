from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.http import client_ip
from app.modules.auth import service
from app.modules.auth.cookies import (
    SESSION_COOKIE_NAME,
    clear_session_cookie,
    set_session_cookie,
)
from app.modules.auth.dependencies import get_actor_context
from app.modules.auth.schemas import (
    AuthOut,
    MessageOut,
    OtpRequestIn,
    OtpRequestOut,
    OtpVerifyIn,
    PatientSummary,
    StaffSummary,
)
from app.modules.auth.service import ActorContext

router = APIRouter(prefix="/auth", tags=["auth"])


def _auth_out(context: ActorContext) -> AuthOut:
    patient = None
    if context.patient is not None:
        patient = PatientSummary(
            id=context.patient.id,
            phone=context.patient.phone,
            email=context.patient.email,
            full_name=context.patient.full_name,
            date_of_birth=context.patient.date_of_birth,
            sex=context.patient.sex,
            blood_group=context.patient.blood_group,
            onboarding_required=context.patient.profile_completed_at is None,
        )

    staff = None
    if context.staff is not None:
        staff = StaffSummary(
            id=context.staff.id,
            full_name=context.staff.full_name,
            role=context.staff.role,
            organization=context.organization,
        )

    return AuthOut(
        actor_type=context.actor_type,
        patient=patient,
        staff=staff,
        session_expires_at=context.session.expires_at,
    )


@router.post("/otp/request", response_model=OtpRequestOut)
async def request_otp(
    payload: OtpRequestIn,
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> OtpRequestOut:
    result = await service.request_otp(
        db,
        phone=payload.phone,
        purpose=payload.purpose,
        ip_address=client_ip(request),
    )
    return OtpRequestOut(
        message="Verification code sent",
        expires_in=result.expires_in,
        demo_code=result.code,
    )


@router.post("/otp/verify", response_model=AuthOut)
async def verify_otp(
    payload: OtpVerifyIn,
    request: Request,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AuthOut:
    result = await service.verify_otp(
        db,
        phone=payload.phone,
        purpose=payload.purpose,
        code=payload.code,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    set_session_cookie(response, result.token, result.context.session.expires_at)
    return _auth_out(result.context)


@router.get("/me", response_model=AuthOut)
async def me(
    context: Annotated[ActorContext, Depends(get_actor_context)],
) -> AuthOut:
    return _auth_out(context)


@router.post("/logout", response_model=MessageOut)
async def logout(
    request: Request,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> MessageOut:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    await service.revoke_session(db, token)
    clear_session_cookie(response)
    return MessageOut(message="Logged out")
