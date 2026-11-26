from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Notification


async def notify_patient(
    db: AsyncSession,
    *,
    patient_id: uuid.UUID,
    type: str,
    title: str,
    body: str | None = None,
    payload: dict[str, object] | None = None,
) -> Notification:
    notification = Notification(
        recipient_type="patient",
        patient_id=patient_id,
        type=type,
        title=title,
        body=body,
        payload=payload or {},
    )
    db.add(notification)
    return notification


async def notify_staff(
    db: AsyncSession,
    *,
    staff_id: uuid.UUID,
    type: str,
    title: str,
    body: str | None = None,
    payload: dict[str, object] | None = None,
) -> Notification:
    notification = Notification(
        recipient_type="staff",
        staff_id=staff_id,
        type=type,
        title=title,
        body=body,
        payload=payload or {},
    )
    db.add(notification)
    return notification
