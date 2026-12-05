"""add foreign currency snapshots to expenses

Revision ID: 390acb047696
Revises: f7a3c5e19b28
Create Date: 2026-12-04 16:15:08.653911

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '390acb047696'
down_revision: Union[str, None] = 'f7a3c5e19b28'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('expenses', sa.Column('currency', sa.String(length=3), server_default='EUR', nullable=False))
    op.add_column('expenses', sa.Column('original_amount', sa.Numeric(precision=12, scale=2), nullable=True))
    op.add_column('expenses', sa.Column('exchange_rate', sa.Numeric(precision=18, scale=8), nullable=True))
    op.add_column('expenses', sa.Column('exchange_rate_date', sa.Date(), nullable=True))
    op.add_column('expenses', sa.Column('exchange_rate_source', sa.Enum('ecb', 'manual', name='exchangeratesource', native_enum=False, length=10), nullable=True))


def downgrade() -> None:
    # Take the lock before checking: no concurrent save may insert a snapshot after the guard.
    op.execute("LOCK TABLE expenses IN ACCESS EXCLUSIVE MODE")
    if op.get_bind().scalar(sa.text("SELECT EXISTS (SELECT 1 FROM expenses WHERE currency <> 'EUR')")):
        raise RuntimeError(
            "Cannot drop expense currency snapshots while non-EUR expenses exist. "
            "Keep the additive columns and currency-aware backend; back up and plan data preservation before downgrade."
        )
    op.drop_column('expenses', 'exchange_rate_source')
    op.drop_column('expenses', 'exchange_rate_date')
    op.drop_column('expenses', 'exchange_rate')
    op.drop_column('expenses', 'original_amount')
    op.drop_column('expenses', 'currency')
