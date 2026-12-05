import { Component, computed, effect, inject, input, linkedSignal, output, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { form, FormField, required, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { amortizationMethodValues, currencyValues, expenseCategoryValues, invoiceTypeValues, operationTypeValues } from '../api/schema';
import { Contact } from '../contacts/contacts-data';
import { ContactPicker } from '../contacts/contact-picker';
import { AMORTIZATION_CATEGORIES, AccountLabelPipe, groupAccounts } from '../core/accounts';
import { countryOptions, vatPrefix } from '../core/countries';
import { formatDate, todayIso } from '../core/dates';
import { errorStatus, ExchangeRates } from '../core/exchange-rates';
import { DYNAMIC_SUBSCRIPT } from '../core/form-field-defaults';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { compareMoney, formatMoney, parseDecimalInput, parsePercentageInput, parseRateInput } from '../core/money';
import { moneyProblem, validatePercentage } from '../core/money-validation';
import { TranslatePipe } from '../core/translate.pipe';
import { AMORTIZATION_DESCRIPTIONS, AMORTIZATION_LABELS, CURRENCY_LABELS, INVOICE_TYPE_LABELS, OPERATION_LABELS } from '../core/labels';
import { ConfirmDialog, ConfirmDialogData } from '../core/confirm-dialog';
import { DraftMark } from './draft-mark';
import { DRAFT_FIELDS, DraftField, DraftFormKey, FieldMark } from './expense-draft';
import { Expense, ExpenseChanges, ExpenseDraft, ExpenseInput, ExpensesData } from './expenses-data';

type ExpenseCategory = ExpenseInput['category'];
type OperationType = NonNullable<ExpenseInput['operation_type']>;
type InvoiceType = NonNullable<ExpenseInput['invoice_type']>;
type AmortizationMethod = NonNullable<NonNullable<ExpenseInput['asset']>['amortization_method']>;
type Currency = NonNullable<ExpenseInput['currency']>;
const EURO: Currency = 'EUR';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The create / edit form of a gasto, shown by `ExpenseFormPage`. Give it the entity and, to edit, the stored
 * gasto (or, to copy, `copyOf`); it reports `saved` (with what the backend returned), `cancelled` or
 * `copyRequested` and leaves navigation to the page.
 * The model is built from those inputs, so the page renders it only once the gasto is loaded.
 */
@Component({
  selector: 'app-expense-form',
  imports: [AccountLabelPipe, ContactPicker, DraftMark, FormField, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule, TranslatePipe],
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
  private readonly exchangeRates = inject(ExchangeRates);
  protected readonly currencies = currencyValues;
  protected readonly currencyLabels = CURRENCY_LABELS;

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
    required(path.baseAmount, { message: 'field.error.baseAmount', when: () => !this.foreign() });
    validate(path.baseAmount, ({ value }) => this.foreign() ? undefined : moneyProblem(value(), false));
    required(path.originalAmount, { message: 'currency.error.originalAmount', when: () => this.foreign() });
    validate(path.originalAmount, ({ value }) => this.foreign() ? moneyProblem(value(), true) : undefined);
    required(path.rate, { message: 'currency.error.rate', when: () => this.foreign() });
    validate(path.rate, ({ value }) =>
      this.foreign() && value().trim() !== '' && parseRateInput(value()) === undefined
        ? { kind: 'rate', message: 'validation.rate' } : undefined,
    );
    required(path.rateDate, { message: 'field.error.date', when: () => this.foreign() });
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
      const cost = this.foreign() ? this.euroBaseRaw() : valueOf(path.baseAmount);
      if (this.foreign() && cost === undefined) {
        return { kind: 'cost-unavailable', message: 'expenses.currency.amortizationNeedsPreview' };
      }
      return cost !== undefined && compareMoney(text, cost) === 1 ? { kind: 'above-limit', message: 'assets.error.annualAbove' } : undefined;
    });
    validate(path.startDate, ({ value }) =>
      this.amortizing() && value() === '' ? { kind: 'required', message: 'field.error.date' } : undefined,
    );
  });

  protected readonly foreign = computed(() => this.model().currency !== EURO);
  protected readonly currencyCode = computed(() => this.model().currency);
  private readonly storedForeign = computed(() => (this.expense()?.currency ?? EURO) !== EURO);
  protected readonly rateTyped = computed(
    () => this.expenseForm.rate().dirty() || this.expense()?.exchange_rate_source === 'manual',
  );
  private readonly lookupAsked = computed(() =>
    this.foreign() && !this.rateTyped() && ISO_DATE.test(this.model().rateDate) &&
    (!this.storedForeign() || this.expenseForm.currency().dirty() || this.expenseForm.rateDate().dirty()),
  );
  private readonly lookupCurrency = computed(() => this.lookupAsked() ? this.model().currency : undefined);
  private readonly lookupDate = computed(() => this.lookupAsked() ? this.model().rateDate : undefined);
  private readonly lookup = this.exchangeRates.lookup(this.lookupCurrency, this.lookupDate);
  private readonly answer = computed(() => {
    if (!this.lookupAsked() || this.lookup.status() !== 'resolved' || !this.lookup.hasValue()) {
      return undefined;
    }
    const answer = this.lookup.value();
    return answer.currency === this.lookupCurrency() && answer.requested_date === this.lookupDate() ? answer : undefined;
  });
  protected readonly previousDay = computed(() => {
    const answer = this.answer();
    return answer && answer.rate_date !== answer.requested_date
      ? { date: formatDate(answer.requested_date), observed: formatDate(answer.rate_date) } : undefined;
  });
  protected readonly lookupFailure = computed(() =>
    this.lookupAsked() && this.lookup.status() === 'error'
      ? errorStatus(this.lookup.error()) === 404 ? 'currency.rate.error.notFound' : 'currency.rate.error.unavailable'
      : undefined,
  );
  private readonly sentRateDate = computed(() => this.answer()?.rate_date ?? this.model().rateDate);

  private readonly conversionKey = computed(() => {
    const { originalAmount, rate } = this.model();
    const amount = parseDecimalInput(originalAmount);
    const parsedRate = parseRateInput(rate);
    // Invalidate immediately on a new lookup key, before the effect clears the previous automatic rate.
    if (!this.foreign() || amount === undefined || compareMoney(amount, '0') !== 1 ||
        parsedRate === undefined || (this.lookupAsked() && this.answer() === undefined)) {
      return undefined;
    }
    return `${amount}|${parsedRate}`;
  });
  private readonly conversion = this.exchangeRates.preview(this.conversionKey);
  private readonly euroBaseRaw = computed(() => {
    const key = this.conversionKey();
    if (key === undefined || this.conversion.status() !== 'resolved' || !this.conversion.hasValue()) {
      return undefined;
    }
    const answer = this.conversion.value();
    return answer.inputKey === key ? answer.base_amount : undefined;
  });
  protected readonly euroBase = computed(() => {
    const amount = this.euroBaseRaw();
    return amount === undefined ? '' : formatMoney(amount, this.i18n.locale(), true);
  });
  protected readonly previewMessage = computed(() =>
    this.conversionKey() === undefined || this.euroBaseRaw() !== undefined ? undefined :
      this.conversion.status() === 'error' ? 'expenses.currency.previewError' : 'expenses.currency.previewPending',
  );
  protected readonly amortizationNeedsPreview = computed(
    () => this.amortizing() && this.foreign() && this.euroBaseRaw() === undefined,
  );

  protected readonly error = signal('');
  protected readonly submitting = signal(false);

  /** A contact was picked on this page. Picking fills the fields from code, which `dirty()` does not see. */
  private readonly contactPicked = signal(false);

  /**
   * Whether leaving would lose something the user did: a field they changed, or a contact they picked.
   * Values the form filled in itself (the start of depreciation following the date) do not count.
   */
  readonly hasChanges = computed(() => this.expenseForm().dirty() || this.contactPicked() || this.draftApplied());

  /** A PDF draft was written into the form. Like a picked contact, it is filled from code, which `dirty()` does not see. */
  private readonly draftApplied = signal(false);
  private readonly dialog = inject(MatDialog);
  private readonly draftMarks = signal<Partial<Record<DraftFormKey, FieldMark>>>({});
  /** What each field held right after the draft was written: a field that differs since was edited, and loses its mark. */
  private draftSnapshot: Partial<Record<DraftFormKey, string>> = {};
  /** How each imported field was obtained (form field -> state and reason); a field's entry goes when the user edits it. */
  protected readonly marks = this.draftMarks.asReadonly();

  constructor() {
    effect(() => {
      const value = this.model() as Record<string, unknown>;
      const marks = untracked(this.draftMarks);
      const edited = (Object.keys(marks) as DraftFormKey[]).filter((key) => value[key] !== this.draftSnapshot[key]);
      if (edited.length > 0) {
        this.draftMarks.set(Object.fromEntries(Object.entries(marks).filter(([key]) => !edited.includes(key as DraftFormKey))));
      }
    });
    effect(() => {
      const { expenseDate } = this.model();
      if (this.foreign() && !this.storedForeign() && !this.expenseForm.rateDate().dirty()) {
        untracked(() => this.model.update((value) => value.rateDate === expenseDate ? value : { ...value, rateDate: expenseDate }));
      }
    });
    effect(() => {
      const asked = this.lookupAsked();
      const rate = this.answer()?.rate;
      const text = rate === undefined ? '' : this.i18n.locale() === 'es' ? rate.replace('.', ',') : rate;
      if (asked) {
        untracked(() => this.model.update((value) => value.rate === text ? value : { ...value, rate: text }));
      }
    });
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

  /**
   * Writes what a PDF import read into the form, for the user to review: only the values the draft has, the way
   * `pick` writes a contact's defaults, so a field it lacks keeps what the user typed. Nothing is saved. When the form
   * already differs from its initial state it asks first and resolves `false` (changing nothing) if declined.
   * A USD draft sets the currency and the original amount only; the form's own lookup then asks for the rate of the
   * draft's date and the euro amount is the backend's preview, never a figure from the document. A draft of an
   * issued invoice fills nothing (the page does not apply it).
   */
  async applyDraft(draft: ExpenseDraft): Promise<boolean> {
    if (draft.document_kind === 'issued_invoice') {
      return false;
    }
    if (this.hasChanges() && !(await this.confirmReplace())) {
      return false;
    }
    const values = draft.values;
    const written: Partial<Record<DraftFormKey, string>> = {};
    const foreignAfter = (values.currency ?? this.model().currency) !== EURO;
    for (const field of Object.keys(DRAFT_FIELDS) as DraftField[]) {
      const value = values[field];
      // a foreign draft never carries a euro base, and one typed from the document would not be the backend's conversion
      if (value != null && !(field === 'base_amount' && foreignAfter)) {
        written[DRAFT_FIELDS[field]] = value;
      }
    }
    this.model.update((form) => ({ ...form, ...written }) as typeof form);
    // the link follows the provider identity: a draft that writes any of it replaces the link (or clears it), so a saved
    // gasto never links a contacto to another provider's name; a draft with none of it leaves the link alone
    if (values.provider_name != null || values.provider_tax_id != null || values.provider_country != null) {
      this.contactId.set(values.contact_id ?? undefined);
    } else if (values.contact_id) {
      this.contactId.set(values.contact_id);
    }
    this.draftApplied.set(true);

    const current = this.model() as Record<string, unknown>;
    const marks: Partial<Record<DraftFormKey, FieldMark>> = {};
    this.draftSnapshot = {};
    for (const field of Object.keys(DRAFT_FIELDS) as DraftField[]) {
      const key = DRAFT_FIELDS[field];
      const mark = draft.fields[field];
      const code = mark.code ?? undefined;
      // a field the draft has nothing for, where the user's own value (or a default) stands, is not "to fill in"
      if (mark.state === 'missing' && !(key in written) && current[key] !== '' && code === undefined) {
        continue;
      }
      const warning = code ? draft.warnings?.find((candidate) => candidate.code === code) : undefined;
      marks[key] = {
        state: mark.state,
        ...(code && { code, message: warning?.message, total: warning?.total, currency: warning?.currency }),
      };
      this.draftSnapshot[key] = current[key] as string;
    }
    this.draftMarks.set(marks);
    return true;
  }

  private async confirmReplace(): Promise<boolean> {
    const confirmed = await firstValueFrom(
      this.dialog
        .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
          data: {
            title: this.i18n.t('import.confirm.title'),
            message: this.i18n.t('import.confirm.message'),
            confirmLabel: this.i18n.t('import.confirm.confirm'),
          },
        })
        .afterClosed(),
    );
    return confirmed === true;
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
    const foreign = (expense?.currency ?? EURO) !== EURO;
    const locale = untracked(() => this.i18n.locale());
    return {
      currency: (expense?.currency ?? EURO) as string,
      originalAmount: expense?.original_amount ?? '',
      rate: copying || !expense?.exchange_rate ? '' : locale === 'es' ? expense.exchange_rate.replace('.', ',') : expense.exchange_rate,
      rateDate: copying ? '' : (expense?.exchange_rate_date ?? ''),
      category: expense?.category ?? '',
      providerName: expense?.provider_name ?? '',
      providerTaxId: expense?.provider_tax_id ?? '',
      providerCountry: expense?.provider_country ?? '',
      invoiceNumber: copying ? '' : (expense?.invoice_number ?? ''),
      invoiceType: (expense?.invoice_type ?? 'F1') as InvoiceType,
      description: expense?.description ?? '',
      expenseDate: copying ? todayIso() : (expense?.expense_date ?? ''),
      baseAmount: copying && foreign ? '' : (expense?.base_amount ?? ''),
      ivaRate: expense?.iva_rate ?? '',
      deductiblePercentage: expense?.deductible_percentage ?? '',
      operationType: expense?.operation_type ?? '',
      amortize: false,
      annualAmortization: '',
      amortizationMethod: 'monthly' as AmortizationMethod,
      startDate: '',
    };
  }

  private currencyFields() {
    const value = this.model();
    return this.foreign() ? {
      currency: value.currency as Currency,
      original_amount: decimal(parseDecimalInput(value.originalAmount)),
      exchange_rate: decimal(parseRateInput(value.rate)),
      exchange_rate_date: this.sentRateDate(),
      exchange_rate_source: this.rateTyped() ? 'manual' as const : 'ecb' as const,
    } : {
      base_amount: decimal(parseDecimalInput(value.baseAmount)),
      ...(this.storedForeign() && { currency: EURO }),
    };
  }

  /** Create: the required fields plus whatever optional ones were filled in. */
  private input(): ExpenseInput {
    const form = this.model();
    return {
      category: form.category as ExpenseCategory,
      provider_name: form.providerName.trim(),
      expense_date: form.expenseDate,
      ...this.currencyFields(),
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
      ...this.currencyFields(),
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
