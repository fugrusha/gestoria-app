"""replace password credentials with Google subject binding

Revision ID: ba91e42d7c10
Revises: 390acb047696
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "ba91e42d7c10"
down_revision: Union[str, None] = "390acb047696"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    existing = bind.execute(sa.text("SELECT count(*) FROM users")).scalar_one()
    if existing:
        raise RuntimeError(
            f"Cannot replace password authentication: users contains {existing} row(s). "
            "Back up and deliberately migrate/remove legacy accounts before retrying."
        )
    op.add_column("users", sa.Column("google_sub", sa.String(length=255), nullable=False))
    op.create_index("ix_users_google_sub", "users", ["google_sub"], unique=True)
    op.drop_column("users", "hashed_password")


def downgrade() -> None:
    count = op.get_bind().execute(sa.text("SELECT count(*) FROM users")).scalar_one()
    if count:
        raise RuntimeError(
            "Cannot downgrade Google identity authentication while users exist; "
            "handle accounts explicitly before restoring the password schema."
        )
    op.add_column("users", sa.Column("hashed_password", sa.String(length=255), nullable=True))
    op.drop_index("ix_users_google_sub", table_name="users")
    op.drop_column("users", "google_sub")
    op.alter_column("users", "hashed_password", nullable=False)
