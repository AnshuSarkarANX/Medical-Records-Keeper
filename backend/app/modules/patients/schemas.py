from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, StringConstraints, field_validator

Sex = Literal["male", "female", "other", "prefer_not_to_say"]
BloodGroup = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "unknown"]

ShortText = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
]


class MedicalHistoryIn(BaseModel):
    allergies: list[ShortText] = Field(default_factory=list, max_length=50)
    conditions: list[ShortText] = Field(default_factory=list, max_length=50)
    lifelong_diseases: list[ShortText] = Field(default_factory=list, max_length=50)
    past_records: str | None = Field(default=None, max_length=5000)


class ProfileUpdateIn(BaseModel):
    full_name: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=2, max_length=200),
    ]
    date_of_birth: date
    sex: Sex
    blood_group: BloodGroup
    email: EmailStr | None = None
    medical_history: MedicalHistoryIn = Field(default_factory=MedicalHistoryIn)

    @field_validator("date_of_birth")
    @classmethod
    def validate_date_of_birth(cls, value: date) -> date:
        today = date.today()
        if value > today:
            raise ValueError("Date of birth cannot be in the future")

        age = today.year - value.year - ((today.month, today.day) < (value.month, value.day))
        if age > 120:
            raise ValueError("Date of birth is too far in the past")
        return value


class ProfileOut(BaseModel):
    id: UUID
    phone: str
    email: str | None
    full_name: str | None
    date_of_birth: date | None
    sex: str | None
    blood_group: str | None
    medical_history: MedicalHistoryIn
    phone_verified_at: datetime | None
    profile_completed_at: datetime | None
    onboarding_required: bool
