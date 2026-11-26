"""consent code attempts

Revision ID: 837dd6c05de2
Revises: 5251692ff987
Create Date: 2026-11-23 21:48:35.418667

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "837dd6c05de2"
down_revision: str | None = "5251692ff987"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "consent_requests",
        sa.Column("attempts", sa.Integer(), nullable=False, server_default=sa.text("0")),
    )
    op.add_column(
        "consent_requests",
        sa.Column("max_attempts", sa.Integer(), nullable=False, server_default=sa.text("5")),
    )


def downgrade() -> None:
    op.drop_column("consent_requests", "max_attempts")
    op.drop_column("consent_requests", "attempts")
