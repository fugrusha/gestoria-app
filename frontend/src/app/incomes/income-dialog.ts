import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { operationTypeValues } from '../api/schema';
import { Contact } from '../contacts/contacts-data';
import { ContactPicker } from '../contacts/contact-picker';
import { DYNAMIC_SUBSCRIPT } from '../core/form-field-defaults';
import { countryOptions, vatPrefix } from '../core/countries';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { OPERATION_LABELS } from '../core/labels';
import { parseDecimalInput, parsePercentageInput } from '../core/money';
import { validateMoney, validatePercentage } from '../core/money-validation';
import { TranslatePipe } from '../core/translate.pipe';
import { Income, IncomeChanges, IncomeInput, IncomesData } from './incomes-data';

export interface IncomeDialogData {
  entityId: string;
  /** Present when editing; absent when creating. */
  income?: Income;
}

type OperationType = NonNullable<IncomeInput['operation_type']>;

/** Closes with the saved income, or with nothing when cancelled. */
@Component({
  selector: 'app-income-dialog',
  imports: [ContactPicker, FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, TranslatePipe],
  providers: [DYNAMIC_SUBSCRIPT],
  templateUrl: './income-dialog.html',
  styleUrl: './income-dialog.scss',
})
export class IncomeDialog {
  private readonly data = inject<IncomeDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<IncomeDialog, Income>>(MatDialogRef);
  private readonly incomes = inject(IncomesData);
  private readonly i18n = inject(I18n);

  protected readonly editing = this.data.income !== undefined;
  protected readonly operationTypes = operationTypeValues;
  protected readonly operationLabels = OPERATION_LABELS;

  /** Countries in the current language, EU members apart from the rest. */
  private readonly countries = computed(() => countryOptions(this.i18n.locale()));
  protected readonly euCountries = computed(() => this.countries().filter((country) => country.eu));
  protected readonly otherCountries = computed(() => this.countries().filter((country) => !country.eu));

  // The model holds what the user typed; money and percentages stay text until they are sent.
  private readonly model = signal(this.initial());
  protected readonly incomeForm = form(this.model, (path) => {
    required(path.invoiceNumber, { message: 'incomes.error.invoiceNumber' });
    required(path.issueDate, { message: 'field.error.date' });
    required(path.clientName, { message: 'incomes.error.client' });
    required(path.baseAmount, { message: 'field.error.baseAmount' });
    validateMoney(path.baseAmount);
    // Left empty when creating, the backend's defaults apply; when editing they are always sent.
    required(path.ivaRate, { message: 'field.error.ivaRate', when: () => this.editing });
    validatePercentage(path.ivaRate);
    required(path.irpfWithholdingRate, { message: 'incomes.error.irpf', when: () => this.editing });
    validatePercentage(path.irpfWithholdingRate);
    required(path.operationType, { message: 'field.error.operationType', when: () => this.editing });
  });

  /** The VAT prefix to hint at while an EU country other than Spain is chosen. */
  protected readonly taxIdPrefix = computed(() => vatPrefix(this.model().clientCountry || undefined));

  protected readonly error = signal('');
  protected readonly submitting = signal(false);

  /** The contact picked when creating; the income keeps its own copy of the values and only points back. */
  protected readonly entityId = this.data.entityId;
  private readonly contactId = signal<string | undefined>(undefined);

  protected pick(contact: Contact): void {
    this.contactId.set(contact.id);
    // The contact's identity replaces what was there; a default fills a field only where the contact has one.
    this.model.update((form) => ({
      ...form,
      clientName: contact.name,
      clientTaxId: contact.tax_id ?? '',
      clientCountry: contact.country ?? '',
      ivaRate: contact.default_iva_rate ?? form.ivaRate,
      operationType: contact.default_operation_type ?? form.operationType,
      irpfWithholdingRate: contact.default_irpf_rate ?? form.irpfWithholdingRate,
      description: contact.default_description ?? form.description,
    }));
  }

  /** Emptying the picker drops the link and keeps what was filled in. */
  protected unpick(): void {
    this.contactId.set(undefined);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void submit(this.incomeForm, async () => {
      this.error.set('');
      this.submitting.set(true);
      try {
        const saved = this.data.income
          ? await this.incomes.update(this.data.entityId, this.data.income.id, this.changes())
          : await this.incomes.create(this.data.entityId, this.input());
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
    const income = this.data.income;
    return {
      invoiceNumber: income?.invoice_number ?? '',
      issueDate: income?.issue_date ?? '',
      clientName: income?.client_name ?? '',
      clientTaxId: income?.client_tax_id ?? '',
      clientCountry: income?.client_country ?? '',
      description: income?.description ?? '',
      baseAmount: income?.base_amount ?? '',
      ivaRate: income?.iva_rate ?? '',
      irpfWithholdingRate: income?.irpf_withholding_rate ?? '',
      operationType: income?.operation_type ?? '',
    };
  }

  /** Create: the required fields plus whatever optional ones were filled in. */
  private input(): IncomeInput {
    const form = this.model();
    return {
      invoice_number: form.invoiceNumber.trim(),
      issue_date: form.issueDate,
      client_name: form.clientName.trim(),
      base_amount: decimal(parseDecimalInput(form.baseAmount)),
      ...(this.contactId() && { contact_id: this.contactId() }),
      ...(form.clientTaxId.trim() && { client_tax_id: form.clientTaxId.trim() }),
      ...(form.clientCountry && { client_country: form.clientCountry }),
      ...(form.description.trim() && { description: form.description.trim() }),
      ...(form.ivaRate.trim() && { iva_rate: decimal(parsePercentageInput(form.ivaRate)) }),
      ...(form.irpfWithholdingRate.trim() && { irpf_withholding_rate: decimal(parsePercentageInput(form.irpfWithholdingRate)) }),
      ...(form.operationType && { operation_type: form.operationType as OperationType }),
    };
  }

  /** Edit: every field, with emptied optional text sent as null so it is cleared. */
  private changes(): IncomeChanges {
    const form = this.model();
    return {
      invoice_number: form.invoiceNumber.trim(),
      issue_date: form.issueDate,
      client_name: form.clientName.trim(),
      client_tax_id: form.clientTaxId.trim() || null,
      client_country: form.clientCountry || null,
      description: form.description.trim() || null,
      base_amount: decimal(parseDecimalInput(form.baseAmount)),
      iva_rate: decimal(parsePercentageInput(form.ivaRate)),
      irpf_withholding_rate: decimal(parsePercentageInput(form.irpfWithholdingRate)),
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
