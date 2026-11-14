import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { form, FormField, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { incomeCategoryValues, operationTypeValues } from '../api/schema';
import { Contact } from '../contacts/contacts-data';
import { ContactPicker } from '../contacts/contact-picker';
import { AccountLabelPipe, groupAccounts } from '../core/accounts';
import { ConfirmDialog, ConfirmDialogData } from '../core/confirm-dialog';
import { formatDate } from '../core/dates';
import { DYNAMIC_SUBSCRIPT } from '../core/form-field-defaults';
import { countryOptions, vatPrefix } from '../core/countries';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { OPERATION_LABELS } from '../core/labels';
import { parseDecimalInput, parsePercentageInput } from '../core/money';
import { validateMoney, validatePercentage } from '../core/money-validation';
import { OPEN_BLOB } from '../core/open-blob';
import { TranslatePipe } from '../core/translate.pipe';
import { Income, IncomeChanges, IncomeInput, IncomesData } from './incomes-data';
import { legalMention } from './legal-mention';

export interface IncomeDialogData {
  entityId: string;
  /** Present when editing; absent when creating. */
  income?: Income;
}

type OperationType = NonNullable<IncomeInput['operation_type']>;
type IncomeCategory = NonNullable<IncomeInput['category']>;

/** The account a new income starts with, the backend's default: Prestación de servicios. */
const DEFAULT_CATEGORY: IncomeCategory = '705';

/**
 * Closes with the saved income, or with nothing when cancelled. Cancelling after the income was marked
 * as issued closes with the issued income, so the list reloads and shows what the backend now holds.
 */
@Component({
  selector: 'app-income-dialog',
  imports: [
    AccountLabelPipe,
    ContactPicker,
    FormField,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    TranslatePipe,
  ],
  providers: [DYNAMIC_SUBSCRIPT],
  templateUrl: './income-dialog.html',
  styleUrl: './income-dialog.scss',
})
export class IncomeDialog {
  private readonly data = inject<IncomeDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<IncomeDialog, Income>>(MatDialogRef);
  private readonly incomes = inject(IncomesData);
  private readonly i18n = inject(I18n);
  private readonly dialog = inject(MatDialog);
  private readonly openBlob = inject(OPEN_BLOB);

  protected readonly editing = this.data.income !== undefined;
  /** The 9 ingreso accounts under their headings, as the backend lists them. */
  protected readonly categoryGroups = groupAccounts(incomeCategoryValues);
  protected readonly operationTypes = operationTypeValues;
  protected readonly operationLabels = OPERATION_LABELS;

  /** Countries in the current language, EU members apart from the rest. */
  private readonly countries = computed(() => countryOptions(this.i18n.locale()));
  protected readonly euCountries = computed(() => this.countries().filter((country) => country.eu));
  protected readonly otherCountries = computed(() => this.countries().filter((country) => !country.eu));

  // The model holds what the user typed; money and percentages stay text until they are sent.
  private readonly saved = this.initial();
  private readonly model = signal(this.saved);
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

  /** Whether the form differs from the saved income; the PDF and the issued stamp both work on what is saved. */
  protected readonly unsaved = computed(() => {
    const now = this.model();
    return (Object.keys(this.saved) as (keyof typeof this.saved)[]).some((field) => now[field] !== this.saved[field]);
  });

  protected readonly error = signal('');
  protected readonly submitting = signal(false);
  protected readonly pdfBusy = signal(false);
  protected readonly issuing = signal(false);

  /** When the income was marked as issued (an ISO timestamp), or null. Set once, never cleared. */
  protected readonly issuedAt = signal<string | null>(this.data.income?.issued_at ?? null);
  protected readonly issuedDate = computed(() => formatDate(this.issuedAt() ?? ''));
  private issuedIncome: Income | undefined;

  /** The mention last suggested for the notes; a new one replaces the notes only while they still equal it. */
  private lastMention = legalMention(this.saved.operationType, this.saved.clientCountry, this.saved.clientTaxId);
  private suggestionRequest = 0;

  /** The year the invoice number is suggested for: the issue date's, or the current one until a date is chosen. */
  private readonly numberYear = computed(
    () => /^(\d{4})-\d{2}-\d{2}$/.exec(this.model().issueDate)?.[1] ?? String(new Date().getFullYear()),
  );

  constructor() {
    if (!this.editing) {
      effect(() => {
        const year = this.numberYear();
        untracked(() => void this.suggestNumber(year));
      });
    }
    effect(() => {
      const { operationType, clientCountry, clientTaxId } = this.model();
      const next = legalMention(operationType, clientCountry, clientTaxId);
      untracked(() => this.suggestMention(next));
    });
  }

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
      category: contact.default_income_category ?? form.category,
      clientAddress: contact.address ?? '',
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
        this.error.set(httpErrorMessage(failure, this.i18n.t, { 409: 'incomes.error.duplicateNumber' }));
      } finally {
        this.submitting.set(false);
      }
    });
  }

  protected cancel(): void {
    this.dialogRef.close(this.issuedIncome);
  }

  /** The PDF is made by the backend from the saved income; fetched here so the bearer token goes along. */
  protected async openPdf(): Promise<void> {
    const income = this.data.income;
    if (!income) {
      return;
    }
    this.error.set('');
    this.pdfBusy.set(true);
    try {
      const pdf = await this.incomes.pdf(this.data.entityId, income.id);
      if (!this.openBlob(pdf)) {
        this.error.set(this.i18n.t('incomes.pdf.blocked'));
      }
    } catch (failure) {
      this.error.set(httpErrorMessage(failure, this.i18n.t));
    } finally {
      this.pdfBusy.set(false);
    }
  }

  /** Asks first, because the stamp cannot be undone. */
  protected markIssued(): void {
    const income = this.data.income;
    if (!income) {
      return;
    }
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
        data: {
          title: this.i18n.t('incomes.issue.confirm.title'),
          message: this.i18n.t('incomes.issue.confirm.message', { invoice: income.invoice_number }),
          confirmLabel: this.i18n.t('incomes.issue.button'),
        },
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          void this.issue(income);
        }
      });
  }

  private async issue(income: Income): Promise<void> {
    this.error.set('');
    this.issuing.set(true);
    try {
      this.issuedIncome = await this.incomes.issue(this.data.entityId, income.id);
      this.issuedAt.set(this.issuedIncome.issued_at ?? null);
    } catch (failure) {
      this.error.set(httpErrorMessage(failure, this.i18n.t));
    } finally {
      this.issuing.set(false);
    }
  }

  /** Prefills the number until the user types in the field; a failed or stale answer changes nothing. */
  private async suggestNumber(year: string): Promise<void> {
    if (this.incomeForm.invoiceNumber().dirty()) {
      return;
    }
    const request = ++this.suggestionRequest;
    try {
      const number = await this.incomes.nextNumber(this.data.entityId, `${year}-01-01`);
      if (request === this.suggestionRequest && !this.incomeForm.invoiceNumber().dirty()) {
        this.model.update((form) => ({ ...form, invoiceNumber: number }));
      }
    } catch {
      // the field stays as it is, editable; the user can type a number
    }
  }

  /** A new suggestion replaces the notes only while they are empty or still the previous suggestion. */
  private suggestMention(next: string): void {
    if (next === this.lastMention) {
      return;
    }
    const notes = this.model().notes;
    if (notes === '' || notes === this.lastMention) {
      this.model.update((form) => ({ ...form, notes: next }));
    }
    this.lastMention = next;
  }

  private initial() {
    const income = this.data.income;
    return {
      invoiceNumber: income?.invoice_number ?? '',
      issueDate: income?.issue_date ?? '',
      clientName: income?.client_name ?? '',
      clientTaxId: income?.client_tax_id ?? '',
      clientCountry: income?.client_country ?? '',
      clientAddress: income?.client_address ?? '',
      description: income?.description ?? '',
      baseAmount: income?.base_amount ?? '',
      ivaRate: income?.iva_rate ?? '',
      irpfWithholdingRate: income?.irpf_withholding_rate ?? '',
      operationType: income?.operation_type ?? '',
      category: income?.category ?? DEFAULT_CATEGORY,
      notes: income?.notes ?? '',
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
      category: form.category as IncomeCategory,
      ...(this.contactId() && { contact_id: this.contactId() }),
      ...(form.clientTaxId.trim() && { client_tax_id: form.clientTaxId.trim() }),
      ...(form.clientCountry && { client_country: form.clientCountry }),
      ...(form.clientAddress.trim() && { client_address: form.clientAddress.trim() }),
      ...(form.description.trim() && { description: form.description.trim() }),
      ...(form.ivaRate.trim() && { iva_rate: decimal(parsePercentageInput(form.ivaRate)) }),
      ...(form.irpfWithholdingRate.trim() && { irpf_withholding_rate: decimal(parsePercentageInput(form.irpfWithholdingRate)) }),
      ...(form.operationType && { operation_type: form.operationType as OperationType }),
      ...(form.notes.trim() && { notes: form.notes.trim() }),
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
      client_address: form.clientAddress.trim() || null,
      description: form.description.trim() || null,
      base_amount: decimal(parseDecimalInput(form.baseAmount)),
      iva_rate: decimal(parsePercentageInput(form.ivaRate)),
      irpf_withholding_rate: decimal(parsePercentageInput(form.irpfWithholdingRate)),
      operation_type: form.operationType as OperationType,
      category: form.category as IncomeCategory,
      notes: form.notes.trim() || null,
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
