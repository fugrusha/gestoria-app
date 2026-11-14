import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Sort } from '@angular/material/sort';
import { accountLabel } from '../core/accounts';
import { formatDate } from '../core/dates';
import { EntityContext } from '../core/entity-context';
import { I18n } from '../core/i18n';
import { LedgerColumn, LedgerTable } from '../core/ledger-table';
import { TranslatePipe } from '../core/translate.pipe';
import { IncomeDialog } from './income-dialog';
import { Income, IncomesData } from './incomes-data';

@Component({
  selector: 'app-income-list',
  imports: [LedgerTable, TranslatePipe],
  templateUrl: './income-list.html',
})
export class IncomeList {
  private readonly entities = inject(EntityContext);
  private readonly i18n = inject(I18n);
  private readonly data = inject(IncomesData);
  private readonly dialog = inject(MatDialog);

  /** Reloads when the selected entity changes; a response for a previous entity is discarded. */
  protected readonly list = this.data.list(() => this.entities.selected()?.id);

  protected readonly columns: LedgerColumn<Income>[] = [
    { key: 'issue_date', header: 'incomes.col.date', value: (income) => income.issue_date, kind: 'date' },
    { key: 'invoice_number', header: 'incomes.col.invoice', value: (income) => income.invoice_number },
    { key: 'client_name', header: 'incomes.col.client', value: (income) => income.client_name },
    { key: 'category', header: 'incomes.col.category', value: (income) => accountLabel(this.i18n.t, income.category) },
    { key: 'base_amount', header: 'incomes.col.base', value: (income) => income.base_amount, kind: 'money' },
    { key: 'iva_amount', header: 'incomes.col.iva', value: (income) => income.iva_amount, kind: 'money' },
    {
      key: 'irpf_withholding_amount',
      header: 'incomes.col.withholding',
      value: (income) => income.irpf_withholding_amount,
      kind: 'money',
    },
    { key: 'total_amount', header: 'incomes.col.total', value: (income) => income.total_amount, kind: 'money' },
  ];
  protected readonly defaultSort: Sort = { active: 'issue_date', direction: 'desc' };
  protected readonly searchText = (income: Income) => [
    income.client_name,
    income.invoice_number,
    income.client_tax_id ?? '',
    income.description ?? '',
    accountLabel(this.i18n.t, income.category),
  ];
  protected readonly rowLabel = (income: Income) => this.i18n.t('incomes.rowLabel', { invoice: income.invoice_number });
  protected readonly deleteMessage = (income: Income) =>
    this.i18n.t('incomes.deleteMessage', {
      date: formatDate(income.issue_date),
      invoice: income.invoice_number,
      client: income.client_name,
    });

  protected readonly remove = (income: Income): Promise<void> => {
    const entityId = this.entities.selected()?.id;
    return entityId === undefined ? Promise.resolve() : this.data.remove(entityId, income.id);
  };

  /** Opens the dialog to create an income, or to edit `income`; the list reloads if it was saved. */
  protected edit(income?: Income): void {
    const entityId = this.entities.selected()?.id;
    if (entityId === undefined) {
      return;
    }
    this.dialog
      .open<IncomeDialog, unknown, Income>(IncomeDialog, { data: { entityId, income }, width: '640px', maxWidth: '95vw' })
      .afterClosed()
      .subscribe((saved) => saved && this.list.reload());
  }
}
