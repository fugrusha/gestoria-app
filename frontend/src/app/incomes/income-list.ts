import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Sort } from '@angular/material/sort';
import { EntityContext } from '../core/entity-context';
import { LedgerColumn, LedgerTable } from '../core/ledger-table';
import { IncomeDialog } from './income-dialog';
import { Income, IncomesData } from './incomes-data';

@Component({
  selector: 'app-income-list',
  imports: [LedgerTable],
  templateUrl: './income-list.html',
})
export class IncomeList {
  private readonly entities = inject(EntityContext);
  private readonly data = inject(IncomesData);
  private readonly dialog = inject(MatDialog);

  /** Reloads when the selected entity changes; a response for a previous entity is discarded. */
  protected readonly list = this.data.list(() => this.entities.selected()?.id);

  protected readonly columns: LedgerColumn<Income>[] = [
    { key: 'issue_date', header: 'Date', value: (income) => income.issue_date },
    { key: 'invoice_number', header: 'Invoice', value: (income) => income.invoice_number },
    { key: 'client_name', header: 'Client', value: (income) => income.client_name },
    { key: 'base_amount', header: 'Base', value: (income) => income.base_amount, kind: 'money' },
    { key: 'iva_amount', header: 'IVA', value: (income) => income.iva_amount, kind: 'money' },
    { key: 'irpf_withholding_amount', header: 'Withholding', value: (income) => income.irpf_withholding_amount, kind: 'money' },
    { key: 'total_amount', header: 'Total', value: (income) => income.total_amount, kind: 'money' },
  ];
  protected readonly defaultSort: Sort = { active: 'issue_date', direction: 'desc' };
  protected readonly searchText = (income: Income) => [
    income.client_name,
    income.invoice_number,
    income.client_tax_id ?? '',
    income.description ?? '',
  ];
  protected readonly rowLabel = (income: Income) => `ingreso ${income.invoice_number}`;
  protected readonly deleteMessage = (income: Income) =>
    `Delete the ${income.issue_date} ingreso ${income.invoice_number} for ${income.client_name}? This cannot be undone.`;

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
