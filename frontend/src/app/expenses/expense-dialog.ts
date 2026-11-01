import { Component, inject, signal } from '@angular/core';
import { form, FormField, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { expenseCategoryValues, operationTypeValues } from '../api/schema';
import { Contact } from '../contacts/contacts-data';
import { ContactPicker } from '../contacts/contact-picker';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { parseDecimalInput, parsePercentageInput } from '../core/money';
import { validateMoney, validatePercentage } from '../core/money-validation';
import { TranslatePipe } from '../core/translate.pipe';
import { CATEGORY_LABELS, OPERATION_LABELS } from '../core/labels';
import { Expense, ExpenseChanges, ExpenseInput, ExpensesData } from './expenses-data';

export interface ExpenseDialogData {
  entityId: string;
  /** Present when editing; absent when creating. */
  expense?: Expense;
}

type ExpenseCategory = ExpenseInput['category'];
type OperationType = NonNullable<ExpenseInput['operation_type']>;

/** Closes with the saved gasto, or with nothing when cancelled. */
@Component({
  selector: 'app-expense-dialog',
  imports: [ContactPicker, FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, TranslatePipe],
  templateUrl: './expense-dialog.html',
  styleUrl: './expense-dialog.scss',
})
export class ExpenseDialog {
  private readonly data = inject<ExpenseDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<ExpenseDialog, Expense>>(MatDialogRef);
  private readonly expenses = inject(ExpensesData);
  private readonly i18n = inject(I18n);

  protected readonly editing = this.data.expense !== undefined;
  protected readonly categories = expenseCategoryValues;
  protected readonly operationTypes = operationTypeValues;
  protected readonly categoryLabels = CATEGORY_LABELS;
  protected readonly operationLabels = OPERATION_LABELS;

  // The model holds what the user typed; money and percentages stay text until they are sent.
  private readonly model = signal(this.initial());
  protected readonly expenseForm = form(this.model, (path) => {
    required(path.category, { message: 'expenses.error.category' });
    required(path.providerName, { message: 'expenses.error.provider' });
    required(path.expenseDate, { message: 'field.error.date' });
    required(path.baseAmount, { message: 'field.error.baseAmount' });
    validateMoney(path.baseAmount);
    // Left empty when creating, the backend's defaults apply; when editing they are always sent.
    required(path.ivaRate, { message: 'field.error.ivaRate', when: () => this.editing });
    validatePercentage(path.ivaRate);
    required(path.deductiblePercentage, { message: 'expenses.error.deductible', when: () => this.editing });
    validatePercentage(path.deductiblePercentage);
    required(path.operationType, { message: 'field.error.operationType', when: () => this.editing });
  });

  protected readonly error = signal('');
  protected readonly submitting = signal(false);

  /** The contact picked when creating; the gasto keeps its own copy of the values and only points back. */
  protected readonly entityId = this.data.entityId;
  private readonly contactId = signal<string | undefined>(undefined);

  protected pick(contact: Contact): void {
    this.contactId.set(contact.id);
    // The contact's identity replaces what was there; a default fills a field only where the contact has one.
    this.model.update((form) => ({
      ...form,
      providerName: contact.name,
      providerTaxId: contact.tax_id ?? '',
      category: contact.default_category ?? form.category,
      ivaRate: contact.default_iva_rate ?? form.ivaRate,
      deductiblePercentage: contact.default_deductible_percentage ?? form.deductiblePercentage,
      operationType: contact.default_operation_type ?? form.operationType,
      description: contact.default_description ?? form.description,
    }));
  }

  /** Emptying the picker drops the link and keeps what was filled in. */
  protected unpick(): void {
    this.contactId.set(undefined);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void submit(this.expenseForm, async () => {
      this.error.set('');
      this.submitting.set(true);
      try {
        const saved = this.data.expense
          ? await this.expenses.update(this.data.entityId, this.data.expense.id, this.changes())
          : await this.expenses.create(this.data.entityId, this.input());
        this.dialogRef.close(saved);
      } catch (failure) {
        // stay open with the user's input intact
        this.error.set(httpErrorMessage(failure, this.i18n.t));
      } finally {
        this.submitting.set(false);
      }
    });
  }

  private initial() {
    const expense = this.data.expense;
    return {
      category: expense?.category ?? '',
      providerName: expense?.provider_name ?? '',
      providerTaxId: expense?.provider_tax_id ?? '',
      description: expense?.description ?? '',
      expenseDate: expense?.expense_date ?? '',
      baseAmount: expense?.base_amount ?? '',
      ivaRate: expense?.iva_rate ?? '',
      deductiblePercentage: expense?.deductible_percentage ?? '',
      operationType: expense?.operation_type ?? '',
    };
  }

  /** Create: the required fields plus whatever optional ones were filled in. */
  private input(): ExpenseInput {
    const form = this.model();
    return {
      category: form.category as ExpenseCategory,
      provider_name: form.providerName.trim(),
      expense_date: form.expenseDate,
      base_amount: decimal(parseDecimalInput(form.baseAmount)),
      ...(this.contactId() && { contact_id: this.contactId() }),
      ...(form.providerTaxId.trim() && { provider_tax_id: form.providerTaxId.trim() }),
      ...(form.description.trim() && { description: form.description.trim() }),
      ...(form.ivaRate.trim() && { iva_rate: decimal(parsePercentageInput(form.ivaRate)) }),
      ...(form.deductiblePercentage.trim() && { deductible_percentage: decimal(parsePercentageInput(form.deductiblePercentage)) }),
      ...(form.operationType && { operation_type: form.operationType as OperationType }),
    };
  }

  /** Edit: every field, with emptied optional text sent as null so it is cleared. */
  private changes(): ExpenseChanges {
    const form = this.model();
    return {
      category: form.category as ExpenseCategory,
      provider_name: form.providerName.trim(),
      provider_tax_id: form.providerTaxId.trim() || null,
      description: form.description.trim() || null,
      expense_date: form.expenseDate,
      base_amount: decimal(parseDecimalInput(form.baseAmount)),
      iva_rate: decimal(parsePercentageInput(form.ivaRate)),
      deductible_percentage: decimal(parsePercentageInput(form.deductiblePercentage)),
      operation_type: form.operationType as OperationType,
    };
  }
}

/** Amounts reaching here passed validation, so a missing value is a programming error, not user input. */
function decimal(value: string | undefined): string {
  if (value === undefined) {
    throw new Error('Expected a validated decimal');
  }
  return value;
}
