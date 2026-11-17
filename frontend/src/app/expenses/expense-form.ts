import { Component, computed, effect, inject, input, linkedSignal, output, signal, untracked } from '@angular/core';
import { form, FormField, required, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { amortizationMethodValues, expenseCategoryValues, invoiceTypeValues, operationTypeValues } from '../api/schema';
import { Contact } from '../contacts/contacts-data';
import { ContactPicker } from '../contacts/contact-picker';
import { AMORTIZATION_CATEGORIES, AccountLabelPipe, groupAccounts } from '../core/accounts';
import { countryOptions, vatPrefix } from '../core/countries';
import { todayIso } from '../core/dates';
import { DYNAMIC_SUBSCRIPT } from '../core/form-field-defaults';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { compareMoney, parseDecimalInput, parsePercentageInput } from '../core/money';
import { validateMoney, validatePercentage } from '../core/money-validation';
import { TranslatePipe } from '../core/translate.pipe';
import { AMORTIZATION_DESCRIPTIONS, AMORTIZATION_LABELS, INVOICE_TYPE_LABELS, OPERATION_LABELS } from '../core/labels';
import { Expense, ExpenseChanges, ExpenseInput, ExpensesData } from './expenses-data';

type ExpenseCategory = ExpenseInput['category'];
type OperationType = NonNullable<ExpenseInput['operation_type']>;
type InvoiceType = NonNullable<ExpenseInput['invoice_type']>;
type AmortizationMethod = NonNullable<NonNullable<ExpenseInput['asset']>['amortization_method']>;

/**
 * The create / edit form of a gasto, shown by `ExpenseFormPage`. Give it the entity and, to edit, the stored
 * gasto (or, to copy, `copyOf`); it reports `saved` (with what the backend returned), `cancelled` or
 * `copyRequested` and leaves navigation to the page.
 * The model is built from those inputs, so the page renders it only once the gasto is loaded.
 */
@Component({
  selector: 'app-expense-form',
  imports: [AccountLabelPipe, ContactPicker, FormField, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule, TranslatePipe],
  providers: [DYNAMIC_SUBSCRIPT],
  templateUrl: './expense-form.html',
  styleUrl: './expense-form.scss',
})
export class ExpenseForm {
  readonly entityId = input.required<string>();
  /** Present when editing; absent when creating. */
  readonly expense = input<Expense>();
  /**
   * The gasto a new one is copied from. The form is still a create form (`editing` stays false), so the amortized
   * choice starts off and the request is a POST; only the starting values come from this gasto.
   */
  readonly copyOf = input<Expense>();
  /** Asks the page to open a copy of the gasto being edited. */
  readonly copyRequested = output<void>();

  readonly saved = output<Expense>();
  readonly cancelled = output<void>();

  private readonly expenses = inject(ExpensesData);
  private readonly i18n = inject(I18n);

  protected readonly editing = computed(() => this.expense() !== undefined);
  /** The gasto being edited is an asset's invoice: its price is deducted through the amortization. */
  protected readonly hasAsset = computed(() => this.expense()?.asset_id != null);
  /** The 32 gasto accounts under their headings, as the backend lists them. */
  protected readonly categoryGroups = groupAccounts(expenseCategoryValues);
  protected readonly operationTypes = operationTypeValues;
  protected readonly operationLabels = OPERATION_LABELS;
  protected readonly methods = amortizationMethodValues;
  protected readonly methodLabels = AMORTIZATION_LABELS;
  protected readonly methodDescriptions = AMORTIZATION_DESCRIPTIONS;
  protected readonly invoiceTypes = invoiceTypeValues;
  protected readonly invoiceTypeLabels = INVOICE_TYPE_LABELS;

  /** Countries in the current language, EU members apart from the rest. */
  private readonly countries = computed(() => countryOptions(this.i18n.locale()));
  protected readonly euCountries = computed(() => this.countries().filter((country) => country.eu));
  protected readonly otherCountries = computed(() => this.countries().filter((country) => !country.eu));

  // The model holds what the user typed; money and percentages stay text until they are sent.
  private readonly model = linkedSignal(() => this.initial());

  /**
   * Whether the purchase can be an asset's invoice: taxable, 100 % deductible, outside the amortization accounts
   * (680-682). An empty field means the backend's default, which qualifies. Mirrors the backend's rule.
   */
  protected readonly categoryAllowsAsset = computed(() => !AMORTIZATION_CATEGORIES.has(this.model().category as ExpenseCategory));
  private readonly otherwiseQualifies = computed(() => {
    const { operationType, deductiblePercentage } = this.model();
    const percentage = parsePercentageInput(deductiblePercentage);
    const notFull = percentage !== undefined && deductiblePercentage.trim() !== '' && compareMoney(percentage, '100') !== 0;
    return (operationType === '' || operationType === 'taxable') && !notFull;
  });
  /** The VAT prefix to hint at while an EU country other than Spain is chosen. */
  protected readonly taxIdPrefix = computed(() => vatPrefix(this.model().providerCountry || undefined));
  protected readonly canAmortize = computed(() => !this.editing() && this.categoryAllowsAsset() && this.otherwiseQualifies());
  /** The asset details go with the gasto only while the choice is on and the gasto still qualifies. */
  protected readonly amortizing = computed(() => this.canAmortize() && this.model().amortize);
  protected readonly expenseForm = form(this.model, (path) => {
    required(path.category, { message: 'expenses.error.category' });
    required(path.providerName, { message: 'expenses.error.provider' });
    required(path.expenseDate, { message: 'field.error.date' });
    required(path.baseAmount, { message: 'field.error.baseAmount' });
    validateMoney(path.baseAmount);
    // Left empty when creating, the backend's defaults apply; when editing they are always sent.
    required(path.ivaRate, { message: 'field.error.ivaRate', when: () => this.editing() });
    validatePercentage(path.ivaRate);
    required(path.deductiblePercentage, { message: 'expenses.error.deductible', when: () => this.editing() });
    validatePercentage(path.deductiblePercentage);
    required(path.operationType, { message: 'field.error.operationType', when: () => this.editing() });
    validate(path.annualAmortization, ({ value, valueOf }) => {
      if (!this.amortizing()) {
        return undefined;
      }
      const text = value();
      if (text.trim() === '') {
        return { kind: 'required', message: 'assets.error.annual' };
      }
      if (parseDecimalInput(text) === undefined) {
        return { kind: 'money', message: 'validation.money' };
      }
      return compareMoney(text, valueOf(path.baseAmount)) === 1 ? { kind: 'above-limit', message: 'assets.error.annualAbove' } : undefined;
    });
    validate(path.startDate, ({ value }) =>
      this.amortizing() && value() === '' ? { kind: 'required', message: 'field.error.date' } : undefined,
    );
  });

  protected readonly error = signal('');
  protected readonly submitting = signal(false);

  /** A contact was picked on this page. Picking fills the fields from code, which `dirty()` does not see. */
  private readonly contactPicked = signal(false);

  /**
   * Whether leaving would lose something the user did: a field they changed, or a contact they picked.
   * Values the form filled in itself (the start of depreciation following the date) do not count.
   */
  readonly hasChanges = computed(() => this.expenseForm().dirty() || this.contactPicked());

  constructor() {
    // The choice is cleared, not just hidden, once the gasto stops qualifying.
    effect(() => {
      if (!this.canAmortize() && !this.editing()) {
        untracked(() => this.model.update((value) => (value.amortize ? { ...value, amortize: false } : value)));
      }
    });
    // The start of depreciation follows the gasto's date until the user sets its own.
    const expenseDate = computed(() => this.model().expenseDate);
    let previousDate = '';
    effect(() => {
      const date = expenseDate();
      untracked(() => {
        const previous = previousDate;
        previousDate = date;
        this.model.update((value) =>
          value.startDate !== date && (value.startDate === '' || value.startDate === previous) ? { ...value, startDate: date } : value,
        );
      });
    });
  }

  /**
   * The contact picked when creating, or the one the copied gasto pointed at; the gasto keeps its own copy of the
   * values and only points back. A contact deleted since leaves the source with no link, so none is sent.
   */
  private readonly contactId = linkedSignal<string | undefined>(() => this.copyOf()?.contact_id ?? undefined);

  protected pick(contact: Contact): void {
    this.contactId.set(contact.id);
    this.contactPicked.set(true);
    // The contact's identity replaces what was there; a default fills a field only where the contact has one.
    this.model.update((form) => ({
      ...form,
      providerName: contact.name,
      providerTaxId: contact.tax_id ?? '',
      providerCountry: contact.country ?? '',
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
        const expense = this.expense();
        const saved = expense
          ? await this.expenses.update(this.entityId(), expense.id, this.changes())
          : await this.expenses.create(this.entityId(), this.input());
        this.saved.emit(saved);
      } catch (failure) {
        // stay on the page with the user's input intact
        this.error.set(httpErrorMessage(failure, this.i18n.t));
      } finally {
        this.submitting.set(false);
      }
    });
  }

  protected cancel(): void {
    this.cancelled.emit();
  }

  protected copy(): void {
    this.copyRequested.emit();
  }

  private initial() {
    // A gasto being edited starts from itself. A copy starts from its source, except for the date (today) and the
    // provider's invoice number (blank); amortization is never carried over (`amortize` is off, no asset is read).
    const expense = this.expense() ?? this.copyOf();
    const copying = this.expense() === undefined && this.copyOf() !== undefined;
    return {
      category: expense?.category ?? '',
      providerName: expense?.provider_name ?? '',
      providerTaxId: expense?.provider_tax_id ?? '',
      providerCountry: expense?.provider_country ?? '',
      invoiceNumber: copying ? '' : (expense?.invoice_number ?? ''),
      invoiceType: (expense?.invoice_type ?? 'F1') as InvoiceType,
      description: expense?.description ?? '',
      expenseDate: copying ? todayIso() : (expense?.expense_date ?? ''),
      baseAmount: expense?.base_amount ?? '',
      ivaRate: expense?.iva_rate ?? '',
      deductiblePercentage: expense?.deductible_percentage ?? '',
      operationType: expense?.operation_type ?? '',
      amortize: false,
      annualAmortization: '',
      amortizationMethod: 'monthly' as AmortizationMethod,
      startDate: '',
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
      invoice_type: form.invoiceType,
      ...(this.contactId() && { contact_id: this.contactId() }),
      ...(form.providerTaxId.trim() && { provider_tax_id: form.providerTaxId.trim() }),
      ...(form.providerCountry && { provider_country: form.providerCountry }),
      ...(form.invoiceNumber.trim() && { invoice_number: form.invoiceNumber.trim() }),
      ...(form.description.trim() && { description: form.description.trim() }),
      ...(form.ivaRate.trim() && { iva_rate: decimal(parsePercentageInput(form.ivaRate)) }),
      ...(form.deductiblePercentage.trim() && { deductible_percentage: decimal(parsePercentageInput(form.deductiblePercentage)) }),
      ...(form.operationType && { operation_type: form.operationType as OperationType }),
      ...(this.amortizing() && {
        asset: {
          annual_amortization_amount: decimal(parseDecimalInput(form.annualAmortization)),
          amortization_method: form.amortizationMethod,
          acquisition_date: form.startDate,
        },
      }),
    };
  }

  /** Edit: every field, with emptied optional text sent as null so it is cleared. */
  private changes(): ExpenseChanges {
    const form = this.model();
    return {
      category: form.category as ExpenseCategory,
      provider_name: form.providerName.trim(),
      provider_tax_id: form.providerTaxId.trim() || null,
      provider_country: form.providerCountry || null,
      invoice_number: form.invoiceNumber.trim() || null,
      invoice_type: form.invoiceType,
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
