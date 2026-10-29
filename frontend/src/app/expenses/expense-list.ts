import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Sort } from '@angular/material/sort';
import { EntityContext } from '../core/entity-context';
import { humanize } from '../core/labels';
import { LedgerColumn, LedgerTable } from '../core/ledger-table';
import { ExpenseDialog } from './expense-dialog';
import { Expense, ExpensesData } from './expenses-data';

@Component({
  selector: 'app-expense-list',
  imports: [LedgerTable],
  templateUrl: './expense-list.html',
})
export class ExpenseList {
  private readonly entities = inject(EntityContext);
  private readonly data = inject(ExpensesData);
  private readonly dialog = inject(MatDialog);

  /** Reloads when the selected entity changes; a response for a previous entity is discarded. */
  protected readonly list = this.data.list(() => this.entities.selected()?.id);

  protected readonly columns: LedgerColumn<Expense>[] = [
    { key: 'expense_date', header: 'Date', value: (expense) => expense.expense_date },
    { key: 'provider_name', header: 'Provider', value: (expense) => expense.provider_name },
    { key: 'category', header: 'Category', value: (expense) => humanize(expense.category) },
    { key: 'base_amount', header: 'Base', value: (expense) => expense.base_amount, kind: 'money' },
    { key: 'iva_amount', header: 'IVA', value: (expense) => expense.iva_amount, kind: 'money' },
    { key: 'total_amount', header: 'Total', value: (expense) => expense.total_amount, kind: 'money' },
  ];
  protected readonly defaultSort: Sort = { active: 'expense_date', direction: 'desc' };
  protected readonly searchText = (expense: Expense) => [
    expense.provider_name,
    expense.description ?? '',
    expense.provider_tax_id ?? '',
    humanize(expense.category),
  ];
  protected readonly rowLabel = (expense: Expense) => `gasto from ${expense.provider_name}`;
  protected readonly deleteMessage = (expense: Expense) =>
    `Delete the ${expense.expense_date} gasto from ${expense.provider_name}? This cannot be undone.`;

  protected readonly remove = (expense: Expense): Promise<void> => {
    const entityId = this.entities.selected()?.id;
    return entityId === undefined ? Promise.resolve() : this.data.remove(entityId, expense.id);
  };

  /** Opens the dialog to create a gasto, or to edit `expense`; the list reloads if it was saved. */
  protected edit(expense?: Expense): void {
    const entityId = this.entities.selected()?.id;
    if (entityId === undefined) {
      return;
    }
    this.dialog
      .open<ExpenseDialog, unknown, Expense>(ExpenseDialog, { data: { entityId, expense }, width: '640px', maxWidth: '95vw' })
      .afterClosed()
      .subscribe((saved) => saved && this.list.reload());
  }
}
