from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.modules.patients.schemas import ProfileOut

Channel = Literal["sms", "email"]
ConsentStatus = Literal["pending", "approved", "denied", "expired", "cancelled"]

PhoneNumber = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=7, max_length=32),
]


class ConsentRequestCreateIn(BaseModel):
    patient_phone: PhoneNumber
    channels: list[Channel] = Field(min_length=1, max_length=2)
    duration_minutes: int = Field(gt=0, le=525600)


class ApproveConsentIn(BaseModel):
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class PatientBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    phone: str
    full_name: str | None


class OrganizationBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    type: str


class ConsentRequestProviderOut(BaseModel):
    id: UUID
    patient: PatientBrief
    channels: list[str]
    duration_minutes: int
    status: ConsentStatus
    created_at: datetime
    code_sent_at: datetime | None
    code_expires_at: datetime
    approved_at: datetime | None


class ConsentRequestCreateOut(ConsentRequestProviderOut):
    demo_code: str | None = None


class ConsentRequestPatientOut(BaseModel):
    id: UUID
    organization: OrganizationBrief
    channels: list[str]
    duration_minutes: int
    status: ConsentStatus
    created_at: datetime
    code_sent_at: datetime | None
    code_expires_at: datetime
    approved_at: datetime | None


class AccessGrantProviderOut(BaseModel):
    id: UUID
    patient: PatientBrief
    scopes: list[str]
    starts_at: datetime
    expires_at: datetime
    revoked_at: datetime | None
    is_active: bool
    created_at: datetime


class AccessGrantPatientOut(BaseModel):
    id: UUID
    organization: OrganizationBrief
    scopes: list[str]
    starts_at: datetime
    expires_at: datetime
    revoked_at: datetime | None
    is_active: bool
    created_at: datetime


class ConsentDurationOption(BaseModel):
    minutes: int
    label: str


class ConsentOptionsOut(BaseModel):
    organization_type: str
    durations: list[ConsentDurationOption]


class AccessGrantSummary(BaseModel):
    id: UUID
    scopes: list[str]
    starts_at: datetime
    expires_at: datetime


class ProviderPatientOut(BaseModel):
    patient: ProfileOut
    grant: AccessGrantSummary
