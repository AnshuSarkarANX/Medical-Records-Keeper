from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog


async def record_audit(
    db: AsyncSession,
    *,
    actor_type: str,
    action: str,
    entity_type: str,
    actor_id: uuid.UUID | None = None,
    organization_id: uuid.UUID | None = None,
    patient_id: uuid.UUID | None = None,
    entity_id: uuid.UUID | None = None,
    metadata: dict[str, object] | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> AuditLog:
    """Add an append-only audit row to the caller's transaction."""
    log = AuditLog(
        actor_type=actor_type,
        actor_id=actor_id,
        organization_id=organization_id,
        patient_id=patient_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        metadata_json=metadata or {},
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.add(log)
    return log
