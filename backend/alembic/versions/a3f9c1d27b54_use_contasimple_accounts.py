"""use contasimple accounts as gasto and income categories

Revision ID: a3f9c1d27b54
Revises: 1cf57bdd5c74
Create Date: 2026-11-14 16:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a3f9c1d27b54'
down_revision: Union[str, None] = '1cf57bdd5c74'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Written out here, not imported: a migration must keep meaning what it meant when it was written.
GASTO_ACCOUNTS = (
    '600', '602', '607',
    '621', '622', '623', '6231', '624', '625', '626', '627', '628', '629',
    '6291', '6292', '6293', '6294', '6295', '6297',
    '631',
    '640', '641', '642', '6421', '6422', '649',
    '660', '662', '663',
    '680', '681', '682',
)
INGRESO_ACCOUNTS = ('700', '705', '7098', '7099', '740', '746', '747', '752', '769')


def _stop_on_old_categories() -> None:
    """The 13 old category names are not converted (nothing was deployed with data): list what is there
    and change nothing, because such rows could not be loaded once the new list is in force."""
    bind = op.get_bind()
    problems = []
    for table, column in (('expenses', 'category'), ('contacts', 'default_category')):
        rows = bind.execute(
            sa.text(f"SELECT {column} AS value, count(*) AS n FROM {table} WHERE {column} IS NOT NULL GROUP BY {column}")
        ).all()
        problems += [f"  {table}.{column}: {row.value!r} in {row.n} row(s)" for row in rows if row.value not in GASTO_ACCOUNTS]
    if problems:
        listing = "\n".join(problems)
        raise RuntimeError(
            "Cannot switch to ContaSimple accounts: these rows still hold an old category name.\n"
            f"{listing}\n"
            "Nothing is converted. Recreate the database (it holds no deployed data) and run the migrations again."
        )


def upgrade() -> None:
    # Before any DDL, so a refusal leaves the schema as it was even where DDL is not transactional.
    _stop_on_old_categories()
    # The gasto and contact category columns are plain text with no CHECK constraint, so they keep their shape.
    op.add_column('incomes', sa.Column('category', sa.Enum(*INGRESO_ACCOUNTS, name='incomecategory', native_enum=False, length=4), server_default='705', nullable=False))
    op.add_column('contacts', sa.Column('default_income_category', sa.Enum(*INGRESO_ACCOUNTS, name='incomecategory', native_enum=False, length=4), nullable=True))


def downgrade() -> None:
    op.drop_column('contacts', 'default_income_category')
    op.drop_column('incomes', 'category')
