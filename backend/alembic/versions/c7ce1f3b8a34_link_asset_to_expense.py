"""link asset to expense

Revision ID: c7ce1f3b8a34
Revises: 678086ec06c2
Create Date: 2026-11-01 21:27:35.409616

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c7ce1f3b8a34'
down_revision: Union[str, None] = '678086ec06c2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('assets', sa.Column('expense_id', sa.Uuid(), nullable=True))
    op.create_index(op.f('ix_assets_expense_id'), 'assets', ['expense_id'], unique=True)
    # Named explicitly (Postgres's own default) so the downgrade can drop it.
    op.create_foreign_key('assets_expense_id_fkey', 'assets', 'expenses', ['expense_id'], ['id'], ondelete='RESTRICT')


def downgrade() -> None:
    op.drop_constraint('assets_expense_id_fkey', 'assets', type_='foreignkey')
    op.drop_index(op.f('ix_assets_expense_id'), table_name='assets')
    op.drop_column('assets', 'expense_id')
