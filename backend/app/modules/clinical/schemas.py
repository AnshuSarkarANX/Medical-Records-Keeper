from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

ShortText = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=2000),
]


class VisitCreateIn(BaseModel):
    patient_id: UUID
    visited_at: datetime | None = None
    chief_complaint: ShortText | None = None
    vitals: dict[str, Any] | None = None
    diagnosis: ShortText | None = None
    notes: ShortText | None = None


class VisitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    patient_id: UUID
    organization_id: UUID
    doctor_staff_id: UUID | None
    visited_at: datetime
    chief_complaint: str | None
    vitals: dict[str, Any]
    diagnosis: str | None
    notes: str | None
    status: str
    created_at: datetime


class PrescriptionCreateIn(BaseModel):
    visit_id: UUID
    content: dict[str, Any] = Field(default_factory=dict)
    diagnosis: ShortText | None = None
    notes: ShortText | None = None


class PrescriberBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str | None
    role: str
    phone: str


class ClinicBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    type: str
    phone: str | None
    address: str | None
    license_number: str | None


class PrescriptionPatientBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str | None
    phone: str
    date_of_birth: date | None
    age: int | None
    sex: str | None
    blood_group: str | None


class PrescriptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    patient_id: UUID
    visit_id: UUID
    organization_id: UUID
    doctor_staff_id: UUID | None
    diagnosis: str | None
    content: dict[str, Any]
    notes: str | None
    status: str
    verification_code: str | None
    issued_at: datetime | None
    printed_at: datetime | None
    created_at: datetime
    doctor: PrescriberBrief | None = None
    clinic: ClinicBrief | None = None
    patient: PrescriptionPatientBrief | None = None
