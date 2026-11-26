from __future__ import annotations

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

OtpRequestPurpose = Literal["patient_login", "staff_login", "org_signup"]
OtpVerifyPurpose = Literal["patient_login", "staff_login"]


class OtpRequestIn(BaseModel):
    phone: str = Field(min_length=7, max_length=32)
    purpose: OtpRequestPurpose


class OtpVerifyIn(BaseModel):
    phone: str = Field(min_length=7, max_length=32)
    purpose: OtpVerifyPurpose
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class OtpRequestOut(BaseModel):
    message: str
    expires_in: int
    demo_code: str | None = None


class OrganizationSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    type: str


class PatientSummary(BaseModel):
    id: UUID
    phone: str
    email: str | None = None
    full_name: str | None = None
    date_of_birth: date | None = None
    sex: str | None = None
    blood_group: str | None = None
    onboarding_required: bool


class StaffSummary(BaseModel):
    id: UUID
    full_name: str | None = None
    role: str
    organization: OrganizationSummary | None = None


class AuthOut(BaseModel):
    actor_type: Literal["patient", "staff"]
    patient: PatientSummary | None = None
    staff: StaffSummary | None = None
    session_expires_at: datetime


class MessageOut(BaseModel):
    message: str
