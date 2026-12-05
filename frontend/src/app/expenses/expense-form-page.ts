import { Component, computed, inject, viewChild } from '@angular/core';
import { LedgerFormFrame } from '../core/ledger-form-frame';
import { LedgerFormPage } from '../core/ledger-form-page';
import { TranslatePipe } from '../core/translate.pipe';
import { ExpenseForm } from './expense-form';
import { ExpenseImport } from './expense-import';
import { Expense, ExpensesData } from './expenses-data';

/**
 * `/gastos/nuevo` and `/gastos/:id`: the create and edit page of a gasto. It loads the gasto by its id (so a deep
 * link or a reload works), shows the form once it is there, and goes back to the list after a save or a cancel.
 * The loading, leaving and guarding are `LedgerFormPage`'s, shared with the income page. Rendered under
 * `EntityGate`, so an entity is always selected.
 */
@Component({
  selector: 'app-expense-form-page',
  imports: [ExpenseForm, ExpenseImport, LedgerFormFrame, TranslatePipe],
  templateUrl: './expense-form-page.html',
})
export class ExpenseFormPage extends LedgerFormPage<Expense> {
  private readonly data = inject(ExpensesData);

  protected readonly listPath = '/gastos';
  protected readonly item = this.data.item(
    () => this.entityId(),
    () => this.sourceId(),
  );

  private readonly form = viewChild(ExpenseForm);
  protected readonly entityIdForForm = computed(() => this.entityId() ?? '');

  protected hasChanges(): boolean {
    return this.form()?.hasChanges() ?? false;
  }
}
