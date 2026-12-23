import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader, manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatAutocompleteHarness } from '@angular/material/autocomplete/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatTooltipHarness } from '@angular/material/tooltip/testing';
import { provideRouter } from '@angular/router';
import { type Mock, vi } from 'vitest';
import { IncomeForm } from './income-form';
import { Income } from './incomes-data';
import { legalMention } from './legal-mention';
import { BankAccount } from '../bank-accounts/bank-accounts-data';
import { Contact } from '../contacts/contacts-data';
import { authInterceptor } from '../core/auth-interceptor';
import { OPEN_BLOB } from '../core/open-blob';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';

// The specs read the English copy; Spanish, the default, is covered where it matters. The date is pinned
// so "the current year" (the year the invoice number is suggested for) does not depend on when they run.
beforeEach(() => {
  localStorage.setItem(LOCALE_KEY, 'en');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
});
afterEach(() => vi.useRealTimers());

const saved: Income = {
  id: 'i1',
  entity_id: 'e1',
  invoice_number: '2026-001',
  issue_date: '2026-03-31',
  client_name: 'Acme SL',
  client_tax_id: 'B12345678',
  description: 'March retainer',
  base_amount: '1000.00',
  iva_rate: '21.00',
  irpf_withholding_rate: '15.00',
  operation_type: 'taxable',
  category: '705',
  iva_amount: '210.00',
  irpf_withholding_amount: '150.00',
  total_amount: '1060.00',
};

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

/** What the page hands the form: the entity and, to edit, the stored income. */
interface FormInputs {
  entityId: string;
  income?: Income;
  /** The income a new one is copied from; the form is still a create form. */
  copyOf?: Income;
  /** With `copyOf`: make its rectificativa. */
  rectify?: boolean;
}

describe('IncomeForm', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<IncomeForm>;
  let loader: HarnessLoader;
  let saved$: Mock<(income: Income) => void>;
  let cancelled: Mock<() => void>;
  let openBlob: Mock<(blob: Blob) => boolean>;
  let firstSuggestionDate: string | null;

  const NEXT_NUMBER = (request: { url: string }) => request.url === '/api/v1/entities/e1/incomes/next-number';

  /**
   * Shows the form. Every form asks for the entity's bank accounts (the payment field; `accounts` null fails the
   * request); a create form also asks for the contacts (the picker) and for the suggested invoice number,
   * `suggestion` answering the latter and null failing it, so the field stays empty.
   */
  async function open(
    data: FormInputs,
    contacts: Contact[] = [],
    suggestion: string | null = null,
    accounts: BankAccount[] | null | 'pending' = [],
    /** Answers the requests a foreign-currency form makes as it opens, before `whenStable()` waits for them. */
    afterAccounts: () => void | Promise<void> = () => undefined,
  ): Promise<void> {
    saved$ = vi.fn<(income: Income) => void>();
    cancelled = vi.fn<() => void>();
    openBlob = vi.fn<(blob: Blob) => boolean>().mockReturnValue(true);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
        { provide: OPEN_BLOB, useValue: openBlob },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(TokenStore).set('tok');
    fixture = TestBed.createComponent(IncomeForm);
    fixture.componentRef.setInput('entityId', data.entityId);
    if (data.income) {
      fixture.componentRef.setInput('income', data.income);
    }
    if (data.copyOf) {
      fixture.componentRef.setInput('copyOf', data.copyOf);
    }
    if (data.rectify) {
      fixture.componentRef.setInput('rectify', true);
    }
    fixture.componentInstance.saved.subscribe(saved$);
    fixture.componentInstance.cancelled.subscribe(cancelled);
    loader = TestbedHarnessEnvironment.loader(fixture);
    // not whenStable() yet: it waits for pending HTTP, and the requests of the form are flushed here
    await settle();
    if (!data.income) {
      // a rectificativa keeps the original's client, so it has no contact picker
      if (!data.rectify) {
        backend.expectOne('/api/v1/entities/e1/contacts').flush(contacts);
      }
      answerNextNumber(suggestion);
    }
    if (accounts === 'pending') {
      // left unanswered, for a spec about accounts that arrive late; whenStable() would wait for it forever
      await settle();
      return;
    }
    answerAccounts(accounts);
    await afterAccounts();
    await fixture.whenStable();
  }

  /** Answers the pending request for the entity's bank accounts: with the list, or with a failure when null. */
  function answerAccounts(accounts: BankAccount[] | null): void {
    const request = backend.expectOne('/api/v1/entities/e1/bank-accounts');
    if (accounts === null) {
      request.flush(null, { status: 500, statusText: 'Server Error' });
    } else {
      request.flush(accounts);
    }
  }

  /** Answers the pending next-number request: with the suggestion, or with a failure when null. */
  function answerNextNumber(suggestion: string | null): void {
    const request = backend.expectOne(NEXT_NUMBER);
    firstSuggestionDate = request.request.params.get('issue_date');
    if (suggestion === null) {
      request.flush(null, { status: 500, statusText: 'Server Error' });
    } else {
      request.flush({ invoice_number: suggestion });
    }
  }

  const formField = (label: RegExp) => loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
  const input = async (label: RegExp) => (await (await formField(label)).getControl()) as MatInputHarness;
  const select = async (label: RegExp) => (await (await formField(label)).getControl()) as MatSelectHarness;
  const button = (text: string) => loader.getHarness(MatButtonHarness.with({ text }));
  /** The PDF button also holds its icon's ligature text, so it is found by the end of its text. */
  const pdfButton = (text = /Open PDF$/) => loader.getHarness(MatButtonHarness.with({ text }));

  /** Sets a text field to `text`, line breaks included: the harness types key by key and cannot press Enter in a textarea. */
  async function typeText(label: RegExp, text: string): Promise<void> {
    const host = await (await input(label)).host();
    await host.setInputValue(text);
    await host.dispatchEvent('input');
  }

  const choose = async (label: RegExp, option: string) => {
    const field = await select(label);
    await field.open();
    await field.clickOptions({ text: option });
  };

  async function fillRequired(base = '1000.00'): Promise<void> {
    await (await input(/^Invoice number/)).setValue('2026-001');
    await (await input(/^Date/)).setValue('2026-03-31');
    await (await input(/^Client$/)).setValue('Acme SL');
    await (await input(/^Base amount/)).setValue(base);
  }

  async function save(label = 'Save'): Promise<void> {
    await (await button(label)).click();
    await settle();
  }

  afterEach(() => backend.verify());

  describe('creating', () => {
    beforeEach(() => open({ entityId: 'e1' }));

    it('requires invoice number, date, client and base amount and sends nothing otherwise', async () => {
      await save();

      for (const [label, message] of [
        [/^Invoice number/, 'Invoice number is required'],
        [/^Date/, 'Date is required'],
        [/^Client$/, 'Client is required'],
        [/^Base amount/, 'Base amount is required'],
      ] as const) {
        expect(await (await formField(label)).getTextErrors()).toEqual([message]);
      }
      backend.expectNone(() => true);
      expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
    });

    it('creates with only the required fields and the preselected category, so the backend supplies the other defaults', async () => {
      await fillRequired();
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body).toEqual({
        invoice_number: '2026-001',
        issue_date: '2026-03-31',
        client_name: 'Acme SL',
        base_amount: '1000.00',
        category: '705',
      });
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
      expect(saved$).toHaveBeenCalledWith(saved);
    });

    it('labels the rates with the backend defaults', async () => {
      expect(await (await formField(/^IVA rate/)).getTextHints()).toEqual(['Leave empty for 21%.']);
      expect(await (await formField(/^IRPF withholding/)).getTextHints()).toEqual(['Leave empty for 15%.']);
    });

    it('sends every field the user set, with money and percentages as strings', async () => {
      await fillRequired('1234.50');
      await (await input(/^Client tax id/)).setValue('B12345678');
      await (await input(/^Description/)).setValue('March retainer');
      await (await input(/^IVA rate/)).setValue('10');
      await (await input(/^IRPF withholding/)).setValue('7');
      const operation = await select(/^Operation type/);
      await operation.open();
      await operation.clickOptions({ text: 'Exempt' });
      await choose(/^Category/, '7098. Other provision of services');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body).toEqual({
        invoice_number: '2026-001',
        issue_date: '2026-03-31',
        client_name: 'Acme SL',
        client_tax_id: 'B12345678',
        description: 'March retainer',
        base_amount: '1234.50',
        category: '7098',
        iva_rate: '10',
        irpf_withholding_rate: '7',
        operation_type: 'exempt',
        notes: 'VAT-exempt transaction.', // suggested for an exempt operation, sent like any notes
      });
      expect(typeof req.request.body.base_amount).toBe('string');
      expect(typeof req.request.body.irpf_withholding_rate).toBe('string');
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('accepts a comma as the decimal separator and sends the dot form with its digits unchanged', async () => {
      await fillRequired('1234,5');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body.base_amount).toBe('1234.5');
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('rejects an amount that is not a number and sends nothing', async () => {
      await fillRequired('abc');
      await save();

      expect(await (await formField(/^Base amount/)).getTextErrors()).toEqual(['Enter an amount like 1234.50']);
      backend.expectNone(() => true);
    });

    it('rejects a withholding or IVA percentage above 100', async () => {
      await fillRequired();
      await (await input(/^IRPF withholding/)).setValue('150');
      await (await input(/^IVA rate/)).setValue('101');
      await save();

      expect(await (await formField(/^IRPF withholding/)).getTextErrors()).toEqual(['Enter a percentage from 0 to 100']);
      expect(await (await formField(/^IVA rate/)).getTextErrors()).toEqual(['Enter a percentage from 0 to 100']);
      backend.expectNone(() => true);
    });

    it('stays open with the input intact and shows the rejection when the backend answers 422', async () => {
      await fillRequired('1000.00');
      await save();

      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' })
        .flush({ detail: [{ loc: ['body', 'base_amount'], msg: 'Input should be a valid decimal' }] }, { status: 422, statusText: 'Unprocessable' });
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('base_amount: Input should be a valid decimal');
      expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
      expect(await (await input(/^Client$/)).getValue()).toBe('Acme SL');
      expect(await (await input(/^Base amount/)).getValue()).toBe('1000.00');
    });

    it("offers exactly the backend's operation types, plus the default when creating", async () => {
      const operation = await select(/^Operation type/);
      await operation.open();
      expect(await Promise.all((await operation.getOptions()).map((o) => o.getText()))).toEqual([
        'Default (taxable)',
        'Taxable',
        'Exempt',
        'Non-subject',
        'Reverse charge (inversión del sujeto pasivo)',
      ]);
    });

    it('cancels without sending anything', async () => {
      await fillRequired();
      await (await button('Cancel')).click();

      backend.expectNone(() => true);
      expect(cancelled).toHaveBeenCalledTimes(1);
      expect(saved$).not.toHaveBeenCalled();
    });
  });

  describe('editing', () => {
    beforeEach(() => open({ entityId: 'e1', income: saved }));

    it('shows the stored values, including both rates', async () => {
      expect(await (await input(/^Invoice number/)).getValue()).toBe('2026-001');
      expect(await (await input(/^Date/)).getValue()).toBe('2026-03-31');
      expect(await (await input(/^Client$/)).getValue()).toBe('Acme SL');
      expect(await (await input(/^Client tax id/)).getValue()).toBe('B12345678');
      expect(await (await input(/^Description/)).getValue()).toBe('March retainer');
      expect(await (await input(/^Base amount/)).getValue()).toBe('1000.00');
      expect(await (await input(/^IVA rate/)).getValue()).toBe('21.00');
      expect(await (await input(/^IRPF withholding/)).getValue()).toBe('15.00');
      expect(await (await select(/^Operation type/)).getValueText()).toBe('Taxable');
    });

    it('patches the income under its entity with every field and the changed amount', async () => {
      await (await input(/^Base amount/)).setValue('99.90');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
      expect(req.request.body).toEqual({
        invoice_number: '2026-001',
        issue_date: '2026-03-31',
        client_name: 'Acme SL',
        client_tax_id: 'B12345678',
        client_country: null,
        client_address: null,
        description: 'March retainer',
        base_amount: '99.90',
        iva_rate: '21.00',
        irpf_withholding_rate: '15.00',
        operation_type: 'taxable',
        category: '705',
        notes: null,
        payment_iban: null,
      });
      const updated = { ...saved, base_amount: '99.90' };
      req.flush(updated);
      await settle();
      expect(saved$).toHaveBeenCalledWith(updated);
    });

    it('sends emptied tax id and description as null so they are cleared', async () => {
      await (await input(/^Client tax id/)).setValue('');
      await (await input(/^Description/)).setValue('');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
      expect(req.request.body.client_tax_id).toBeNull();
      expect(req.request.body.description).toBeNull();
      req.flush({ ...saved, client_tax_id: null, description: null });
      await settle();
    });

    it('does not offer a "default" operation type and requires the rates when editing', async () => {
      await (await input(/^IRPF withholding/)).setValue('');
      await save();

      expect(await (await formField(/^IRPF withholding/)).getTextErrors()).toEqual(['Withholding rate is required']);
      backend.expectNone(() => true);
      const operation = await select(/^Operation type/);
      await operation.open();
      expect(await Promise.all((await operation.getOptions()).map((o) => o.getText()))).not.toContain('Default (taxable)');
    });

    it('leaves the income unchanged when cancelled', async () => {
      await (await input(/^Base amount/)).setValue('5');
      await (await button('Cancel')).click();

      backend.expectNone(() => true);
      expect(cancelled).toHaveBeenCalledTimes(1);
      expect(saved$).not.toHaveBeenCalled();
    });
  });

  describe('category', () => {
    it('lists exactly the 9 ingreso accounts under their headings, with 705 preselected', async () => {
      await open({ entityId: 'e1' });
      const category = await select(/^Category/);

      expect(await category.getValueText()).toBe('705. Provision of services');
      await category.open();
      const groups = await category.getOptionGroups();
      expect(await Promise.all(groups.map((g) => g.getLabelText()))).toEqual([
        '70. Sale of goods or services',
        '74. Subsidies',
        '75. Other operating income',
        '76. Financial income',
      ]);
      expect(await Promise.all(groups.map(async (g) => (await g.getOptions()).length))).toEqual([4, 3, 1, 1]);
      expect(await Promise.all((await category.getOptions()).map((o) => o.getText()))).toEqual([
        '700. Sale of goods',
        '705. Provision of services',
        '7098. Other provision of services',
        '7099. Other sales of goods',
        '740. Operating subsidies',
        '746. Capital subsidies',
        '747. Other subsidies',
        '752. Rental income',
        '769. Financial income',
      ]);
    });

    it('sends the account the user chose', async () => {
      await open({ entityId: 'e1' });
      await fillRequired();
      await choose(/^Category/, '740. Operating subsidies');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body.category).toBe('740');
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('shows the stored account when editing and saves a changed one', async () => {
      await open({ entityId: 'e1', income: { ...saved, category: '740' } });
      expect(await (await select(/^Category/)).getValueText()).toBe('740. Operating subsidies');

      await choose(/^Category/, '752. Rental income');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
      expect(req.request.body.category).toBe('752');
      req.flush(saved, { status: 200, statusText: 'OK' });
      await settle();
    });

    it('words the headings and the accounts in Spanish', async () => {
      localStorage.removeItem(LOCALE_KEY);
      await open({ entityId: 'e1' });
      const category = await select(/^Categoría/);

      expect(await category.getValueText()).toBe('705. Prestación de servicios');
      await category.open();
      const groups = await category.getOptionGroups();
      expect(await Promise.all(groups.map((g) => g.getLabelText()))).toEqual([
        '70. Venta de mercaderías o servicios',
        '74. Subvenciones',
        '75. Otros ingresos de gestión',
        '76. Ingresos financieros',
      ]);
      expect(await Promise.all((await category.getOptions()).map((o) => o.getText()))).toContain('7098. Otras prestaciones de servicios');
    });
  });

  describe('client country', () => {
    const country = (label = /^Client country/) => select(label);
    const choose = async (name: string) => {
      const field = await country();
      await field.open();
      await field.clickOptions({ text: name });
    };

    describe('creating', () => {
      beforeEach(() => open({ entityId: 'e1' }));

      it('sends the chosen country with the tax id', async () => {
        await fillRequired();
        await choose('Germany');
        await (await input(/^Client tax id/)).setValue('DE123456789');
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
        expect(req.request.body.client_country).toBe('DE');
        expect(req.request.body.client_tax_id).toBe('DE123456789');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('sends no country when it is left empty', async () => {
        await fillRequired();
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
        expect('client_country' in req.request.body).toBe(false);
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('lists the EU member states first, then the other countries, by name, with an empty choice', async () => {
        const field = await country();
        await field.open();

        const groups = await field.getOptionGroups();
        expect(await Promise.all(groups.map((group) => group.getLabelText()))).toEqual(['European Union', 'Other countries']);
        const eu = await Promise.all((await groups[0].getOptions()).map((option) => option.getText()));
        const rest = await Promise.all((await groups[1].getOptions()).map((option) => option.getText()));
        expect(eu.length).toBe(27);
        expect(eu).toContain('Germany');
        expect(eu).toContain('Spain');
        expect(eu).not.toContain('United States');
        expect(rest).toContain('United States');
        expect(rest).not.toContain('Germany');
        // the empty choice comes first, then every country
        const all = await field.getOptions();
        expect(all.length).toBe(250);
        expect(await all[0].getText()).toBe('No country');
      });

      it('hints at the VAT prefix of an EU country other than Spain, using EL for Greece', async () => {
        const hints = async () => (await formField(/^Client tax id/)).getTextHints();
        expect(await hints()).toEqual([]);

        await choose('Germany');
        expect(await hints()).toEqual(['Starts with DE']);

        await choose('Greece');
        expect(await hints()).toEqual(['Starts with EL']);

        await choose('Spain');
        expect(await hints()).toEqual([]);

        await choose('United States');
        expect(await hints()).toEqual([]);
      });

      it('stays open with the input intact and shows the rejection when the prefix does not match', async () => {
        await fillRequired();
        await choose('Germany');
        await (await input(/^Client tax id/)).setValue('FR12345678901');
        await save();

        backend
          .expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' })
          .flush(
            { detail: [{ loc: ['body'], msg: 'Value error, client_tax_id must start with the VAT prefix of client_country' }] },
            { status: 422, statusText: 'Unprocessable' },
          );
        await settle();
        await fixture.whenStable();

        expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('VAT prefix');
        expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
        expect(await (await country()).getValueText()).toBe('Germany');
        expect(await (await input(/^Client tax id/)).getValue()).toBe('FR12345678901');
      });
    });

    describe('editing', () => {
      const withCountry = { ...saved, client_country: 'FR', client_tax_id: 'FR12345678901' };
      beforeEach(() => open({ entityId: 'e1', income: withCountry }));

      it('shows the stored country and its prefix hint', async () => {
        expect(await (await country()).getValueText()).toBe('France');
        expect(await (await formField(/^Client tax id/)).getTextHints()).toEqual(['Starts with FR']);
      });

      it('sends the stored country unchanged when it is not touched', async () => {
        await save();

        const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
        expect(req.request.body.client_country).toBe('FR');
        req.flush(withCountry);
        await settle();
      });

      it('sends null when the country is cleared', async () => {
        await choose('No country');
        await save();

        const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
        expect(req.request.body.client_country).toBeNull();
        req.flush({ ...withCountry, client_country: null });
        await settle();
      });
    });

    describe('in Spanish', () => {
      beforeEach(() => {
        localStorage.removeItem(LOCALE_KEY);
        return open({ entityId: 'e1' });
      });

      it('names the field, the groups and the countries in Spanish', async () => {
        const field = await country(/^País del cliente/);
        await field.open();

        const groups = await field.getOptionGroups();
        expect(await Promise.all(groups.map((group) => group.getLabelText()))).toEqual(['Unión Europea', 'Otros países']);
        const eu = await Promise.all((await groups[0].getOptions()).map((option) => option.getText()));
        expect(eu).toContain('Alemania');
        expect(eu[0]).toBe('Alemania');
        expect(await (await field.getOptions()).at(0)?.getText()).toBe('Sin país');
      });

      it('hints at the prefix in Spanish', async () => {
        const field = await country(/^País del cliente/);
        await field.open();
        await field.clickOptions({ text: 'Grecia' });

        expect(await (await formField(/^NIF del cliente/)).getTextHints()).toEqual(['Empieza por EL']);
      });
    });
  });

  describe('contact picker', () => {
    const acme: Contact = {
      id: 'c1',
      entity_id: 'e1',
      name: 'Acme GmbH',
      tax_id: 'DE123456789',
      country: 'DE',
      default_iva_rate: '0.00',
      default_operation_type: 'non_subject',
      default_irpf_rate: '0.00',
      default_description: 'Consulting',
      default_income_category: '7098',
      income_count: 0,
      expense_count: 0,
    };
    const beta: Contact = { id: 'c2', entity_id: 'e1', name: 'Beta SL', tax_id: 'B12345678', country: 'ES', income_count: 0, expense_count: 0 };
    const plain: Contact = { id: 'c3', entity_id: 'e1', name: 'Plain Co', tax_id: null, country: null, income_count: 0, expense_count: 0 };

    const picker = () => loader.getHarness(MatAutocompleteHarness);
    const optionTexts = async () => Promise.all((await (await picker()).getOptions()).map((option) => option.getText()));
    const pick = async (name: string) => (await picker()).selectOption({ text: new RegExp(`^${name}`) });

    async function fillRest(): Promise<void> {
      await (await input(/^Invoice number/)).setValue('2026-001');
      await (await input(/^Date/)).setValue('2026-03-31');
      await (await input(/^Base amount/)).setValue('1000.00');
    }

    describe('searching', () => {
      beforeEach(() => open({ entityId: 'e1' }, [acme, beta, plain]));

      it("offers the entity's contacts and narrows them by what is typed, by name or tax id", async () => {
        const field = await picker();
        await field.focus();
        expect(await optionTexts()).toEqual(['Acme GmbH · DE123456789', 'Beta SL · B12345678', 'Plain Co']);

        await field.enterText('beta');
        expect(await optionTexts()).toEqual(['Beta SL · B12345678']);
        await field.clear();
        await field.enterText('DE1234');
        expect(await optionTexts()).toEqual(['Acme GmbH · DE123456789']);
      });

      it('fills the client fields from the contact and leaves them editable', async () => {
        await pick('Acme GmbH');

        expect(await (await input(/^Client$/)).getValue()).toBe('Acme GmbH');
        expect(await (await input(/^Client tax id/)).getValue()).toBe('DE123456789');
        expect(await (await select(/^Client country/)).getValueText()).toBe('Germany');

        await (await input(/^Client$/)).setValue('Acme Holding GmbH');
        expect(await (await input(/^Client$/)).getValue()).toBe('Acme Holding GmbH');
      });

      it("shows the contact's defaults in the form before anything is submitted", async () => {
        await pick('Acme GmbH');

        expect(await (await input(/^IVA rate/)).getValue()).toBe('0.00');
        expect(await (await input(/^IRPF withholding/)).getValue()).toBe('0.00');
        expect(await (await select(/^Operation type/)).getValueText()).toBe('Non-subject');
        expect(await (await input(/^Description/)).getValue()).toBe('Consulting');
        backend.expectNone(() => true);
      });

      it('creates the income with the contact id and the values shown in the form', async () => {
        await pick('Acme GmbH');
        await fillRest();
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
        expect(req.request.body).toEqual({
          contact_id: 'c1',
          invoice_number: '2026-001',
          issue_date: '2026-03-31',
          client_name: 'Acme GmbH',
          client_tax_id: 'DE123456789',
          client_country: 'DE',
          description: 'Consulting',
          base_amount: '1000.00',
          iva_rate: '0.00',
          irpf_withholding_rate: '0.00',
          operation_type: 'non_subject',
          category: '7098',
          notes: legalMention('non_subject', 'DE', 'DE123456789'), // suggested for a non-subject EU client
        });
        req.flush({ ...saved, contact_id: 'c1' }, { status: 201, statusText: 'Created' });
        await settle();
      });

      it("fills the category from the contact's default income category", async () => {
        await pick('Acme GmbH');

        expect(await (await select(/^Category/)).getValueText()).toBe('7098. Other provision of services');
        backend.expectNone(() => true);
      });

      it('keeps 705 when the contact has no default income category', async () => {
        await pick('Beta SL');

        expect(await (await select(/^Category/)).getValueText()).toBe('705. Provision of services');
      });

      it('keeps a category the user already chose when the contact has no default income category', async () => {
        await choose(/^Category/, '740. Operating subsidies');
        await pick('Beta SL');

        expect(await (await select(/^Category/)).getValueText()).toBe('740. Operating subsidies');
      });

      it('saves a changed pre-filled value, not the contact\'s default', async () => {
        await pick('Acme GmbH');
        await fillRest();
        await (await input(/^IVA rate/)).setValue('10');
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
        expect(req.request.body.iva_rate).toBe('10');
        expect(req.request.body.contact_id).toBe('c1');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('leaves the rates, type and description alone when the contact has no defaults', async () => {
        await (await input(/^IVA rate/)).setValue('7');
        await (await input(/^Description/)).setValue('Typed first');
        await pick('Beta SL');

        expect(await (await input(/^Client$/)).getValue()).toBe('Beta SL');
        expect(await (await input(/^IVA rate/)).getValue()).toBe('7');
        expect(await (await input(/^IRPF withholding/)).getValue()).toBe('');
        expect(await (await select(/^Operation type/)).getValueText()).toBe('Default (taxable)');
        expect(await (await input(/^Description/)).getValue()).toBe('Typed first');
      });

      it('replaces the identity and the link when a second contact is picked', async () => {
        await pick('Acme GmbH');
        // search again by typing over the name (an emptied box would drop the link instead)
        const host = await (await picker()).host();
        await host.setInputValue('Plain');
        await host.dispatchEvent('input');
        await pick('Plain Co');

        expect(await (await input(/^Client$/)).getValue()).toBe('Plain Co');
        expect(await (await input(/^Client tax id/)).getValue()).toBe('');
        expect(await (await select(/^Client country/)).getValueText()).toBe('No country');

        await fillRest();
        await save();
        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
        expect(req.request.body.contact_id).toBe('c3');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('drops the link but keeps the filled-in values when the picker is emptied', async () => {
        await pick('Acme GmbH');
        await (await picker()).clear();
        await fillRest();
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
        expect(req.request.body.contact_id).toBeUndefined();
        expect(req.request.body.client_name).toBe('Acme GmbH');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('creates without a link when the client is typed by hand', async () => {
        await fillRest();
        await (await input(/^Client$/)).setValue('Typed Client');
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
        expect(req.request.body.contact_id).toBeUndefined();
        expect(req.request.body.client_name).toBe('Typed Client');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });
    });

    describe('address', () => {
      const withAddress: Contact = { ...acme, address: 'Hauptstraße 1\nBerlin' };
      beforeEach(() => open({ entityId: 'e1' }, [withAddress, beta, plain]));

      it('copies the contact address into the client address and leaves it editable', async () => {
        await pick('Acme GmbH');

        expect(await (await input(/^Client address/)).getValue()).toBe('Hauptstraße 1\nBerlin');
        await typeText(/^Client address/, 'Edited street 2');
        expect(await (await input(/^Client address/)).getValue()).toBe('Edited street 2');
      });

      it('empties the field when a contact without an address is picked after one with it', async () => {
        await pick('Acme GmbH');
        const host = await (await picker()).host();
        await host.setInputValue('Plain');
        await host.dispatchEvent('input');
        await pick('Plain Co');

        expect(await (await input(/^Client address/)).getValue()).toBe('');
      });

      it('saves the edited copy and leaves the contact alone', async () => {
        await pick('Acme GmbH');
        await fillRest();
        await typeText(/^Client address/, 'Edited street 2');
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
        expect(req.request.body.client_address).toBe('Edited street 2');
        expect(req.request.body.contact_id).toBe('c1');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
        // verify() in afterEach: nothing was sent to the contact
      });

      it('applies the legal mention of the contact\'s operation type and country', async () => {
        await pick('Acme GmbH');

        expect(await (await input(/^Notes/)).getValue()).toBe(legalMention('non_subject', 'DE', 'DE123456789'));
      });
    });

    describe('without contacts', () => {
      beforeEach(() => open({ entityId: 'e1' }));

      it('says there are none and leaves the client fields working', async () => {
        expect(await (await formField(/^Contact/)).getTextHints()).toEqual(['You have no contacts yet. Add them under Contacts.']);
        const field = await picker();
        await field.focus();
        expect(await field.isOpen()).toBe(false);

        await (await input(/^Client$/)).setValue('By hand');
        expect(await (await input(/^Client$/)).getValue()).toBe('By hand');
      });
    });

    describe('editing', () => {
      beforeEach(() => open({ entityId: 'e1', income: { ...saved, contact_id: 'c1' } }));

      it('offers no picker and keeps the link without resending it', async () => {
        expect(await loader.getAllHarnesses(MatAutocompleteHarness)).toHaveLength(0);
        backend.expectNone(() => true);

        await save();

        const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
        expect('contact_id' in req.request.body).toBe(false);
        req.flush({ ...saved, contact_id: 'c1' });
        await settle();
      });
    });

    describe('in Spanish', () => {
      beforeEach(() => {
        localStorage.removeItem(LOCALE_KEY);
        return open({ entityId: 'e1' });
      });

      it('words the picker in Spanish', async () => {
        expect(await (await formField(/^Contacto/)).getTextHints()).toEqual(['Aún no tienes contactos. Créalos en Contactos.']);
      });
    });
  });
  describe('invoice number', () => {
    it('is prefilled with the suggestion for the current year and stays editable', async () => {
      await open({ entityId: 'e1' }, [], '260005');

      expect(firstSuggestionDate).toBe('2026-01-01');
      expect(await (await input(/^Invoice number/)).getValue()).toBe('260005');
      await (await input(/^Invoice number/)).setValue('A-17');
      expect(await (await input(/^Invoice number/)).getValue()).toBe('A-17');
    });

    it('suggests again for the new year when the issue date moves to another year and the number was not typed', async () => {
      await open({ entityId: 'e1' }, [], '260005');

      await manualChangeDetection(async () => {
        await (await input(/^Date/)).setValue('2027-01-02');
      });
      await settle();
      const request = backend.expectOne(NEXT_NUMBER);
      expect(request.request.params.get('issue_date')).toBe('2027-01-01');
      request.flush({ invoice_number: '270001' });
      await settle();

      expect(await (await input(/^Invoice number/)).getValue()).toBe('270001');
    });

    it('does not ask again for a date in the same year', async () => {
      await open({ entityId: 'e1' }, [], '260005');

      await (await input(/^Date/)).setValue('2026-12-31');

      backend.expectNone(NEXT_NUMBER);
      expect(await (await input(/^Invoice number/)).getValue()).toBe('260005');
    });

    it('keeps a typed number when the issue date changes year', async () => {
      await open({ entityId: 'e1' }, [], '260005');
      await (await input(/^Invoice number/)).setValue('2026-77');

      await (await input(/^Date/)).setValue('2027-01-02');

      backend.expectNone(NEXT_NUMBER);
      expect(await (await input(/^Invoice number/)).getValue()).toBe('2026-77');
    });

    it('saves the number the user typed over the suggestion', async () => {
      await open({ entityId: 'e1' }, [], '260005');
      await fillRequired();
      await (await input(/^Invoice number/)).setValue('A-17');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body.invoice_number).toBe('A-17');
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('leaves the field empty and the dialog working when the suggestion cannot be fetched', async () => {
      await open({ entityId: 'e1' }, [], null);

      expect(await (await input(/^Invoice number/)).getValue()).toBe('');
      await fillRequired();
      await save();
      backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' }).flush(saved, { status: 201, statusText: 'Created' });
      await settle();
      expect(saved$).toHaveBeenCalledWith(saved);
    });

    it('stays open with the input intact and says the number is in use when the backend answers 409', async () => {
      await open({ entityId: 'e1' }, [], '260005');
      await fillRequired();
      await save();

      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' })
        .flush({ detail: 'Invoice number already in use' }, { status: 409, statusText: 'Conflict' });
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain(
        'Another income record already has this invoice number.',
      );
      expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
      expect(await (await input(/^Client$/)).getValue()).toBe('Acme SL');
      expect(await (await input(/^Invoice number/)).getValue()).toBe('2026-001');
    });

    it('shows the stored number when editing and asks for no suggestion', async () => {
      await open({ entityId: 'e1', income: saved });

      expect(await (await input(/^Invoice number/)).getValue()).toBe('2026-001');
      // verify() in afterEach fails on any unexpected request
    });
  });

  describe('client address and notes', () => {
    it('creates with a two-line client address and notes, line breaks kept and the text trimmed', async () => {
      await open({ entityId: 'e1' });
      await fillRequired();
      await typeText(/^Client address/, '  Street 1\nTown  ');
      await typeText(/^Notes/, 'Line one\nLine two');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body.client_address).toBe('Street 1\nTown');
      expect(req.request.body.notes).toBe('Line one\nLine two');
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('sends neither when both are left empty', async () => {
      await open({ entityId: 'e1' });
      await fillRequired();
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect('client_address' in req.request.body).toBe(false);
      expect('notes' in req.request.body).toBe(false);
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('pre-fills the stored values when editing and sends null for a notes field that was emptied', async () => {
      await open({ entityId: 'e1', income: { ...saved, client_address: 'Street 1\nTown', notes: 'A note' } });
      expect(await (await input(/^Client address/)).getValue()).toBe('Street 1\nTown');
      expect(await (await input(/^Notes/)).getValue()).toBe('A note');

      await typeText(/^Notes/, '');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
      expect(req.request.body.notes).toBeNull();
      expect(req.request.body.client_address).toBe('Street 1\nTown');
      req.flush({ ...saved, client_address: 'Street 1\nTown', notes: null });
      await settle();
    });
  });

  describe('legal mention', () => {
    const notes = async () => (await input(/^Notes/)).getValue();

    beforeEach(() => open({ entityId: 'e1' }));

    it('suggests the reverse-charge sentence for a non-subject service to an EU business, with its VAT number', async () => {
      await choose(/^Operation type/, 'Non-subject');
      await choose(/^Client country/, 'Germany');
      await (await input(/^Client tax id/)).setValue('DE123456789');

      const text = await notes();
      expect(text).toContain('Reverse charge');
      expect(text).toContain('Inversión del sujeto pasivo');
      expect(text).toContain('VAT not charged');
      expect(text).toContain('place of supply is the customer’s establishment');
      expect(text).toContain('art. 69.Uno.1.º Ley 37/1992');
      expect(text).toContain('art. 44 Directive 2006/112/EC');
      expect(text).toContain('art. 196 Directive 2006/112/EC');
      expect(text).toContain('Customer VAT no.: DE123456789');
    });

    it('suggests the not-subject sentence for a business outside the EU, never reverse charge', async () => {
      await choose(/^Operation type/, 'Non-subject');
      await choose(/^Client country/, 'United Kingdom');

      const text = await notes();
      expect(text).toContain('Not subject to Spanish VAT');
      expect(text).toContain('established outside the European Union');
      expect(text).toContain('arts. 4 and 69.Uno.1.º Ley 37/1992');
      expect(text.toLowerCase()).not.toContain('reverse charge');
      expect(text.toLowerCase()).not.toContain('inversión del sujeto pasivo');
    });

    it('suggests the plain sentence for an exempt operation', async () => {
      await choose(/^Operation type/, 'Exempt');

      expect(await notes()).toBe('VAT-exempt transaction.');
    });

    it('suggests nothing otherwise and empties a suggestion that no longer applies', async () => {
      await choose(/^Operation type/, 'Non-subject');
      await choose(/^Client country/, 'United Kingdom');
      expect(await notes()).not.toBe('');

      await choose(/^Operation type/, 'Taxable');
      expect(await notes()).toBe('');

      await choose(/^Operation type/, 'Non-subject');
      expect(await notes()).not.toBe('');
      await choose(/^Client country/, 'Spain');
      expect(await notes()).toBe('');

      await choose(/^Client country/, 'No country');
      expect(await notes()).toBe('');
      await choose(/^Operation type/, 'Reverse charge (inversión del sujeto pasivo)');
      expect(await notes()).toBe('');
    });

    it('updates the sentence while the notes still equal the previous suggestion', async () => {
      await choose(/^Operation type/, 'Non-subject');
      await choose(/^Client country/, 'Germany');
      expect(await notes()).toContain('Reverse charge');

      await choose(/^Client country/, 'United Kingdom');

      expect(await notes()).toContain('Not subject to Spanish VAT');
      expect(await notes()).not.toContain('Reverse charge');
    });

    it('never overwrites notes the user wrote, nor a suggestion the user edited', async () => {
      await typeText(/^Notes/, 'My own sentence');
      await choose(/^Operation type/, 'Exempt');
      expect(await notes()).toBe('My own sentence');

      await typeText(/^Notes/, '');
      await choose(/^Operation type/, 'Non-subject');
      await choose(/^Client country/, 'Germany');
      await typeText(/^Notes/, `${await notes()} Plus my addition.`);
      await choose(/^Client country/, 'United Kingdom');

      expect(await notes()).toContain('Plus my addition.');
      expect(await notes()).toContain('Reverse charge');
    });
  });

  describe('legal mention when editing', () => {
    const notes = async () => (await input(/^Notes/)).getValue();
    const stored = (over: Partial<Income>): Income => ({ ...saved, ...over });

    it('leaves stored notes alone on open and when an unrelated field changes', async () => {
      await open({
        entityId: 'e1',
        income: stored({ operation_type: 'non_subject', client_country: 'DE', client_tax_id: 'DE1', notes: 'Stored text' }),
      });
      expect(await notes()).toBe('Stored text');

      await (await input(/^Base amount/)).setValue('5');
      expect(await notes()).toBe('Stored text');
    });

    it('does not fill empty notes on open, but does once the operation type, country or tax id changes', async () => {
      await open({
        entityId: 'e1',
        income: stored({ operation_type: 'non_subject', client_country: 'DE', client_tax_id: 'DE1', notes: null }),
      });
      expect(await notes()).toBe('');

      await (await input(/^Client tax id/)).setValue('DE123456789');

      expect(await notes()).toContain('Customer VAT no.: DE123456789');
    });

    it('keeps a typed sentence through a later change', async () => {
      await open({ entityId: 'e1', income: stored({ operation_type: 'taxable', notes: 'Typed before' }) });

      await choose(/^Operation type/, 'Exempt');
      await choose(/^Operation type/, 'Non-subject');

      expect(await notes()).toBe('Typed before');
    });

    it('replaces a stored sentence that is still the suggestion for the stored values', async () => {
      const sentence = legalMention('non_subject', 'DE', 'DE123456789');
      await open({
        entityId: 'e1',
        income: stored({ operation_type: 'non_subject', client_country: 'DE', client_tax_id: 'DE123456789', notes: sentence }),
      });

      await choose(/^Client country/, 'United Kingdom');

      expect(await notes()).toContain('Not subject to Spanish VAT');
    });
  });

  describe('PDF button', () => {
    const pdfButtons = () => loader.getAllHarnesses(MatButtonHarness.with({ text: /Open PDF$/ }));

    it('is not offered when creating', async () => {
      await open({ entityId: 'e1' });

      expect(await pdfButtons()).toHaveLength(0);
      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Save your changes first');
    });

    it("fetches the saved income's PDF with the session's credentials and shows it in a new tab", async () => {
      await open({ entityId: 'e1', income: saved });
      expect(await (await pdfButton()).isDisabled()).toBe(false);

      await manualChangeDetection(async () => {
        await (await pdfButton()).click();
      });
      await settle();
      const req = backend.expectOne({ method: 'GET', url: '/api/v1/entities/e1/incomes/i1/pdf' });
      expect(req.request.responseType).toBe('blob');
      expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
      req.flush(new Blob(['%PDF-1.7'], { type: 'application/pdf' }));
      await settle();

      expect(openBlob).toHaveBeenCalledTimes(1);
      expect(openBlob.mock.calls[0][0]).toBeInstanceOf(Blob);
      expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
    });

    it('is disabled with a hint to save first while the form has unsaved changes', async () => {
      await open({ entityId: 'e1', income: saved });
      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Save your changes first');

      await (await input(/^Base amount/)).setValue('5');

      expect(await (await pdfButton()).isDisabled()).toBe(true);
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Save your changes first');

      await (await input(/^Base amount/)).setValue('1000.00');
      expect(await (await pdfButton()).isDisabled()).toBe(false);
    });

    it('shows the failure inside the dialog and opens nothing when the backend fails', async () => {
      await open({ entityId: 'e1', income: saved });

      await manualChangeDetection(async () => {
        await (await pdfButton()).click();
      });
      await settle();
      backend
        .expectOne({ method: 'GET', url: '/api/v1/entities/e1/incomes/i1/pdf' })
        .flush(new Blob(['x']), { status: 404, statusText: 'Not Found' });
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain(
        'The server returned an error (404).',
      );
      expect(openBlob).not.toHaveBeenCalled();
      expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
    });

    it('says so when the browser blocks the new tab', async () => {
      await open({ entityId: 'e1', income: saved });
      openBlob.mockReturnValue(false);

      await manualChangeDetection(async () => {
        await (await pdfButton()).click();
      });
      await settle();
      backend.expectOne('/api/v1/entities/e1/incomes/i1/pdf').flush(new Blob(['%PDF']));
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('blocked the new tab');
    });
  });

  describe('Mark as issued', () => {
    const issuedSaved: Income = { ...saved, issued_at: '2026-07-31T10:00:00Z' };
    const root = () => TestbedHarnessEnvironment.documentRootLoader(fixture);
    const confirmation = () => root().getHarness(MatDialogHarness);
    const text = () => (fixture.nativeElement as HTMLElement).textContent;
    const issueButtons = () => loader.getAllHarnesses(MatButtonHarness.with({ text: 'Mark as issued' }));

    /** Chooses Mark as issued and confirms; the request is left pending for the caller to answer. */
    async function confirmIssue(): Promise<void> {
      await (await button('Mark as issued')).click();
      const dialog = await confirmation();
      await manualChangeDetection(async () => {
        await (await dialog.getHarness(MatButtonHarness.with({ text: 'Mark as issued' }))).click();
      });
      await settle();
    }

    it('is not offered when creating, and neither is the badge', async () => {
      await open({ entityId: 'e1' });

      expect(await issueButtons()).toHaveLength(0);
      expect(text()).not.toContain('Issued on');
    });

    it('is offered on an income that is not issued, with a tooltip saying it cannot be reverted', async () => {
      await open({ entityId: 'e1', income: saved });

      expect(await (await button('Mark as issued')).isDisabled()).toBe(false);
      const tooltip = await loader.getHarness(MatTooltipHarness.with({ selector: '.issue-action' }));
      await tooltip.show();
      expect(await tooltip.getTooltipText()).toBe('This cannot be reverted. The invoice can then only be corrected.');
      expect(text()).not.toContain('Issued on');
    });

    it('asks for a confirmation that says it cannot be undone, focuses Cancel and sends nothing yet', async () => {
      await open({ entityId: 'e1', income: saved });

      await (await button('Mark as issued')).click();

      const dialog = await confirmation();
      expect(await dialog.getText()).toContain('only corrected with a rectificativa');
      // jsdom has no layout, so the focus trap cannot move focus here; what marks Cancel as the initial focus is checked
      const cancel = await dialog.getHarness(MatButtonHarness.with({ text: 'Cancel' }));
      expect(await (await cancel.host()).getAttribute('cdkfocusinitial')).not.toBeNull();
      backend.expectNone(() => true);
    });

    it('sends nothing and leaves the income not issued when the confirmation is cancelled', async () => {
      await open({ entityId: 'e1', income: saved });
      await (await button('Mark as issued')).click();

      const dialog = await confirmation();
      await (await dialog.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();

      backend.expectNone(() => true);
      expect(await (await button('Mark as issued')).isDisabled()).toBe(false);
      expect(text()).not.toContain('Issued on');
    });

    it('sends the stamp request once confirmed, then shows the date as a badge instead of the button', async () => {
      await open({ entityId: 'e1', income: saved });

      await confirmIssue();
      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes/i1/issue' });
      expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
      req.flush(issuedSaved);
      await settle();
      await fixture.whenStable();

      expect(text()).toContain('Issued on 31/07/2026');
      expect(text()).toContain('can no longer be changed');
      expect(await issueButtons()).toHaveLength(0);
      expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
    });

    it('is disabled with a hint to save first while the form has unsaved changes', async () => {
      await open({ entityId: 'e1', income: saved });

      await (await input(/^Client$/)).setValue('Someone else');

      expect(await (await button('Mark as issued')).isDisabled()).toBe(true);
      expect(text()).toContain('Save your changes first');
    });

    it('shows the badge, no button and the notice on an income that is already issued', async () => {
      await open({ entityId: 'e1', income: issuedSaved });

      expect(text()).toContain('Issued on 31/07/2026');
      expect(text()).toContain('can no longer be changed');
      expect(await issueButtons()).toHaveLength(0);
    });

    it('locks an issued income except its category, which is all a save sends', async () => {
      await open({ entityId: 'e1', income: issuedSaved });

      expect(await (await input(/^Base amount/)).isDisabled()).toBe(true);
      expect(await (await input(/^Invoice number/)).isDisabled()).toBe(true);
      expect(await (await select(/^Category/)).isDisabled()).toBe(false);
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
      expect(req.request.body).toEqual({ category: '705' });
      req.flush(issuedSaved);
      await settle();
    });

    it('shows the failure and leaves the income not issued when the backend fails', async () => {
      await open({ entityId: 'e1', income: saved });

      await confirmIssue();
      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes/i1/issue' })
        .flush(null, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain(
        'The server returned an error (500).',
      );
      expect(text()).not.toContain('Issued on');
      expect(await (await button('Mark as issued')).isDisabled()).toBe(false);
    });
  });

  describe('copying', () => {
    // issued last year, with every optional field set and a link to a contact
    const source: Income = {
      ...saved,
      id: 'i9',
      invoice_number: '250031',
      issue_date: '2025-12-30',
      client_name: 'Acme GmbH',
      client_tax_id: 'DE123456789',
      client_country: 'DE',
      client_address: 'Hauptstrasse 1\n10115 Berlin',
      description: 'Consulting',
      base_amount: '1200.00',
      iva_rate: '0.00',
      irpf_withholding_rate: '0.00',
      operation_type: 'non_subject',
      category: '7098',
      notes: 'Edited by hand',
      issued_at: '2026-01-02T09:00:00Z',
      contact_id: 'c1',
    };
    const beta: Contact = { id: 'c2', entity_id: 'e1', name: 'Beta SL', tax_id: 'B12345678', country: 'ES', income_count: 0, expense_count: 0 };
    const hasChanges = () => fixture.componentInstance.hasChanges();
    const created = (body: object) => ({ ...saved, ...body, id: 'new' });

    it('shows the source values with a new number and today\'s date, and is a create form', async () => {
      await open({ entityId: 'e1', copyOf: source }, [], '260012');

      expect(await (await input(/^Client$/)).getValue()).toBe('Acme GmbH');
      expect(await (await input(/^Client tax id/)).getValue()).toBe('DE123456789');
      expect(await (await input(/^Client address/)).getValue()).toBe('Hauptstrasse 1\n10115 Berlin');
      expect(await (await input(/^Description/)).getValue()).toBe('Consulting');
      expect(await (await input(/^Base amount/)).getValue()).toBe('1200.00');
      expect(await (await input(/^IVA rate/)).getValue()).toBe('0.00');
      expect(await (await input(/^IRPF withholding/)).getValue()).toBe('0.00');
      expect(await (await select(/^Operation type/)).getValueText()).toBe('Non-subject');
      expect(await (await select(/^Category/)).getValueText()).toBe('7098. Other provision of services');
      expect(await (await input(/^Notes/)).getValue()).toBe('Edited by hand');
      // not the source's number and date: the number is the suggestion for today's year, the date is today
      expect(await (await input(/^Invoice number/)).getValue()).toBe('260012');
      expect(firstSuggestionDate).toBe('2026-01-01');
      expect(await (await input(/^Date/)).getValue()).toBe('2026-06-15');
      // still a create form: the rate hints of a create form, no PDF or issue buttons
      expect(await (await formField(/^IVA rate/)).getTextHints()).toEqual(['Leave empty for 21%.']);
      expect(await loader.getAllHarnesses(MatButtonHarness.with({ text: /Open PDF$/ }))).toHaveLength(0);
      expect(await loader.getAllHarnesses(MatButtonHarness.with({ text: /Copy$/ }))).toHaveLength(0);
    });

    it('creates a new income with a POST of the copied values, the contact link and no issued stamp', async () => {
      await open({ entityId: 'e1', copyOf: source }, [], '260012');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body).toEqual({
        invoice_number: '260012',
        issue_date: '2026-06-15',
        client_name: 'Acme GmbH',
        client_tax_id: 'DE123456789',
        client_country: 'DE',
        client_address: 'Hauptstrasse 1\n10115 Berlin',
        description: 'Consulting',
        base_amount: '1200.00',
        iva_rate: '0.00',
        irpf_withholding_rate: '0.00',
        operation_type: 'non_subject',
        category: '7098',
        notes: 'Edited by hand',
        contact_id: 'c1',
      });
      expect(req.request.body).not.toHaveProperty('issued_at');
      const response = created(req.request.body);
      req.flush(response, { status: 201, statusText: 'Created' });
      await settle();
      expect(saved$).toHaveBeenCalledWith(response);
    });

    it('keeps notes edited by hand, but a changed operation type brings the suggested mention back', async () => {
      await open({ entityId: 'e1', copyOf: source }, [], '260012');
      expect(await (await input(/^Notes/)).getValue()).toBe('Edited by hand');

      await choose(/^Operation type/, 'Exempt');
      // the notes are not the previous suggestion, so the new one does not replace them
      expect(await (await input(/^Notes/)).getValue()).toBe('Edited by hand');
    });

    it('is not an unsaved change until the user types, and then it is', async () => {
      await open({ entityId: 'e1', copyOf: source }, [], '260012');
      expect(hasChanges()).toBe(false);

      await (await input(/^Base amount/)).setValue('1300.00');
      expect(hasChanges()).toBe(true);
    });

    it('sends no link when the source had none because its contact was deleted', async () => {
      await open({ entityId: 'e1', copyOf: { ...source, contact_id: null } }, [], '260012');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body).not.toHaveProperty('contact_id');
      req.flush(created(req.request.body), { status: 201, statusText: 'Created' });
      await settle();
    });

    it('replaces the copied client and the link when another contact is picked', async () => {
      await open({ entityId: 'e1', copyOf: source }, [beta], '260012');
      await (await loader.getHarness(MatAutocompleteHarness)).selectOption({ text: /^Beta SL/ });
      expect(hasChanges()).toBe(true);
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body.contact_id).toBe('c2');
      expect(req.request.body.client_name).toBe('Beta SL');
      expect(req.request.body.client_tax_id).toBe('B12345678');
      req.flush(created(req.request.body), { status: 201, statusText: 'Created' });
      await settle();
    });

    it('does not submit when a required field is emptied', async () => {
      await open({ entityId: 'e1', copyOf: source }, [], '260012');
      await (await input(/^Client$/)).setValue('');
      await save();

      expect(await (await formField(/^Client$/)).getTextErrors()).toEqual(['Client is required']);
      backend.expectNone(() => true);
    });

    it('stays open with the input intact and the duplicate-number message when the number is taken', async () => {
      await open({ entityId: 'e1', copyOf: source }, [], '260012');
      await (await input(/^Invoice number/)).setValue('2026-001');
      await save();

      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' })
        .flush({ detail: 'Invoice number already in use' }, { status: 409, statusText: 'Conflict' });
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain(
        'Another income record already has this invoice number.',
      );
      expect(await (await input(/^Invoice number/)).getValue()).toBe('2026-001');
      expect(await (await input(/^Client$/)).getValue()).toBe('Acme GmbH');
      expect(saved$).not.toHaveBeenCalled();
    });

    describe('the Copy button of the edit page', () => {
      it('asks the page for a copy, also while the form holds typed changes, and sends nothing', async () => {
        await open({ entityId: 'e1', income: saved });
        const requested = vi.fn();
        fixture.componentInstance.copyRequested.subscribe(requested);
        await (await input(/^Base amount/)).setValue('5');

        const copy = await loader.getHarness(MatButtonHarness.with({ text: /Copy$/ }));
        expect(await copy.isDisabled()).toBe(false);
        await copy.click();

        expect(requested).toHaveBeenCalledTimes(1);
        backend.expectNone(() => true);
      });

      it('is worded in Spanish', async () => {
        localStorage.removeItem(LOCALE_KEY);
        await open({ entityId: 'e1', income: saved });

        expect(await loader.getAllHarnesses(MatButtonHarness.with({ text: /Copiar$/ }))).toHaveLength(1);
      });
    });
  });

  describe('payment account', () => {
    const principal: BankAccount = { id: 'b1', entity_id: 'e1', iban: 'ES9121000418450200051332', label: 'Principal' };
    const alemania: BankAccount = { id: 'b2', entity_id: 'e1', iban: 'DE89370400440532013000', label: 'Alemania' };
    const unlabelled: BankAccount = { id: 'b3', entity_id: 'e1', iban: 'GB82WEST12345698765432', label: null };
    const PRINCIPAL = 'Principal · ES91 2100 0418 4502 0005 1332';
    const ALEMANIA = 'Alemania · DE89 3704 0044 0532 0130 00';
    const NONE = 'No payment details';
    const hasChanges = () => fixture.componentInstance.hasChanges();
    const chosen = async () => (await select(/^Payment account/)).getValueText();
    const options = async () => {
      const field = await select(/^Payment account/);
      await field.open();
      const texts = await Promise.all((await field.getOptions()).map((option) => option.getText()));
      await field.close();
      return texts;
    };
    const posted = () => backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
    const patched = () => backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
    const stored = (iban: string | null): Income => ({ ...saved, payment_iban: iban });

    describe('creating', () => {
      it('sends the IBAN of the account chosen among two', async () => {
        await open({ entityId: 'e1' }, [], null, [principal, alemania]);
        await fillRequired();
        await choose(/^Payment account/, ALEMANIA);
        await save();

        const req = posted();
        expect(req.request.body['payment_iban']).toBe('DE89370400440532013000');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('lists the accounts by label and grouped IBAN, an unlabelled one by its IBAN, after the choice of none', async () => {
        await open({ entityId: 'e1' }, [], null, [principal, alemania, unlabelled]);

        expect(await options()).toEqual([NONE, PRINCIPAL, ALEMANIA, 'GB82 WEST 1234 5698 7654 32']);
      });

      it('sends no payment IBAN when the field is left untouched with several accounts, and nothing is chosen', async () => {
        await open({ entityId: 'e1' }, [], null, [principal, alemania]);
        expect(await chosen()).toBe(NONE);
        await fillRequired();
        await save();

        const req = posted();
        expect('payment_iban' in req.request.body).toBe(false);
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('sends no payment IBAN after the user chooses no payment details again', async () => {
        await open({ entityId: 'e1' }, [], null, [principal, alemania]);
        await fillRequired();
        await choose(/^Payment account/, ALEMANIA);
        await choose(/^Payment account/, NONE);
        await save();

        const req = posted();
        expect('payment_iban' in req.request.body).toBe(false);
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('offers only the choice of none and says where accounts are added when the entity has none', async () => {
        await open({ entityId: 'e1' }, [], null, []);

        expect(await options()).toEqual([NONE]);
        expect(await (await formField(/^Payment account/)).getTextHints()).toEqual(['Add your accounts under Bank accounts.']);
      });

      it('does not say there are no accounts while they are loading', async () => {
        await open({ entityId: 'e1' }, [], null, 'pending');

        // a harness call would wait for the pending request
        expect(await manualChangeDetection(async () => (await formField(/^Payment account/)).getTextHints())).toEqual([]);
        answerAccounts([principal, alemania]);
        await settle();
      });

      it('preselects exactly one account and sends it, and leaving is not an unsaved change', async () => {
        await open({ entityId: 'e1' }, [], null, [principal]);

        expect(await chosen()).toBe(PRINCIPAL);
        expect(hasChanges()).toBe(false);
        expect(await (await formField(/^Payment account/)).getTextHints()).toEqual([]);
        await fillRequired();
        await save();

        const req = posted();
        expect(req.request.body['payment_iban']).toBe('ES9121000418450200051332');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('does not preselect anything with two accounts', async () => {
        await open({ entityId: 'e1' }, [], null, [principal, alemania]);

        expect(await chosen()).toBe(NONE);
      });

      it('counts a picked account as a change, though the preselection is not one', async () => {
        await open({ entityId: 'e1' }, [], null, [principal, alemania]);
        expect(hasChanges()).toBe(false);

        await choose(/^Payment account/, PRINCIPAL);

        expect(hasChanges()).toBe(true);
      });

      it('preselects the single account when it arrives late, since the user has chosen nothing, without an unsaved change', async () => {
        await open({ entityId: 'e1' }, [], null, 'pending');
        expect(await manualChangeDetection(chosen)).toBe(NONE);

        answerAccounts([principal]);
        await settle();
        await fixture.whenStable();

        expect(await chosen()).toBe(PRINCIPAL);
        expect(hasChanges()).toBe(false);
      });

      it('still opens and saves when the accounts cannot be loaded, offering only none', async () => {
        await open({ entityId: 'e1' }, [], null, null);

        expect(await options()).toEqual([NONE]);
        expect(await chosen()).toBe(NONE);
        await fillRequired();
        await save();

        const req = posted();
        expect('payment_iban' in req.request.body).toBe(false);
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
        expect(saved$).toHaveBeenCalled();
      });
    });

    describe('editing', () => {
      it('shows the account whose IBAN the income holds, and sends that IBAN back unchanged', async () => {
        await open({ entityId: 'e1', income: stored('ES9121000418450200051332') }, [], null, [principal, alemania]);

        expect(await chosen()).toBe(PRINCIPAL);
        expect(hasChanges()).toBe(false);
        await save();

        const req = patched();
        expect(req.request.body['payment_iban']).toBe('ES9121000418450200051332');
        req.flush(stored('ES9121000418450200051332'));
        await settle();
      });

      it('shows no payment details for an income without an IBAN, even when the entity has a single account', async () => {
        await open({ entityId: 'e1', income: stored(null) }, [], null, [principal]);

        expect(await chosen()).toBe(NONE);
        await save();

        const req = patched();
        expect(req.request.body['payment_iban']).toBeNull();
        req.flush(stored(null));
        await settle();
      });

      it('shows an IBAN that matches no account as its own option, chosen, and keeps it when saved untouched', async () => {
        await open({ entityId: 'e1', income: stored('FR1420041010050500013M02606') }, [], null, [principal, alemania]);

        expect(await chosen()).toBe('FR14 2004 1010 0505 0001 3M02 606');
        expect(await options()).toEqual([NONE, PRINCIPAL, ALEMANIA, 'FR14 2004 1010 0505 0001 3M02 606']);
        await save();

        const req = patched();
        expect(req.request.body['payment_iban']).toBe('FR1420041010050500013M02606');
        req.flush(stored('FR1420041010050500013M02606'));
        await settle();
      });

      it('sends the IBAN of another account once it is chosen, and null when none is', async () => {
        await open({ entityId: 'e1', income: stored('ES9121000418450200051332') }, [], null, [principal, alemania]);
        await choose(/^Payment account/, ALEMANIA);
        await save();

        const req = patched();
        expect(req.request.body['payment_iban']).toBe('DE89370400440532013000');
        req.flush(stored('DE89370400440532013000'));
        await settle();
      });

      it('sends an explicit null to clear the payment IBAN', async () => {
        await open({ entityId: 'e1', income: stored('ES9121000418450200051332') }, [], null, [principal, alemania]);
        await choose(/^Payment account/, NONE);
        await save();

        const req = patched();
        expect(req.request.body['payment_iban']).toBeNull();
        req.flush(stored(null));
        await settle();
      });

      it('shows the stored choice at once and keeps it when the accounts arrive late', async () => {
        await open({ entityId: 'e1', income: stored('ES9121000418450200051332') }, [], null, 'pending');
        expect(await manualChangeDetection(chosen)).toBe('ES91 2100 0418 4502 0005 1332');

        answerAccounts([principal, alemania]);
        await settle();
        await fixture.whenStable();

        expect(await chosen()).toBe(PRINCIPAL);
        expect(hasChanges()).toBe(false);
      });

      it('keeps the stored IBAN and saves when the accounts cannot be loaded', async () => {
        await open({ entityId: 'e1', income: stored('ES9121000418450200051332') }, [], null, null);

        expect(await chosen()).toBe('ES91 2100 0418 4502 0005 1332');
        await save();

        const req = patched();
        expect(req.request.body['payment_iban']).toBe('ES9121000418450200051332');
        req.flush(stored('ES9121000418450200051332'));
        await settle();
      });

      it('disables the PDF until a changed payment account is saved, as for any other change', async () => {
        await open({ entityId: 'e1', income: stored('ES9121000418450200051332') }, [], null, [principal, alemania]);
        expect(await (await pdfButton()).isDisabled()).toBe(false);

        await choose(/^Payment account/, ALEMANIA);

        expect(await (await pdfButton()).isDisabled()).toBe(true);
      });
    });

    describe('copying', () => {
      const source = (iban: string | null): Income => ({ ...saved, id: 'i9', invoice_number: '250031', payment_iban: iban });

      it('keeps the source\'s account when it is one of the entity\'s, and sends it', async () => {
        await open({ entityId: 'e1', copyOf: source('DE89370400440532013000') }, [], '260012', [principal, alemania]);

        expect(await chosen()).toBe(ALEMANIA);
        expect(hasChanges()).toBe(false);
        await save();

        const req = posted();
        expect(req.request.body['payment_iban']).toBe('DE89370400440532013000');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('keeps an IBAN that matches no account as its own option', async () => {
        await open({ entityId: 'e1', copyOf: source('FR1420041010050500013M02606') }, [], '260012', [principal, alemania]);

        expect(await chosen()).toBe('FR14 2004 1010 0505 0001 3M02 606');
        await save();

        const req = posted();
        expect(req.request.body['payment_iban']).toBe('FR1420041010050500013M02606');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('has no payment IBAN when the source had none, even with exactly one account', async () => {
        await open({ entityId: 'e1', copyOf: source(null) }, [], '260012', [principal]);

        expect(await chosen()).toBe(NONE);
        await save();

        const req = posted();
        expect('payment_iban' in req.request.body).toBe(false);
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });
    });

    describe('in Spanish', () => {
      beforeEach(() => localStorage.removeItem(LOCALE_KEY));

      it('words the field, the choice of none and the hint in Spanish, keeping the term IBAN', async () => {
        await open({ entityId: 'e1' }, [], null, []);

        const field = await formField(/^Cuenta de cobro \(opcional\)/);
        expect(await field.getTextHints()).toEqual(['Añade tus cuentas en Cuentas bancarias.']);
        expect(await ((await field.getControl()) as MatSelectHarness).getValueText()).toBe('Sin datos de pago');
      });

      it('lists the accounts with their grouped IBAN in Spanish', async () => {
        await open({ entityId: 'e1' }, [], null, [principal]);

        const control = (await (await formField(/^Cuenta de cobro/)).getControl()) as MatSelectHarness;
        expect(await control.getValueText()).toBe(PRINCIPAL);
      });
    });
  });

  describe('what counts as a change for leaving', () => {
    const acme: Contact = { id: 'c1', entity_id: 'e1', name: 'Acme GmbH', tax_id: 'DE123456789', country: 'DE', income_count: 0, expense_count: 0 };
    const hasChanges = () => fixture.componentInstance.hasChanges();

    it('is false on a create form that only holds what it filled in itself: the number, the category', async () => {
      await open({ entityId: 'e1' }, [], '260005');
      expect(await (await input(/^Invoice number/)).getValue()).toBe('260005');
      expect(hasChanges()).toBe(false);
    });

    it('is false on a create form when contacts exist but none was picked', async () => {
      await open({ entityId: 'e1' }, [acme]);
      expect(hasChanges()).toBe(false);
    });

    it('is false on an edit form until a field is changed', async () => {
      await open({ entityId: 'e1', income: saved });
      expect(hasChanges()).toBe(false);
    });

    it('is true once the user types in a field', async () => {
      await open({ entityId: 'e1', income: saved });
      await (await input(/^Base amount/)).setValue('5');
      expect(hasChanges()).toBe(true);
    });

    it('is true after picking a contact, though nothing was typed', async () => {
      await open({ entityId: 'e1' }, [acme]);
      await (await (await loader.getHarness(MatAutocompleteHarness)).selectOption({ text: /^Acme GmbH/ }));
      expect(hasChanges()).toBe(true);
    });

    it('stays true when the contact is cleared again, because the filled values stay', async () => {
      await open({ entityId: 'e1' }, [acme]);
      const picker = await loader.getHarness(MatAutocompleteHarness);
      await picker.selectOption({ text: /^Acme GmbH/ });
      await picker.clear();
      expect(await (await input(/^Client$/)).getValue()).toBe('Acme GmbH');
      expect(hasChanges()).toBe(true);
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));
    const text = () => (fixture.nativeElement as HTMLElement).textContent;

    it('words the address and notes fields and the duplicate-number message in Spanish', async () => {
      await open({ entityId: 'e1' }, [], '260005');
      expect(await (await formField(/^Dirección del cliente/)).getTextHints()).toEqual([]);
      expect(await (await formField(/^Observaciones/)).getTextHints()).toEqual([
        'Se imprimen bajo los totales de la factura. La mención legal sugerida está en inglés.',
      ]);

      await (await input(/^Cliente$/)).setValue('Acme SL');
      await (await input(/^Fecha/)).setValue('2026-03-31');
      await (await input(/^Base imponible/)).setValue('10');
      await save('Guardar');
      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' })
        .flush({ detail: 'Invoice number already in use' }, { status: 409, statusText: 'Conflict' });
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain(
        'Ya existe otro ingreso con este número de factura.',
      );
    });

    it('keeps the suggested legal mention in English', async () => {
      await open({ entityId: 'e1' });
      await choose(/^Tipo de operación/, 'No sujeta');
      await choose(/^País del cliente/, 'Alemania');

      expect(await (await input(/^Observaciones/)).getValue()).toContain('Reverse charge (Inversión del sujeto pasivo)');
    });

    it('words the issue action, its tooltip and its confirmation in Spanish', async () => {
      await open({ entityId: 'e1', income: saved });

      expect(await (await pdfButton(/Abrir PDF$/)).isDisabled()).toBe(false);
      const tooltip = await loader.getHarness(MatTooltipHarness.with({ selector: '.issue-action' }));
      await tooltip.show();
      expect(await tooltip.getTooltipText()).toBe('No se puede deshacer. La factura solo se podrá rectificar.');

      await (await button('Marcar como emitida')).click();
      const dialog = await TestbedHarnessEnvironment.documentRootLoader(fixture).getHarness(MatDialogHarness);
      expect(await dialog.getText()).toContain('¿Marcar la factura 2026-001 como emitida? Ya no se podrá editar ni eliminar');
    });

    it('words the badge and the notice of an issued income in Spanish', async () => {
      await open({ entityId: 'e1', income: { ...saved, issued_at: '2026-07-31T10:00:00Z' } });

      expect(text()).toContain('Emitida el 31/07/2026');
      expect(text()).toContain('ya no se puede cambiar, salvo su categoría');
      expect(await loader.getAllHarnesses(MatButtonHarness.with({ text: 'Marcar como emitida' }))).toHaveLength(0);
    });

    it('words the unsaved-changes hint in Spanish', async () => {
      await open({ entityId: 'e1', income: saved });
      await (await input(/^Cliente$/)).setValue('Otro');

      expect(text()).toContain('Guarda los cambios primero');
    });
  });

  describe('a rectificativa', () => {
    const original: Income = { ...saved, issued_at: '2026-07-31T10:00:00Z' };

    it('starts as the full cancellation, needs a type and a reason, and names the invoice it corrects', async () => {
      await open({ entityId: 'e1', copyOf: original, rectify: true }, [], 'R260001');

      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Rectificativa of invoice 2026-001');
      expect(await (await input(/^Base amount/)).getValue()).toBe('-1000.00');
      await save();
      backend.expectNone({ method: 'POST', url: '/api/v1/entities/e1/incomes' });

      await (await select(/^Type of rectification/)).clickOptions({ text: /^R4/ });
      await (await input(/^Reason/)).setValue('Service cancelled');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body).toMatchObject({
        invoice_number: 'R260001',
        base_amount: '-1000.00',
        rectifies_id: 'i1',
        rectification_code: 'R4',
        rectification_reason: 'Service cancelled',
      });
      req.flush({ ...saved, id: 'i2' });
      await settle();
    });
  });

  describe('foreign currency', () => {
    const RATES = '/api/v1/exchange-rates';
    const POST = { method: 'POST', url: '/api/v1/entities/e1/incomes' } as const;
    const usd: Income = {
      ...saved,
      currency: 'USD',
      original_amount: '1000.00',
      exchange_rate: '1.0840',
      exchange_rate_date: '2026-03-31',
      exchange_rate_source: 'ecb',
      base_amount: '922.51',
      iva_amount: '193.73',
      irpf_withholding_amount: '138.38',
      total_amount: '977.86',
    };
    const text = () => ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
    const hasChanges = () => fixture.componentInstance.hasChanges();

    const lookupFor = (day: string) => backend.expectOne((r) => r.url === RATES && r.params.get('date') === day);
    const convertFor = (amount: string, rate: string) =>
      backend.expectOne(
        (r) => r.url === `${RATES}/convert` && r.params.get('amount') === amount && r.params.get('rate') === rate,
      );
    const noLookup = () => backend.expectNone((r) => r.url === RATES);
    const noConvert = () => backend.expectNone((r) => r.url === `${RATES}/convert`);

    async function answerRate(day: string, rate: string, observed = day): Promise<void> {
      lookupFor(day).flush({ currency: 'USD', requested_date: day, rate_date: observed, rate, source: 'ecb' });
      await settle();
    }

    async function failRate(day: string, status: number): Promise<void> {
      lookupFor(day).flush({ detail: 'no' }, { status, statusText: 'Error' });
      await settle();
    }

    async function answerConvert(amount: string, rate: string, base: string): Promise<void> {
      convertFor(amount, rate).flush({ base_amount: base });
      await settle();
    }

    /** Typing a value that starts a request: the harness would wait for it, so it runs without change detection. */
    async function type(label: RegExp, value: string): Promise<void> {
      await manualChangeDetection(async () => {
        await typeText(label, value);
      });
      await settle();
    }

    async function chooseCurrency(name: string): Promise<void> {
      await manualChangeDetection(async () => {
        const field = await select(/^Currency/);
        await field.open();
        fixture.detectChanges();
        await field.clickOptions({ text: name });
      });
      await settle();
    }

    /** A new income dated `day`, switched to US dollars and given the rate the ECB answers for it. */
    async function newUsd(day = '2026-11-13', rate = '1.0840'): Promise<void> {
      await open({ entityId: 'e1' });
      await (await input(/^Date/)).setValue(day);
      await chooseCurrency('US dollar (USD)');
      await answerRate(day, rate);
    }

    const value = async (label: RegExp) => (await input(label)).getValue();

    describe('on the create page', () => {
      it('starts in euros, with a base amount and none of the foreign-currency fields', async () => {
        await open({ entityId: 'e1' });

        expect(await (await select(/^Currency/)).getValueText()).toBe('Euro (EUR)');
        expect(await value(/^Base amount/)).toBe('');
        for (const label of [/^Exchange rate/, /^Rate date/, /^Rate source/, /^Base amount in euros/]) {
          expect(await loader.getAllHarnesses(MatFormFieldHarness.with({ floatingLabelText: label }))).toHaveLength(0);
        }
        noLookup();
      });

      it('replaces the base amount by an original amount and fills the rate, rate date and source on choosing US dollar', async () => {
        await newUsd('2026-11-13', '1.0840');

        expect(await loader.getAllHarnesses(MatFormFieldHarness.with({ floatingLabelText: /^Base amount$/ }))).toHaveLength(0);
        expect(await value(/^Base amount \(USD\)/)).toBe('');
        expect(await value(/^Exchange rate \(USD per 1 EUR\)/)).toBe('1.0840');
        expect(await value(/^Rate date/)).toBe('2026-11-13');
        expect(await value(/^Rate source/)).toBe('ECB reference rate');
        expect(await value(/^Base amount in euros/)).toBe('');
        expect(hasChanges()).toBe(true); // choosing the currency is the user's change
      });

      it('states the ECB source, the information-only caveat and the rate date in the rate hint', async () => {
        await newUsd();

        expect(await (await formField(/^Exchange rate/)).getTextHints()).toEqual([
          'ECB euro reference rate, published for information purposes only. Converted at the rate date, not the payment date. A draft: check it before filing.',
        ]);
      });

      it('lets the rate date follow the issue date and looks the rate up again', async () => {
        await newUsd('2026-11-13', '1.0840');

        await manualChangeDetection(async () => {
          await (await input(/^Date/)).setValue('2026-11-12');
        });
        await settle();
        await answerRate('2026-11-12', '1.0830');

        expect(await value(/^Rate date/)).toBe('2026-11-12');
        expect(await value(/^Exchange rate/)).toBe('1.0830');
      });

      it('stops following the issue date once the rate date is edited', async () => {
        await newUsd('2026-11-13', '1.0840');
        await manualChangeDetection(async () => {
          await (await input(/^Rate date/)).setValue('2026-11-10');
        });
        await settle();
        await answerRate('2026-11-10', '1.0800');

        await (await input(/^Date/)).setValue('2026-11-16');
        await settle();

        noLookup();
        expect(await value(/^Rate date/)).toBe('2026-11-10');
        expect(await value(/^Exchange rate/)).toBe('1.0800');
      });

      it('shows the observation date and a notice when the rate is the previous working day\'s', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Date/)).setValue('2026-11-14'); // a Saturday
        await chooseCurrency('US dollar (USD)');
        await answerRate('2026-11-14', '1.1052', '2026-11-13');

        expect(await value(/^Exchange rate/)).toBe('1.1052');
        expect(text()).toContain(
          'No rate was published on 14/11/2026: this is the rate of the previous working day, 13/11/2026.',
        );
      });

      it('shows no notice when the rate is the day\'s own', async () => {
        await newUsd('2026-11-13');

        expect(text()).not.toContain('previous working day');
      });

      it('shows the euro base the backend converted from the typed original amount and the rate', async () => {
        await newUsd('2026-11-13', '1.0840');

        await type(/^Base amount \(USD\)/, '1000.00');
        await answerConvert('1000.00', '1.0840', '922.51');

        expect(await value(/^Base amount in euros/)).toBe('€922.51');
      });

      it('asks for no conversion while the amount is empty or the rate is invalid', async () => {
        await newUsd('2026-11-13', '1.0840');
        noConvert();

        await type(/^Exchange rate/, 'abc');
        await type(/^Base amount \(USD\)/, '1000.00');

        noConvert();
        expect(await value(/^Base amount in euros/)).toBe('');
      });

      it('uses the answer for the latest input when the amount changes in a row', async () => {
        await newUsd('2026-11-13', '1.0840');

        await manualChangeDetection(async () => {
          await typeText(/^Base amount \(USD\)/, '1000.00');
        });
        await settle();
        const first = convertFor('1000.00', '1.0840');
        await manualChangeDetection(async () => {
          await typeText(/^Base amount \(USD\)/, '2000.00');
        });
        await settle();
        expect(first.cancelled).toBe(true);
        await answerConvert('2000.00', '1.0840', '1845.02');

        expect(await value(/^Base amount in euros/)).toBe('€1,845.02');
      });

      it('sets the source to manual when the rate is typed, and a later date change does not overwrite it', async () => {
        await newUsd('2026-11-13', '1.0840');
        await type(/^Base amount \(USD\)/, '1000.00');
        await answerConvert('1000.00', '1.0840', '922.51');

        await type(/^Exchange rate/, '1,1');
        await answerConvert('1000.00', '1.1', '909.09');

        expect(await value(/^Rate source/)).toBe('Entered manually');
        expect(await value(/^Base amount in euros/)).toBe('€909.09');
        expect(await (await formField(/^Exchange rate/)).getTextHints()).toEqual(['Rate entered by you: you answer for it.']);

        await (await input(/^Date/)).setValue('2026-11-12');
        await settle();
        noLookup();
        expect(await value(/^Exchange rate/)).toBe('1,1');
      });

      it('refuses a rate with nine decimals, zero or a negative one on the field', async () => {
        await newUsd('2026-11-13', '1.0840');
        await type(/^Base amount \(USD\)/, '1000.00');
        await answerConvert('1000.00', '1.0840', '922.51');

        for (const bad of ['1.084000001', '0', '-1']) {
          await type(/^Exchange rate/, bad);
          await save();
          expect(await (await formField(/^Exchange rate/)).getTextErrors()).toEqual(['Enter a rate above 0 with up to 8 decimals']);
        }
        backend.expectNone(POST);
      });

      it('accepts up to eight decimals with a comma or a dot and sends them in dot form, digits unchanged', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Invoice number/)).setValue('2026-001');
        await (await input(/^Client$/)).setValue('Acme SL');
        await (await input(/^Date/)).setValue('2026-11-13');
        await chooseCurrency('US dollar (USD)');
        await answerRate('2026-11-13', '1.0840');
        await type(/^Base amount \(USD\)/, '1000.00');
        await answerConvert('1000.00', '1.0840', '922.51');
        await type(/^Exchange rate/, '1,08400001');
        await answerConvert('1000.00', '1.08400001', '922.51');
        await save();

        const req = backend.expectOne(POST);
        expect(req.request.body.exchange_rate).toBe('1.08400001');
        expect(req.request.body.exchange_rate_source).toBe('manual');
        req.flush({ ...usd, id: 'new' }, { status: 201, statusText: 'Created' });
        await settle();
      });
    });

    describe('when the rate lookup fails', () => {
      it('says the ECB rate could not be fetched on a 502 and leaves the rate empty and editable', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Date/)).setValue('2026-11-13');
        await chooseCurrency('US dollar (USD)');
        await failRate('2026-11-13', 502);

        expect(text()).toContain('The ECB rate could not be fetched. Type the exchange rate to continue.');
        expect(await value(/^Exchange rate/)).toBe('');
        expect(await (await input(/^Exchange rate/)).isDisabled()).toBe(false);
      });

      it('says no rate was found on a 404', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Date/)).setValue('2026-11-13');
        await chooseCurrency('US dollar (USD)');
        await failRate('2026-11-13', 404);

        expect(text()).toContain('No rate was found for that date. Type one to continue.');
        expect(text()).not.toContain('could not be fetched');
        expect(await value(/^Exchange rate/)).toBe('');
      });

      it('still saves with a typed rate and the manual source', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Invoice number/)).setValue('2026-001');
        await (await input(/^Client$/)).setValue('Acme SL');
        await (await input(/^Date/)).setValue('2026-11-13');
        await chooseCurrency('US dollar (USD)');
        await failRate('2026-11-13', 502);
        await type(/^Base amount \(USD\)/, '1000.00');
        await type(/^Exchange rate/, '1.0840');
        await answerConvert('1000.00', '1.0840', '922.51');
        await save();

        const req = backend.expectOne(POST);
        expect(req.request.body).toEqual({
          invoice_number: '2026-001',
          issue_date: '2026-11-13',
          client_name: 'Acme SL',
          currency: 'USD',
          original_amount: '1000.00',
          exchange_rate: '1.0840',
          exchange_rate_date: '2026-11-13',
          exchange_rate_source: 'manual',
          category: '705',
        });
        req.flush({ ...usd, id: 'new' }, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('tries again when the rate date changes', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Date/)).setValue('2026-11-13');
        await chooseCurrency('US dollar (USD)');
        await failRate('2026-11-13', 502);

        await manualChangeDetection(async () => {
          await (await input(/^Rate date/)).setValue('2026-11-12');
        });
        await settle();
        await answerRate('2026-11-12', '1.0830');

        expect(text()).not.toContain('could not be fetched');
        expect(await value(/^Exchange rate/)).toBe('1.0830');
      });

      it('does not leave the rate of another date behind when a later lookup fails', async () => {
        await newUsd('2026-11-13', '1.0840');

        await manualChangeDetection(async () => {
          await (await input(/^Date/)).setValue('2026-11-12');
        });
        await settle();
        await failRate('2026-11-12', 502);

        expect(await value(/^Exchange rate/)).toBe('');
      });
    });

    describe('saving', () => {
      it('sends the five fields and no base amount, with the observation date as the rate date', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Invoice number/)).setValue('2026-001');
        await (await input(/^Client$/)).setValue('Acme SL');
        await (await input(/^Date/)).setValue('2026-11-14'); // a Saturday
        await chooseCurrency('US dollar (USD)');
        await answerRate('2026-11-14', '1.1052', '2026-11-13');
        await type(/^Base amount \(USD\)/, '1000,00');
        await answerConvert('1000.00', '1.1052', '904.84');
        await save();

        const req = backend.expectOne(POST);
        expect(req.request.body).toEqual({
          invoice_number: '2026-001',
          issue_date: '2026-11-14',
          client_name: 'Acme SL',
          currency: 'USD',
          original_amount: '1000.00',
          exchange_rate: '1.1052',
          exchange_rate_date: '2026-11-13',
          exchange_rate_source: 'ecb',
          category: '705',
        });
        expect(req.request.body).not.toHaveProperty('base_amount');
        const response = { ...usd, id: 'new' };
        req.flush(response, { status: 201, statusText: 'Created' });
        await settle();
        expect(saved$).toHaveBeenCalledWith(response);
      });

      it('requires the original amount and sends nothing without it', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Invoice number/)).setValue('2026-001');
        await (await input(/^Client$/)).setValue('Acme SL');
        await (await input(/^Date/)).setValue('2026-11-13');
        await chooseCurrency('US dollar (USD)');
        await answerRate('2026-11-13', '1.0840');
        await save();

        expect(await (await formField(/^Base amount \(USD\)/)).getTextErrors()).toEqual(['Amount is required']);
        backend.expectNone(POST);
        expect(saved$).not.toHaveBeenCalled();
      });

      it('refuses an original amount of zero', async () => {
        await newUsd('2026-11-13', '1.0840');
        await type(/^Base amount \(USD\)/, '0');
        await answerConvert('0', '1.0840', '0.00');
        await save();

        expect(await (await formField(/^Base amount \(USD\)/)).getTextErrors()).toEqual(['Enter an amount above zero']);
      });

      it('restores the base amount field and request when the currency goes back to euro', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Date/)).setValue('2026-11-13');
        await chooseCurrency('US dollar (USD)');
        await answerRate('2026-11-13', '1.0840');

        await chooseCurrency('Euro (EUR)');

        expect(await loader.getAllHarnesses(MatFormFieldHarness.with({ floatingLabelText: /^Exchange rate/ }))).toHaveLength(0);
        await fillRequired('500.00');
        await save();
        const req = backend.expectOne(POST);
        expect(req.request.body).toEqual({
          invoice_number: '2026-001',
          issue_date: '2026-03-31',
          client_name: 'Acme SL',
          base_amount: '500.00',
          category: '705',
        });
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('is not blocked by a typed base amount that was invalid before switching to US dollar', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Base amount/)).setValue('abc');
        await (await input(/^Invoice number/)).setValue('2026-001');
        await (await input(/^Client$/)).setValue('Acme SL');
        await (await input(/^Date/)).setValue('2026-11-13');
        await chooseCurrency('US dollar (USD)');
        await answerRate('2026-11-13', '1.0840');
        await type(/^Base amount \(USD\)/, '1000.00');
        await answerConvert('1000.00', '1.0840', '922.51');
        await save();

        backend.expectOne(POST).flush({ ...usd, id: 'new' }, { status: 201, statusText: 'Created' });
        await settle();
        expect(saved$).toHaveBeenCalled();
      });
    });

    describe('editing', () => {
      const openUsd = (income: Income = usd) =>
        open({ entityId: 'e1', income }, [], null, [], () => convertFor('1000.00', '1.0840').flush({ base_amount: '922.51' }));

      it('shows the stored currency, original amount, rate, rate date and source and looks no rate up', async () => {
        await openUsd();

        expect(await (await select(/^Currency/)).getValueText()).toBe('US dollar (USD)');
        expect(await value(/^Base amount \(USD\)/)).toBe('1000.00');
        expect(await value(/^Exchange rate/)).toBe('1.0840');
        expect(await value(/^Rate date/)).toBe('2026-03-31');
        expect(await value(/^Rate source/)).toBe('ECB reference rate');
        expect(await value(/^Base amount in euros/)).toBe('€922.51');
        noLookup();
        expect(hasChanges()).toBe(false);
      });

      it('keeps the stored rate when the issue date changes', async () => {
        await openUsd();

        await (await input(/^Date/)).setValue('2026-04-02');
        await settle();

        noLookup();
        expect(await value(/^Exchange rate/)).toBe('1.0840');
        expect(await value(/^Rate date/)).toBe('2026-03-31');
      });

      it('patches the five fields and no base amount', async () => {
        await openUsd();
        await (await input(/^Description/)).setValue('April retainer');
        await save();

        const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
        expect(req.request.body).toMatchObject({
          currency: 'USD',
          original_amount: '1000.00',
          exchange_rate: '1.0840',
          exchange_rate_date: '2026-03-31',
          exchange_rate_source: 'ecb',
          description: 'April retainer',
        });
        expect(req.request.body).not.toHaveProperty('base_amount');
        req.flush(usd);
        await settle();
      });

      it('looks the rate up again when the user changes the rate date of a stored ECB rate', async () => {
        await openUsd();

        await manualChangeDetection(async () => {
          await (await input(/^Rate date/)).setValue('2026-03-30');
        });
        await settle();
        await answerRate('2026-03-30', '1.0900');
        convertFor('1000.00', '1.0900').flush({ base_amount: '917.43' });
        await settle();

        expect(await value(/^Exchange rate/)).toBe('1.0900');
      });

      it('keeps a stored manual rate when the rate date changes, and shows its source', async () => {
        const manual: Income = { ...usd, exchange_rate: '1.1000', exchange_rate_source: 'manual', base_amount: '909.09' };
        await open({ entityId: 'e1', income: manual }, [], null, [], () =>
          convertFor('1000.00', '1.1000').flush({ base_amount: '909.09' }),
        );
        expect(await value(/^Rate source/)).toBe('Entered manually');

        await (await input(/^Rate date/)).setValue('2026-03-30');
        await settle();

        noLookup();
        expect(await value(/^Exchange rate/)).toBe('1.1000');
      });

      it('goes back to euro with a base amount and says so in the patch', async () => {
        await openUsd();

        await chooseCurrency('Euro (EUR)');
        expect(await value(/^Base amount/)).toBe('922.51'); // the converted base is the starting point
        await (await input(/^Base amount/)).setValue('900.00');
        await save();

        const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
        expect(req.request.body.currency).toBe('EUR');
        expect(req.request.body.base_amount).toBe('900.00');
        for (const field of ['original_amount', 'exchange_rate', 'exchange_rate_date', 'exchange_rate_source']) {
          expect(req.request.body).not.toHaveProperty(field);
        }
        req.flush({ ...saved, base_amount: '900.00' });
        await settle();
      });

      it('moves a euro income to US dollars with every foreign field', async () => {
        await open({ entityId: 'e1', income: saved });

        await chooseCurrency('US dollar (USD)');
        await answerRate('2026-03-31', '1.0840'); // the rate date follows the issue date
        await type(/^Base amount \(USD\)/, '1000.00');
        await answerConvert('1000.00', '1.0840', '922.51');
        await save();

        const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
        expect(req.request.body).toMatchObject({
          currency: 'USD',
          original_amount: '1000.00',
          exchange_rate: '1.0840',
          exchange_rate_date: '2026-03-31',
          exchange_rate_source: 'ecb',
        });
        expect(req.request.body).not.toHaveProperty('base_amount');
        req.flush(usd);
        await settle();
      });
    });

    describe('copying', () => {
      /** Opening a copy asks for the rate of today (2026-06-15, pinned), not the source's, then converts the amount. */
      const openCopy = (source: Income) =>
        open({ entityId: 'e1', copyOf: source }, [], '260012', [], async () => {
          await answerRate('2026-06-15', '1.1200');
          convertFor('1000.00', '1.1200').flush({ base_amount: '892.86' });
          await settle();
        });

      it('keeps the currency and the original amount and asks for the rate of today, not the source\'s', async () => {
        await openCopy({ ...usd, issue_date: '2026-03-31' });

        expect(await (await select(/^Currency/)).getValueText()).toBe('US dollar (USD)');
        expect(await value(/^Base amount \(USD\)/)).toBe('1000.00');
        expect(await value(/^Exchange rate/)).toBe('1.1200');
        expect(await value(/^Rate date/)).toBe('2026-06-15');
        expect(await value(/^Base amount in euros/)).toBe('€892.86');
      });

      it('is not an unsaved change until the user touches something, and typing an amount is one', async () => {
        await openCopy(usd);
        expect(hasChanges()).toBe(false);

        await type(/^Base amount \(USD\)/, '2000.00');
        convertFor('2000.00', '1.1200').flush({ base_amount: '1785.71' });
        await settle();

        expect(hasChanges()).toBe(true);
      });

      it('creates with the copied currency and amount, the new rate and the manual or ECB source of that rate', async () => {
        await openCopy(usd);
        await save();

        const req = backend.expectOne(POST);
        expect(req.request.body).toMatchObject({
          invoice_number: '260012',
          issue_date: '2026-06-15',
          currency: 'USD',
          original_amount: '1000.00',
          exchange_rate: '1.1200',
          exchange_rate_date: '2026-06-15',
          exchange_rate_source: 'ecb',
        });
        expect(req.request.body).not.toHaveProperty('base_amount');
        req.flush({ ...usd, id: 'new' }, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('lets a copy of a euro income start in euros, as before', async () => {
        await open({ entityId: 'e1', copyOf: saved }, [], '260012');

        expect(await (await select(/^Currency/)).getValueText()).toBe('Euro (EUR)');
        noLookup();
        expect(hasChanges()).toBe(false);
      });
    });

    describe('in Spanish', () => {
      beforeEach(() => localStorage.removeItem(LOCALE_KEY));

      it('words the fields, the caveat and the rate with a comma', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Fecha/)).setValue('2026-11-13');
        await manualChangeDetection(async () => {
          const field = await select(/^Divisa/);
          await field.open();
          fixture.detectChanges();
          await field.clickOptions({ text: 'Dólar estadounidense (USD)' });
        });
        await settle();
        await answerRate('2026-11-13', '1.0840');

        expect(await value(/^Base imponible \(USD\)/)).toBe('');
        expect(await value(/^Tipo de cambio \(USD por 1 EUR\)/)).toBe('1,0840');
        expect(await value(/^Fecha del tipo de cambio/)).toBe('2026-11-13');
        expect(await value(/^Origen del tipo/)).toBe('Tipo de referencia del ECB');
        expect(await (await formField(/^Tipo de cambio/)).getTextHints()).toEqual([
          'Tipo de referencia del ECB, publicado solo a título informativo. Se convierte a la fecha del tipo, no a la del pago o cobro. Es un borrador: compruébalo antes de presentar.',
        ]);
        expect(await (await formField(/^Base imponible en euros/)).getTextHints()).toEqual([]);

        await type(/^Base imponible \(USD\)/, '1000,00');
        await answerConvert('1000.00', '1.0840', '922.51');
        expect(await value(/^Base imponible en euros/)).toBe('922,51 €');
        await type(/^Tipo de cambio/, '1,1');
        await answerConvert('1000.00', '1.1', '909.09');
        expect(await value(/^Origen del tipo/)).toBe('Introducido a mano');
      });

      it('words the failure messages and the previous-day notice', async () => {
        await open({ entityId: 'e1' });
        await (await input(/^Fecha/)).setValue('2026-11-14');
        await manualChangeDetection(async () => {
          const field = await select(/^Divisa/);
          await field.open();
          fixture.detectChanges();
          await field.clickOptions({ text: 'Dólar estadounidense (USD)' });
        });
        await settle();
        await answerRate('2026-11-14', '1.1052', '2026-11-13');
        expect(text()).toContain('No hay tipo publicado el 14/11/2026: se usa el del día hábil anterior, 13/11/2026.');

        await manualChangeDetection(async () => {
          await (await input(/^Fecha del tipo/)).setValue('2026-11-12');
        });
        await settle();
        await failRate('2026-11-12', 502);
        expect(text()).toContain('No se pudo obtener el tipo del ECB. Escribe el tipo de cambio para continuar.');

        await manualChangeDetection(async () => {
          await (await input(/^Fecha del tipo/)).setValue('2026-11-11');
        });
        await settle();
        await failRate('2026-11-11', 404);
        expect(text()).toContain('No se encontró ningún tipo para esa fecha. Escribe uno para continuar.');
      });
    });
  });
});
