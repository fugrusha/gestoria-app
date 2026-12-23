import { Component, computed, effect, inject, input, linkedSignal, output, signal, untracked } from '@angular/core';
import { disabled, form, FormField, maxLength, required, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { currencyValues, incomeCategoryValues, operationTypeValues, rectificationCodeValues } from '../api/schema';
import { BankAccountsData } from '../bank-accounts/bank-accounts-data';
import { Contact } from '../contacts/contacts-data';
import { ContactPicker } from '../contacts/contact-picker';
import { AccountLabelPipe, groupAccounts } from '../core/accounts';
import { ConfirmDialog, ConfirmDialogData } from '../core/confirm-dialog';
import { formatDate, todayIso } from '../core/dates';
import { errorStatus, ExchangeRates } from '../core/exchange-rates';
import { DYNAMIC_SUBSCRIPT } from '../core/form-field-defaults';
import { countryOptions, vatPrefix } from '../core/countries';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { formatIban } from '../core/iban';
import { CURRENCY_LABELS, OPERATION_LABELS } from '../core/labels';
import {
  compareMoney,
  formatMoney,
  negate,
  parseDecimalInput,
  parsePercentageInput,
  parseRateInput,
  parseSignedInput,
} from '../core/money';
import { moneyProblem, validatePercentage } from '../core/money-validation';
import { OPEN_BLOB } from '../core/open-blob';
import { TranslatePipe } from '../core/translate.pipe';
import { Income, IncomeChanges, IncomeInput, IncomesData } from './incomes-data';
import { legalMention } from './legal-mention';

type OperationType = NonNullable<IncomeInput['operation_type']>;
type IncomeCategory = NonNullable<IncomeInput['category']>;
type Currency = NonNullable<IncomeInput['currency']>;
type RectificationCode = NonNullable<IncomeInput['rectification_code']>;

/** Every field of the form that an issued invoice can no longer change: all but the account (`category`). */
const LOCKED_FIELDS = [
  'currency',
  'originalAmount',
  'rate',
  'rateDate',
  'invoiceNumber',
  'issueDate',
  'clientName',
  'clientTaxId',
  'clientCountry',
  'clientAddress',
  'description',
  'baseAmount',
  'ivaRate',
  'irpfWithholdingRate',
  'operationType',
  'notes',
  'rectificationCode',
  'rectificationReason',
] as const;

/** The account a new income starts with, the backend's default: Prestación de servicios. */
const DEFAULT_CATEGORY: IncomeCategory = '705';

/** The currency of an income without a foreign one; its base amount is typed, not derived. */
const EURO: Currency = 'EUR';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The create / edit form of an income, shown by `IncomeFormPage`. Give it the entity and, to edit, the
 * stored income (or, to copy, `copyOf`); it reports `saved` (with what the backend returned), `cancelled` or
 * `copyRequested` and leaves navigation to the page. The model is built from those inputs, so the page renders it only once the income is loaded.
 */
@Component({
  selector: 'app-income-form',
  imports: [
    AccountLabelPipe,
    ContactPicker,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    TranslatePipe,
  ],
  providers: [DYNAMIC_SUBSCRIPT],
  templateUrl: './income-form.html',
  styleUrl: './income-form.scss',
})
export class IncomeForm {
  readonly entityId = input.required<string>();
  /** Present when editing; absent when creating. */
  readonly income = input<Income>();
  /**
   * The income a new one is copied from. The form is still a create form (`editing` stays false), so the number
   * is suggested and the request is a POST; only the starting values come from this income.
   */
  readonly copyOf = input<Income>();
  /** `copyOf` is the issued invoice to correct: the new income is its factura rectificativa. */
  readonly rectify = input(false);
  /** Asks the page to open the rectificativa of the issued income being edited. */
  readonly rectifyRequested = output<void>();
  /** Asks the page to open a copy of the income being edited. */
  readonly copyRequested = output<void>();

  readonly saved = output<Income>();
  readonly cancelled = output<void>();

  private readonly incomes = inject(IncomesData);
  private readonly bankAccounts = inject(BankAccountsData).list(() => this.entityId());
  private readonly i18n = inject(I18n);
  private readonly dialog = inject(MatDialog);
  private readonly openBlob = inject(OPEN_BLOB);
  private readonly exchangeRates = inject(ExchangeRates);

  protected readonly editing = computed(() => this.income() !== undefined);
  protected readonly currencies = currencyValues;
  protected readonly currencyLabels = CURRENCY_LABELS;
  /** The 9 ingreso accounts under their headings, as the backend lists them. */
  protected readonly categoryGroups = groupAccounts(incomeCategoryValues);
  protected readonly operationTypes = operationTypeValues;
  protected readonly operationLabels = OPERATION_LABELS;
  protected readonly rectificationCodes = rectificationCodeValues;

  /** The invoice being corrected on the create page. */
  private readonly rectifiedSource = computed(() => (this.rectify() ? this.copyOf() : undefined));
  /** A rectificativa, being made or edited: it says why, and its amounts may be negative. */
  protected readonly rectifying = computed(() => this.rectify() || !!this.income()?.rectifies_id);
  private readonly rectifiedStored = inject(IncomesData).item(
    () => this.entityId(),
    () => this.income()?.rectifies_id ?? undefined,
  );
  protected readonly rectifiedNumber = computed(
    () =>
      this.rectifiedSource()?.invoice_number ??
      (this.rectifiedStored.hasValue() ? this.rectifiedStored.value().invoice_number : ''),
  );

  /** Countries in the current language, EU members apart from the rest. */
  private readonly countries = computed(() => countryOptions(this.i18n.locale()));
  protected readonly euCountries = computed(() => this.countries().filter((country) => country.eu));
  protected readonly otherCountries = computed(() => this.countries().filter((country) => !country.eu));

  // The model holds what the user typed; money and percentages stay text until they are sent.
  private readonly baseline = computed(() => this.initial());
  private readonly model = linkedSignal(() => this.baseline());
  protected readonly incomeForm = form(this.model, (path) => {
    // An issued invoice is what the client holds: only the account, which is not printed on it, can still change.
    for (const field of LOCKED_FIELDS) {
      disabled(path[field], () => this.locked());
    }
    disabled(path.currency, () => this.rectifying());
    required(path.rectificationCode, { message: 'incomes.error.rectificationCode', when: () => this.rectifying() });
    required(path.rectificationReason, { message: 'incomes.error.rectificationReason', when: () => this.rectifying() });
    maxLength(path.rectificationReason, 500, { message: 'incomes.error.rectificationReason' });
    required(path.invoiceNumber, { message: 'incomes.error.invoiceNumber' });
    required(path.issueDate, { message: 'field.error.date' });
    required(path.clientName, { message: 'incomes.error.client' });
    // A euro income types its base amount; a foreign one types the original amount, the rate and the rate date
    // instead, and the base is derived. Each rule applies only to the fields the chosen currency shows.
    required(path.baseAmount, { message: 'field.error.baseAmount', when: () => !this.foreign() });
    validate(path.baseAmount, ({ value }) => (this.foreign() ? undefined : moneyProblem(value(), false, this.rectifying())));
    required(path.originalAmount, { message: 'currency.error.originalAmount', when: () => this.foreign() });
    validate(path.originalAmount, ({ value }) =>
      this.foreign() ? moneyProblem(value(), !this.rectifying(), this.rectifying()) : undefined,
    );
    required(path.rate, { message: 'currency.error.rate', when: () => this.foreign() });
    validate(path.rate, ({ value }) =>
      this.foreign() && value().trim() !== '' && parseRateInput(value()) === undefined
        ? { kind: 'rate', message: 'validation.rate' }
        : undefined,
    );
    required(path.rateDate, { message: 'field.error.date', when: () => this.foreign() });
    // Left empty when creating, the backend's defaults apply; when editing they are always sent.
    required(path.ivaRate, { message: 'field.error.ivaRate', when: () => this.editing() });
    validatePercentage(path.ivaRate);
    required(path.irpfWithholdingRate, { message: 'incomes.error.irpf', when: () => this.editing() });
    validatePercentage(path.irpfWithholdingRate);
    required(path.operationType, { message: 'field.error.operationType', when: () => this.editing() });
  });

  /** Whether the chosen currency is a foreign one: the income then has an original amount and a rate. */
  protected readonly foreign = computed(() => this.model().currency !== EURO);
  protected readonly currencyCode = computed(() => this.model().currency);
  /** The income being edited was saved in a foreign currency, so its stored rate stands until the user changes it. */
  private readonly storedForeign = computed(() => ((this.income() ?? this.rectifiedSource())?.currency ?? EURO) !== EURO);

  /** The VAT prefix to hint at while an EU country other than Spain is chosen. */
  protected readonly taxIdPrefix = computed(() => vatPrefix(this.model().clientCountry || undefined));

  /** Whether the form differs from the saved income; the PDF and the issued stamp both work on what is saved. */
  protected readonly unsaved = computed(() => {
    const now = this.model();
    const saved = this.baseline();
    const paymentChanged = this.editing() && this.paymentIban() !== (this.income()?.payment_iban ?? '');
    return paymentChanged || (Object.keys(saved) as (keyof typeof saved)[]).some((field) => now[field] !== saved[field]);
  });

  /** A contact was picked on this page. Picking fills the fields from code, which `dirty()` does not see. */
  private readonly contactPicked = signal(false);

  /** A payment account was picked on this page; the field is outside the Signal Form, so `dirty()` does not see it. */
  private readonly paymentPicked = signal(false);

  /**
   * Whether leaving would lose something the user did: a field they changed, a contact or a payment account they
   * picked. Values the form filled in itself (the number suggestion, the category, a legal mention, the single
   * account preselected on a new income) do not count.
   */
  readonly hasChanges = computed(() => this.incomeForm().dirty() || this.contactPicked() || this.paymentPicked());

  /**
   * The rate was typed (or is a stored manual one), so a lookup must not overwrite it and the source is manual.
   * Typing sets `dirty()`; what the form fills in itself does not.
   */
  protected readonly rateTyped = computed(
    () => this.incomeForm.rate().dirty() || (this.income() ?? this.rectifiedSource())?.exchange_rate_source === 'manual',
  );

  /**
   * The rate is looked up for a foreign currency while it has not been typed. An income opened for editing keeps
   * its stored rate: nothing is looked up until the user changes the currency or the rate date. A new income and a
   * copy look it up at once, a copy for today's date because its rate is not carried over.
   */
  private readonly lookupAsked = computed(
    () =>
      this.foreign() &&
      !this.rateTyped() &&
      ISO_DATE.test(this.model().rateDate) &&
      (!this.storedForeign() || this.incomeForm.currency().dirty() || this.incomeForm.rateDate().dirty()),
  );
  // Two primitives, not one object: the resource asks again whenever its request changes by identity, and an object
  // rebuilt on every keystroke would repeat the lookup.
  private readonly lookupCurrency = computed(() => (this.lookupAsked() ? this.model().currency : undefined));
  private readonly lookupDate = computed(() => (this.lookupAsked() ? this.model().rateDate : undefined));
  private readonly lookup = this.exchangeRates.lookup(this.lookupCurrency, this.lookupDate);

  /** What the ECB answered for the current key; undefined while loading, failed or not asked. */
  private readonly answer = computed(() => (this.lookupAsked() && this.lookup.hasValue() ? this.lookup.value() : undefined));

  /** A day with no rate of its own (a weekend, a TARGET holiday) uses the previous working day's; say so. */
  protected readonly previousDay = computed(() => {
    const answer = this.answer();
    return answer !== undefined && answer.rate_date !== answer.requested_date
      ? { date: formatDate(answer.requested_date), observed: formatDate(answer.rate_date) }
      : undefined;
  });

  /** Why no rate was filled in, as a translation key: nothing published for the date (404) or the ECB unreachable. */
  protected readonly lookupFailure = computed(() => {
    if (!this.lookupAsked() || this.lookup.status() !== 'error') {
      return undefined;
    }
    return errorStatus(this.lookup.error()) === 404 ? 'currency.rate.error.notFound' : 'currency.rate.error.unavailable';
  });

  /** Where the sent rate comes from: the ECB's, unless the user typed it. */
  private readonly rateSource = computed<'ecb' | 'manual'>(() => (this.rateTyped() ? 'manual' : 'ecb'));

  /** The date the stored rate is from: the observation the ECB answered, else the date typed. */
  private readonly sentRateDate = computed(() => this.answer()?.rate_date ?? this.model().rateDate);

  /** What the backend converts: only a valid amount with a valid rate is ever asked about. */
  private readonly conversionAmount = computed(() => {
    const amount = this.parseAmount(this.model().originalAmount);
    return this.foreign() && parseRateInput(this.model().rate) !== undefined ? amount : undefined;
  });
  private readonly conversionRate = computed(() => (this.conversionAmount() === undefined ? undefined : parseRateInput(this.model().rate)));
  private readonly conversion = this.exchangeRates.convert(this.conversionAmount, this.conversionRate);

  /** The euro base as the backend converted it (the browser never divides money), or '' while there is none. */
  protected readonly euroBase = computed(() =>
    this.conversionAmount() !== undefined && this.conversion.hasValue()
      ? formatMoney(this.conversion.value().base_amount, this.i18n.locale(), true)
      : '',
  );

  protected readonly error = signal('');
  protected readonly submitting = signal(false);
  protected readonly pdfBusy = signal(false);
  protected readonly issuing = signal(false);

  /** When the income was marked as issued (an ISO timestamp), or null. Set once, never cleared. */
  protected readonly issuedAt = linkedSignal<string | null>(() => this.income()?.issued_at ?? null);
  protected readonly locked = computed(() => this.issuedAt() !== null);
  protected readonly issuedDate = computed(() => formatDate(this.issuedAt() ?? ''));

  /** The mention last suggested for the notes; a new one replaces the notes only while they still equal it. */
  private lastMention: string | undefined;
  private suggestionRequest = 0;

  /** The year the invoice number is suggested for: the issue date's, or the current one until a date is chosen. */
  private readonly numberYear = computed(
    () => /^(\d{4})-\d{2}-\d{2}$/.exec(this.model().issueDate)?.[1] ?? String(new Date().getFullYear()),
  );

  constructor() {
    effect(() => {
      const year = this.numberYear();
      // an income being edited keeps its stored number
      if (!this.editing()) {
        untracked(() => void this.suggestNumber(year));
      }
    });
    effect(() => {
      const { operationType, clientCountry, clientTaxId } = this.model();
      const next = legalMention(operationType, clientCountry, clientTaxId);
      untracked(() => this.suggestMention(next));
    });
    // The rate date follows the issue date until the user edits it. A stored foreign income keeps its own.
    effect(() => {
      const { issueDate } = this.model();
      const follows = this.foreign() && !this.storedForeign() && !this.incomeForm.rateDate().dirty();
      if (follows) {
        untracked(() => this.model.update((form) => (form.rateDate === issueDate ? form : { ...form, rateDate: issueDate })));
      }
    });
    // The rate of the lookup fills the field; until it answers, or when it fails, the field is empty and editable
    // (a rate of another date must not linger). A typed rate has no key, so it is never touched.
    effect(() => {
      const asked = this.lookupAsked();
      const rate = this.answer()?.rate;
      untracked(() => {
        if (asked) {
          this.fillRate(rate === undefined ? '' : this.localiseRate(rate));
        }
      });
    });
  }

  /** Filled from code, so the field stays pristine: only what the user types counts as a change. */
  private fillRate(text: string): void {
    this.model.update((form) => (form.rate === text ? form : { ...form, rate: text }));
  }

  /** The rate as the language writes it: a comma in Spanish. The backend accepts either when it is sent back. */
  private localiseRate(rate: string): string {
    return this.i18n.locale() === 'es' ? rate.replace('.', ',') : rate;
  }

  /**
   * The contact picked when creating, or the one the copied income pointed at; the income keeps its own copy of
   * the values and only points back. A contact deleted since leaves the source with no link, so none is sent.
   */
  private readonly contactId = linkedSignal<string | undefined>(() => this.copyOf()?.contact_id ?? undefined);

  /** The entity's accounts, none while loading or after a failure (the form still saves then). */
  private readonly accounts = computed(() => (this.bankAccounts.hasValue() ? this.bankAccounts.value() : []));

  /** Only said once the accounts have loaded and there are none, so loading is never reported as "no accounts". */
  protected readonly noAccounts = computed(() => this.bankAccounts.status() === 'resolved' && this.accounts().length === 0);

  /**
   * The IBAN the income asks to be paid into, kept apart from the Signal Form model like `contactId`. Seeded from the
   * income being edited or the one being copied, `''` meaning "no payment details" on purpose; `undefined` means the
   * user has not chosen on a new income, where a single account is preselected instead.
   */
  private readonly paymentChoice = linkedSignal<string | undefined>(() => {
    const source = this.income() ?? this.copyOf();
    return source === undefined ? undefined : (source.payment_iban ?? '');
  });

  /** The chosen IBAN, or `''` for none. */
  protected readonly paymentIban = computed(() => {
    const choice = this.paymentChoice();
    if (choice !== undefined) {
      return choice;
    }
    const accounts = this.accounts();
    return accounts.length === 1 ? accounts[0].iban : '';
  });

  /** The accounts, plus the chosen IBAN as its own option when it is no account's (deleted or changed since). */
  protected readonly paymentOptions = computed(() => {
    const options = this.accounts().map((account) => ({
      iban: account.iban,
      text: account.label ? `${account.label} · ${formatIban(account.iban)}` : formatIban(account.iban),
    }));
    const chosen = this.paymentIban();
    if (chosen !== '' && !options.some((option) => option.iban === chosen)) {
      options.push({ iban: chosen, text: formatIban(chosen) });
    }
    return options;
  });

  protected choosePayment(iban: string): void {
    this.paymentChoice.set(iban);
    this.paymentPicked.set(true);
  }

  protected pick(contact: Contact): void {
    this.contactId.set(contact.id);
    this.contactPicked.set(true);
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
        const income = this.income();
        const saved = income
          ? await this.incomes.update(this.entityId(), income.id, this.changes())
          : await this.incomes.create(this.entityId(), this.input());
        this.saved.emit(saved);
      } catch (failure) {
        // stay on the page with the user's input intact
        this.error.set(httpErrorMessage(failure, this.i18n.t, { 409: 'incomes.error.duplicateNumber' }));
      } finally {
        this.submitting.set(false);
      }
    });
  }

  protected cancel(): void {
    this.cancelled.emit();
  }

  protected startRectification(): void {
    this.rectifyRequested.emit();
  }

  private parseAmount(text: string): string | undefined {
    return this.rectifying() ? parseSignedInput(text) : parseDecimalInput(text);
  }

  protected copy(): void {
    this.copyRequested.emit();
  }

  /** The PDF is made by the backend from the saved income; fetched here so the bearer token goes along. */
  protected async openPdf(): Promise<void> {
    const income = this.income();
    if (!income) {
      return;
    }
    this.error.set('');
    this.pdfBusy.set(true);
    try {
      const pdf = await this.incomes.pdf(this.entityId(), income.id);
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
    const income = this.income();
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
      const issued = await this.incomes.issue(this.entityId(), income.id);
      this.issuedAt.set(issued.issued_at ?? null);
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
      const number = await this.incomes.nextNumber(this.entityId(), `${year}-01-01`, this.rectify());
      if (request === this.suggestionRequest && !this.incomeForm.invoiceNumber().dirty()) {
        this.model.update((form) => ({ ...form, invoiceNumber: number }));
      }
    } catch {
      // the field stays as it is, editable; the user can type a number
    }
  }

  /** A new suggestion replaces the notes only while they are empty or still the previous suggestion. */
  private suggestMention(next: string): void {
    // the first run starts from the mention the stored values would have had, so an income opened for editing keeps its notes
    this.lastMention ??= legalMention(this.baseline().operationType, this.baseline().clientCountry, this.baseline().clientTaxId);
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
    // An income being edited starts from itself. A copy starts from its source, except for the invoice number
    // (the next one is suggested) and the issue date (today); `issued_at` is never part of the form.
    const income = this.income() ?? this.copyOf();
    const copying = this.income() === undefined && this.copyOf() !== undefined;
    // A rectificativa starts as the full cancellation of its invoice, at that invoice's rate, not today's.
    const rectifies = copying && this.rectify();
    const freshRate = copying && !rectifies;
    const amount = (stored: string) => (rectifies ? negate(stored) : stored);
    const foreign = (income?.currency ?? EURO) !== EURO;
    // read untracked: a language change must not rebuild the model and lose what the user typed
    const locale = untracked(() => this.i18n.locale());
    return {
      currency: (income?.currency ?? EURO) as string,
      // A copy keeps the currency and the original amount but not the rate or its date: the rate is looked up again
      // for today. Its euro base is not carried either, as it was converted at the old rate.
      originalAmount: income?.original_amount ? amount(income.original_amount) : '',
      rate: freshRate || !income?.exchange_rate ? '' : locale === 'es' ? income.exchange_rate.replace('.', ',') : income.exchange_rate,
      rateDate: freshRate ? '' : (income?.exchange_rate_date ?? ''),
      invoiceNumber: copying ? '' : (income?.invoice_number ?? ''),
      issueDate: copying ? todayIso() : (income?.issue_date ?? ''),
      clientName: income?.client_name ?? '',
      clientTaxId: income?.client_tax_id ?? '',
      clientCountry: income?.client_country ?? '',
      clientAddress: income?.client_address ?? '',
      description: income?.description ?? '',
      baseAmount: (copying && foreign) || !income ? '' : amount(income.base_amount),
      rectificationCode: copying ? '' : (income?.rectification_code ?? ''),
      rectificationReason: copying ? '' : (income?.rectification_reason ?? ''),
      ivaRate: income?.iva_rate ?? '',
      irpfWithholdingRate: income?.irpf_withholding_rate ?? '',
      operationType: income?.operation_type ?? '',
      category: income?.category ?? DEFAULT_CATEGORY,
      notes: income?.notes ?? '',
    };
  }

  /** The five fields of a foreign-currency income. The rate date is the observation the rate comes from. */
  private foreignFields() {
    const form = this.model();
    return {
      currency: form.currency as Currency,
      original_amount: decimal(this.parseAmount(form.originalAmount)),
      exchange_rate: decimal(parseRateInput(form.rate)),
      exchange_rate_date: this.sentRateDate(),
      exchange_rate_source: this.rateSource(),
    };
  }

  /** Create: the required fields plus whatever optional ones were filled in. */
  private input(): IncomeInput {
    const form = this.model();
    return {
      invoice_number: form.invoiceNumber.trim(),
      issue_date: form.issueDate,
      client_name: form.clientName.trim(),
      // A euro income sends its base amount as before; a foreign one sends the original amount and the rate, never a base.
      ...(this.foreign() ? this.foreignFields() : { base_amount: decimal(this.parseAmount(form.baseAmount)) }),
      ...(this.rectifiedSource() && {
        rectifies_id: this.rectifiedSource()!.id,
        rectification_code: form.rectificationCode as RectificationCode,
        rectification_reason: form.rectificationReason.trim(),
      }),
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
      ...(this.paymentIban() && { payment_iban: this.paymentIban() }),
    };
  }

  /** Edit: every field, with emptied optional text sent as null so it is cleared. */
  private changes(): IncomeChanges {
    const form = this.model();
    // Anything else of an issued invoice is refused by the backend.
    if (this.locked()) {
      return { category: form.category as IncomeCategory };
    }
    return {
      ...(this.rectifying() && {
        rectification_code: form.rectificationCode as RectificationCode,
        rectification_reason: form.rectificationReason.trim(),
      }),
      invoice_number: form.invoiceNumber.trim(),
      issue_date: form.issueDate,
      client_name: form.clientName.trim(),
      client_tax_id: form.clientTaxId.trim() || null,
      client_country: form.clientCountry || null,
      client_address: form.clientAddress.trim() || null,
      description: form.description.trim() || null,
      // Back to euro from a foreign currency says so; otherwise a euro income is patched as before.
      ...(this.foreign()
        ? this.foreignFields()
        : { base_amount: decimal(this.parseAmount(form.baseAmount)), ...(this.storedForeign() && { currency: EURO }) }),
      iva_rate: decimal(parsePercentageInput(form.ivaRate)),
      irpf_withholding_rate: decimal(parsePercentageInput(form.irpfWithholdingRate)),
      operation_type: form.operationType as OperationType,
      category: form.category as IncomeCategory,
      notes: form.notes.trim() || null,
      payment_iban: this.paymentIban() || null,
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
