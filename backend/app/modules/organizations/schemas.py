from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

OrganizationType = Literal["clinic", "hospital", "diagnostic_center"]
StaffRole = Literal["org_admin", "doctor", "reception", "lab_tech"]

OrganizationName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=2, max_length=200),
]
PersonName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=2, max_length=200),
]
PhoneNumber = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=7, max_length=32),
]


class OrganizationSignupIn(BaseModel):
    name: OrganizationName
    type: OrganizationType
    owner_phone: PhoneNumber
    owner_full_name: PersonName | None = None
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class OrganizationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    type: str
    owner_phone: str
    is_verified: bool
    created_at: datetime


class StaffCreateIn(BaseModel):
    phone: PhoneNumber
    full_name: PersonName
    role: StaffRole


class StaffOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str | None
    phone: str
    role: str
    is_active: bool
    last_login_at: datetime | None
    created_at: datetime


class ProviderSignupOut(BaseModel):
    organization: OrganizationOut
    staff: StaffOut
    session_expires_at: datetime
