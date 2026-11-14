import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Sort } from '@angular/material/sort';
import { accountLabel } from '../core/accounts';
import { formatDate } from '../core/dates';
import { EntityContext } from '../core/entity-context';
import { I18n } from '../core/i18n';
import { LedgerColumn, LedgerTable } from '../core/ledger-table';
import { TranslatePipe } from '../core/translate.pipe';
import { ExpenseDialog } from './expense-dialog';
import { Expense, ExpensesData } from './expenses-data';

@Component({
  selector: 'app-expense-list',
  imports: [LedgerTable, TranslatePipe],
  templateUrl: './expense-list.html',
})
export class ExpenseList {
  private readonly entities = inject(EntityContext);
  private readonly i18n = inject(I18n);
  private readonly data = inject(ExpensesData);
  private readonly dialog = inject(MatDialog);

  /** Reloads when the selected entity changes; a response for a previous entity is discarded. */
  protected readonly list = this.data.list(() => this.entities.selected()?.id);

  protected readonly columns: LedgerColumn<Expense>[] = [
    { key: 'expense_date', header: 'expenses.col.date', value: (expense) => expense.expense_date, kind: 'date' },
    { key: 'provider_name', header: 'expenses.col.provider', value: (expense) => expense.provider_name },
    { key: 'category', header: 'expenses.col.category', value: (expense) => this.category(expense) },
    { key: 'base_amount', header: 'expenses.col.base', value: (expense) => expense.base_amount, kind: 'money' },
    { key: 'iva_amount', header: 'expenses.col.iva', value: (expense) => expense.iva_amount, kind: 'money' },
    { key: 'total_amount', header: 'expenses.col.total', value: (expense) => expense.total_amount, kind: 'money' },
  ];
  /** A gasto that has an asset cannot be deleted until the asset is: the translated reason replaces the backend's. */
  protected readonly deleteErrors = { 409: 'expenses.deleteHasAsset' };
  protected readonly defaultSort: Sort = { active: 'expense_date', direction: 'desc' };
  protected readonly searchText = (expense: Expense) => [
    expense.provider_name,
    expense.description ?? '',
    expense.provider_tax_id ?? '',
    this.category(expense),
  ];
  protected readonly rowLabel = (expense: Expense) => this.i18n.t('expenses.rowLabel', { provider: expense.provider_name });
  protected readonly deleteMessage = (expense: Expense) =>
    this.i18n.t('expenses.deleteMessage', { date: formatDate(expense.expense_date), provider: expense.provider_name });

  /** The account as `code. name`, marked when the gasto has an asset so the row says its price is deducted through it. */
  private category(expense: Expense): string {
    const category = accountLabel(this.i18n.t, expense.category);
    return expense.asset_id ? `${category} · ${this.i18n.t('expenses.amortizedMark')}` : category;
  }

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
