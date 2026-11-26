from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.http import client_ip
from app.modules.auth.cookies import set_session_cookie
from app.modules.auth.dependencies import get_staff_context, require_roles
from app.modules.auth.service import ActorContext
from app.modules.organizations import service
from app.modules.organizations.schemas import (
    OrganizationOut,
    OrganizationSignupIn,
    ProviderSignupOut,
    StaffCreateIn,
    StaffOut,
)

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.post("/signup", response_model=ProviderSignupOut)
async def signup(
    payload: OrganizationSignupIn,
    request: Request,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ProviderSignupOut:
    result = await service.signup(
        db,
        payload,
        ip_address=client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )
    set_session_cookie(response, result.token, result.session_expires_at)
    return ProviderSignupOut(
        organization=OrganizationOut.model_validate(result.organization),
        staff=StaffOut.model_validate(result.staff),
        session_expires_at=result.session_expires_at,
    )


@router.get("/me", response_model=OrganizationOut)
async def get_my_organization(
    context: Annotated[ActorContext, Depends(get_staff_context)],
) -> OrganizationOut:
    assert context.organization is not None
    return OrganizationOut.model_validate(context.organization)


@router.get("/me/staff", response_model=list[StaffOut])
async def list_my_staff(
    context: Annotated[ActorContext, Depends(get_staff_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[StaffOut]:
    assert context.organization is not None
    staff = await service.list_staff(db, context.organization.id)
    return [StaffOut.model_validate(member) for member in staff]


@router.post("/me/staff", response_model=StaffOut, status_code=201)
async def add_staff(
    payload: StaffCreateIn,
    context: Annotated[ActorContext, Depends(require_roles("org_admin"))],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> StaffOut:
    assert context.organization is not None
    staff = await service.create_staff(
        db,
        organization_id=context.organization.id,
        payload=payload,
    )
    return StaffOut.model_validate(staff)
