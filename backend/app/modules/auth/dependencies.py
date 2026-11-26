from __future__ import annotations

from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.errors import AppError
from app.modules.auth.cookies import SESSION_COOKIE_NAME
from app.modules.auth.service import ActorContext, resolve_session


async def get_actor_context(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ActorContext:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    context = await resolve_session(db, token)
    if context is None:
        raise AppError("Not authenticated", status_code=401, code="not_authenticated")
    return context


async def get_patient_context(
    context: Annotated[ActorContext, Depends(get_actor_context)],
) -> ActorContext:
    if context.patient is None:
        raise AppError("Patient access required", status_code=403, code="patient_required")
    return context


async def get_staff_context(
    context: Annotated[ActorContext, Depends(get_actor_context)],
) -> ActorContext:
    if context.staff is None:
        raise AppError("Staff access required", status_code=403, code="staff_required")
    return context


def require_roles(*roles: str):
    async def guard(
        context: Annotated[ActorContext, Depends(get_staff_context)],
    ) -> ActorContext:
        if context.staff is None or context.staff.role not in roles:
            raise AppError(
                "Insufficient permissions",
                status_code=403,
                code="role_required",
            )
        return context

    return guard
