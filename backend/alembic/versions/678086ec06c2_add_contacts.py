"""add contacts

Revision ID: 678086ec06c2
Revises: 0c4027b765ce
Create Date: 2026-11-01 12:37:30.755750

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '678086ec06c2'
down_revision: Union[str, None] = '0c4027b765ce'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('contacts',
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('entity_id', sa.Uuid(), nullable=False),
    sa.Column('name', sa.String(length=255), nullable=False),
    sa.Column('tax_id', sa.String(length=32), nullable=True),
    sa.Column('country', sa.String(length=2), nullable=True),
    sa.Column('default_iva_rate', sa.Numeric(precision=5, scale=2), nullable=True),
    sa.Column('default_operation_type', sa.Enum('TAXABLE', 'EXEMPT', 'NON_SUBJECT', 'REVERSE_CHARGE', name='operationtype', native_enum=False, length=20), nullable=True),
    sa.Column('default_irpf_rate', sa.Numeric(precision=5, scale=2), nullable=True),
    sa.Column('default_description', sa.String(length=500), nullable=True),
    sa.Column('default_category', sa.Enum('ALQUILER', 'SUMINISTROS', 'MATERIAL_OFICINA', 'CUOTA_AUTONOMOS', 'SERVICIOS_PROFESIONALES', 'DIETAS_Y_MANUTENCION', 'DESPLAZAMIENTOS', 'SEGUROS', 'PUBLICIDAD_Y_MARKETING', 'SOFTWARE_Y_SUSCRIPCIONES', 'FORMACION', 'AMORTIZACIONES', 'OTROS_GASTOS', name='expensecategory', native_enum=False, length=50), nullable=True),
    sa.Column('default_deductible_percentage', sa.Numeric(precision=5, scale=2), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['entity_id'], ['legal_entities.id'], ),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_contacts_entity_id'), 'contacts', ['entity_id'], unique=False)
    op.add_column('expenses', sa.Column('contact_id', sa.Uuid(), nullable=True))
    op.create_index(op.f('ix_expenses_contact_id'), 'expenses', ['contact_id'], unique=False)
    op.create_foreign_key('fk_expenses_contact_id_contacts', 'expenses', 'contacts', ['contact_id'], ['id'], ondelete='SET NULL')
    op.add_column('incomes', sa.Column('contact_id', sa.Uuid(), nullable=True))
    op.create_index(op.f('ix_incomes_contact_id'), 'incomes', ['contact_id'], unique=False)
    op.create_foreign_key('fk_incomes_contact_id_contacts', 'incomes', 'contacts', ['contact_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    op.drop_constraint('fk_incomes_contact_id_contacts', 'incomes', type_='foreignkey')
    op.drop_index(op.f('ix_incomes_contact_id'), table_name='incomes')
    op.drop_column('incomes', 'contact_id')
    op.drop_constraint('fk_expenses_contact_id_contacts', 'expenses', type_='foreignkey')
    op.drop_index(op.f('ix_expenses_contact_id'), table_name='expenses')
    op.drop_column('expenses', 'contact_id')
    op.drop_index(op.f('ix_contacts_entity_id'), table_name='contacts')
    op.drop_table('contacts')
