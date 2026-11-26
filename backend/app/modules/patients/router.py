from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.modules.auth.dependencies import get_patient_context
from app.modules.auth.service import ActorContext
from app.modules.patients import service
from app.modules.patients.schemas import ProfileOut, ProfileUpdateIn

router = APIRouter(prefix="/patients", tags=["patients"])


@router.get("/me", response_model=ProfileOut)
async def get_my_profile(
    context: Annotated[ActorContext, Depends(get_patient_context)],
) -> ProfileOut:
    assert context.patient is not None
    return service.to_profile_out(context.patient)


@router.put("/me", response_model=ProfileOut)
async def update_my_profile(
    payload: ProfileUpdateIn,
    context: Annotated[ActorContext, Depends(get_patient_context)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ProfileOut:
    assert context.patient is not None
    patient = await service.update_profile(db, context.patient, payload)
    return service.to_profile_out(patient)
