"""allow org signup otp purpose

Revision ID: 5251692ff987
Revises: 573564fdb20e
Create Date: 2026-11-23 21:40:42.499708

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "5251692ff987"
down_revision: str | None = "573564fdb20e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint(
        op.f("ck_otp_codes_purpose_valid"),
        "otp_codes",
        type_="check",
    )
    op.create_check_constraint(
        op.f("ck_otp_codes_purpose_valid"),
        "otp_codes",
        "purpose IN ('patient_login','staff_login','org_signup')",
    )


def downgrade() -> None:
    # Signup codes are short-lived; remove them so the narrower constraint holds.
    op.execute("DELETE FROM otp_codes WHERE purpose = 'org_signup'")
    op.drop_constraint(
        op.f("ck_otp_codes_purpose_valid"),
        "otp_codes",
        type_="check",
    )
    op.create_check_constraint(
        op.f("ck_otp_codes_purpose_valid"),
        "otp_codes",
        "purpose IN ('patient_login','staff_login')",
    )
