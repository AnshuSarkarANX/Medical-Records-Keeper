from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, Uuid, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.models.base import CreatedAtMixin, UUIDPrimaryKeyMixin


class Notification(UUIDPrimaryKeyMixin, CreatedAtMixin, Base):
    __tablename__ = "notifications"

    recipient_type: Mapped[str] = mapped_column(String(10), nullable=False)
    patient_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("patients.id", ondelete="CASCADE"), index=True
    )
    staff_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("staff.id", ondelete="CASCADE"), index=True
    )

    type: Mapped[str] = mapped_column(String(50), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str | None] = mapped_column(Text)
    payload: Mapped[dict[str, object]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb")
    )
    channel: Mapped[str] = mapped_column(
        String(10), nullable=False, default="in_app", server_default=text("'in_app'")
    )
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        CheckConstraint(
            "recipient_type IN ('patient','staff')",
            name="recipient_type_valid",
        ),
        CheckConstraint(
            "(recipient_type = 'patient' AND patient_id IS NOT NULL AND staff_id IS NULL) OR "
            "(recipient_type = 'staff' AND staff_id IS NOT NULL AND patient_id IS NULL)",
            name="recipient_reference_valid",
        ),
        Index("ix_notifications_patient_read", "patient_id", "read_at"),
        Index("ix_notifications_staff_read", "staff_id", "read_at"),
    )
