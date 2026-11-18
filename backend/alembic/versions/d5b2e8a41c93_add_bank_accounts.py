"""add bank accounts and the income payment iban, drop the entity iban

Revision ID: d5b2e8a41c93
Revises: a3f9c1d27b54
Create Date: 2026-11-18 14:00:00.000000

"""

import uuid
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd5b2e8a41c93'
down_revision: Union[str, None] = 'a3f9c1d27b54'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _normalise(value: str) -> str:
    """Written out here, not imported from app: a migration must keep meaning what it meant when it was written.
    Whitespace removed and upper case, nothing else; a failing checksum is kept, not corrected."""
    return ''.join(value.split()).upper()


def upgrade() -> None:
    op.create_table('bank_accounts',
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('entity_id', sa.Uuid(), nullable=False),
    sa.Column('iban', sa.String(length=34), nullable=False),
    sa.Column('label', sa.String(length=100), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['entity_id'], ['legal_entities.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('entity_id', 'iban', name='uq_bank_accounts_entity_id_iban')
    )
    op.create_index(op.f('ix_bank_accounts_entity_id'), 'bank_accounts', ['entity_id'], unique=False)
    op.add_column('incomes', sa.Column('payment_iban', sa.String(length=34), nullable=True))

    # An entity with an IBAN gets one unlabelled account, and every one of its incomes (issued or not) keeps
    # printing that IBAN: the invoice used to read the entity's, and now reads its own copy.
    bind = op.get_bind()
    entities = sa.table('legal_entities', sa.column('id', sa.Uuid()), sa.column('iban', sa.String()))
    accounts = sa.table(
        'bank_accounts', sa.column('id', sa.Uuid()), sa.column('entity_id', sa.Uuid()), sa.column('iban', sa.String())
    )
    incomes = sa.table('incomes', sa.column('entity_id', sa.Uuid()), sa.column('payment_iban', sa.String()))
    for entity_id, iban in bind.execute(sa.select(entities.c.id, entities.c.iban).where(entities.c.iban.is_not(None))):
        iban = _normalise(iban)
        if not iban:
            continue
        bind.execute(sa.insert(accounts).values(id=uuid.uuid4(), entity_id=entity_id, iban=iban))
        bind.execute(sa.update(incomes).where(incomes.c.entity_id == entity_id).values(payment_iban=iban))

    op.drop_column('legal_entities', 'iban')


def downgrade() -> None:
    op.add_column('legal_entities', sa.Column('iban', sa.String(length=34), nullable=True))

    # The earliest account of each entity goes back. Further accounts and each invoice's own choice are lost.
    bind = op.get_bind()
    entities = sa.table('legal_entities', sa.column('id', sa.Uuid()), sa.column('iban', sa.String()))
    accounts = sa.table(
        'bank_accounts',
        sa.column('entity_id', sa.Uuid()),
        sa.column('iban', sa.String()),
        sa.column('created_at', sa.DateTime(timezone=True)),
    )
    first_of_entity: dict[uuid.UUID, str] = {}
    for entity_id, iban in bind.execute(
        sa.select(accounts.c.entity_id, accounts.c.iban).order_by(accounts.c.created_at, accounts.c.iban)
    ):
        first_of_entity.setdefault(entity_id, iban)
    for entity_id, iban in first_of_entity.items():
        bind.execute(sa.update(entities).where(entities.c.id == entity_id).values(iban=iban))

    op.drop_column('incomes', 'payment_iban')
    op.drop_index(op.f('ix_bank_accounts_entity_id'), table_name='bank_accounts')
    op.drop_table('bank_accounts')
