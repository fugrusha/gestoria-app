"""add the rectifying invoice fields to incomes

Revision ID: e8a4c6d91b57
Revises: ba91e42d7c10
Create Date: 2026-12-23 12:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e8a4c6d91b57"
down_revision: Union[str, None] = "ba91e42d7c10"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("incomes", sa.Column("rectifies_id", sa.Uuid(), nullable=True))
    op.add_column("incomes", sa.Column("rectification_code", sa.String(length=2), nullable=True))
    op.add_column("incomes", sa.Column("rectification_reason", sa.String(length=500), nullable=True))
    op.create_index(op.f("ix_incomes_rectifies_id"), "incomes", ["rectifies_id"])
    op.create_foreign_key(
        "fk_incomes_rectifies_id_incomes", "incomes", "incomes", ["rectifies_id"], ["id"], ondelete="SET NULL"
    )


def downgrade() -> None:
    # Dropping the columns would turn a rectificativa into an unexplained negative invoice.
    bind = op.get_bind()
    op.execute("LOCK TABLE incomes IN ACCESS EXCLUSIVE MODE")
    if not op.get_context().as_sql and bind.scalar(sa.text("SELECT 1 FROM incomes WHERE rectifies_id IS NOT NULL LIMIT 1")):
        raise RuntimeError("Cannot downgrade: rectifying invoices exist")
    op.drop_constraint("fk_incomes_rectifies_id_incomes", "incomes", type_="foreignkey")
    op.drop_index(op.f("ix_incomes_rectifies_id"), table_name="incomes")
    op.drop_column("incomes", "rectification_reason")
    op.drop_column("incomes", "rectification_code")
    op.drop_column("incomes", "rectifies_id")
