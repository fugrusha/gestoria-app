"""add foreign currency to incomes and the exchange rate cache

Revision ID: f7a3c5e19b28
Revises: d5b2e8a41c93
Create Date: 2026-11-18 18:45:02.547499

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f7a3c5e19b28'
down_revision: Union[str, None] = 'd5b2e8a41c93'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('exchange_rates',
    sa.Column('currency', sa.String(length=3), nullable=False),
    sa.Column('rate_date', sa.Date(), nullable=False),
    sa.Column('rate', sa.Numeric(precision=18, scale=8), nullable=False),
    sa.Column('source', sa.Enum('ecb', 'manual', name='exchangeratesource', native_enum=False, length=10), nullable=False),
    sa.PrimaryKeyConstraint('currency', 'rate_date')
    )
    op.add_column('incomes', sa.Column('currency', sa.String(length=3), server_default='EUR', nullable=False))
    op.add_column('incomes', sa.Column('original_amount', sa.Numeric(precision=12, scale=2), nullable=True))
    op.add_column('incomes', sa.Column('exchange_rate', sa.Numeric(precision=18, scale=8), nullable=True))
    op.add_column('incomes', sa.Column('exchange_rate_date', sa.Date(), nullable=True))
    op.add_column('incomes', sa.Column('exchange_rate_source', sa.Enum('ecb', 'manual', name='exchangeratesource', native_enum=False, length=10), nullable=True))


def downgrade() -> None:
    op.drop_column('incomes', 'exchange_rate_source')
    op.drop_column('incomes', 'exchange_rate_date')
    op.drop_column('incomes', 'exchange_rate')
    op.drop_column('incomes', 'original_amount')
    op.drop_column('incomes', 'currency')
    op.drop_table('exchange_rates')
