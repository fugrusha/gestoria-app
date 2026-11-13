"""add income client address, notes, issued_at, contact address and unique invoice number

Revision ID: e41a7b9d2c06
Revises: db580c038dc9
Create Date: 2026-11-13 09:30:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e41a7b9d2c06'
down_revision: Union[str, None] = 'db580c038dc9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

CONSTRAINT = 'uq_incomes_entity_id_invoice_number'


def _stop_on_duplicate_numbers() -> None:
    """Renumbering a filed invoice is never automatic: list the clashes and change nothing."""
    duplicates = op.get_bind().execute(
        sa.text(
            "SELECT entity_id, invoice_number, count(*) AS n FROM incomes "
            "GROUP BY entity_id, invoice_number HAVING count(*) > 1 "
            "ORDER BY entity_id, invoice_number"
        )
    ).all()
    if duplicates:
        listing = "\n".join(f"  entity {d.entity_id}: number {d.invoice_number!r} used by {d.n} incomes" for d in duplicates)
        raise RuntimeError(
            "Cannot make invoice numbers unique per entity: these numbers are used more than once.\n"
            f"{listing}\n"
            "Give each income its own number by hand, then run the migration again. Nothing was changed."
        )


def upgrade() -> None:
    # Before any DDL, so a refusal leaves the schema as it was even where DDL is not transactional.
    _stop_on_duplicate_numbers()
    op.add_column('incomes', sa.Column('client_address', sa.Text(), nullable=True))
    op.add_column('incomes', sa.Column('notes', sa.Text(), nullable=True))
    op.add_column('incomes', sa.Column('issued_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('contacts', sa.Column('address', sa.Text(), nullable=True))
    op.create_unique_constraint(CONSTRAINT, 'incomes', ['entity_id', 'invoice_number'])


def downgrade() -> None:
    op.drop_constraint(CONSTRAINT, 'incomes', type_='unique')
    op.drop_column('contacts', 'address')
    op.drop_column('incomes', 'issued_at')
    op.drop_column('incomes', 'notes')
    op.drop_column('incomes', 'client_address')
