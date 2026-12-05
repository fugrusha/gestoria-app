import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatAutocompleteHarness } from '@angular/material/autocomplete/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatCheckboxHarness } from '@angular/material/checkbox/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { type Mock, vi } from 'vitest';
import { ExpenseForm } from './expense-form';
import { Expense } from './expenses-data';
import { Contact } from '../contacts/contacts-data';
import { LOCALE_KEY } from '../core/storage-keys';

// The specs read the English copy; Spanish, the default, is covered where it matters.
beforeEach(() => localStorage.setItem(LOCALE_KEY, 'en'));

const saved: Expense = {
  currency: 'EUR',
  original_amount: null,
  exchange_rate: null,
  exchange_rate_date: null,
  exchange_rate_source: null,
  id: 'x1',
  entity_id: 'e1',
  category: '621',
  provider_name: 'Landlord SL',
  provider_tax_id: null,
  description: null,
  expense_date: '2026-03-31',
  base_amount: '1234.50',
  iva_rate: '21.00',
  deductible_percentage: '100.00',
  operation_type: 'taxable',
  invoice_type: 'F1',
  iva_amount: '259.25',
  deductible_base_amount: '1234.50',
  total_amount: '1493.75',
  asset_id: null,
};

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

/** What the page hands the form: the entity and, to edit, the stored gasto. */
interface FormInputs {
  entityId: string;
  expense?: Expense;
  /** The gasto a new one is copied from; the form is still a create form. */
  copyOf?: Expense;
}

describe('ExpenseForm', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<ExpenseForm>;
  let loader: HarnessLoader;
  let saved$: Mock<(expense: Expense) => void>;
  let cancelled: Mock<() => void>;

  async function open(data: FormInputs, contacts: Contact[] = []): Promise<void> {
    saved$ = vi.fn<(expense: Expense) => void>();
    cancelled = vi.fn<() => void>();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ExpenseForm);
    fixture.componentRef.setInput('entityId', data.entityId);
    if (data.expense) {
      fixture.componentRef.setInput('expense', data.expense);
    }
    if (data.copyOf) {
      fixture.componentRef.setInput('copyOf', data.copyOf);
    }
    fixture.componentInstance.saved.subscribe(saved$);
    fixture.componentInstance.cancelled.subscribe(cancelled);
    loader = TestbedHarnessEnvironment.loader(fixture);
    // not whenStable() yet: it waits for pending HTTP, and the contact picker's request is flushed here
    await settle();
    if (!data.expense) {
      backend.expectOne('/api/v1/entities/e1/contacts').flush(contacts);
    }
    await fixture.whenStable();
  }

  const formField = (label: RegExp) => loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
  const formFieldOrNull = (label: RegExp) => loader.getHarnessOrNull(MatFormFieldHarness.with({ floatingLabelText: label }));
  const input = async (label: RegExp) => (await (await formField(label)).getControl()) as MatInputHarness;
  const select = async (label: RegExp) => (await (await formField(label)).getControl()) as MatSelectHarness;
  const button = (text: string) => loader.getHarness(MatButtonHarness.with({ text }));

  async function fillRequired(base = '1234.50'): Promise<void> {
    const category = await select(/^Category/);
    await category.open();
    await category.clickOptions({ text: /^621\./ });
    await (await input(/^Provider$/)).setValue('Landlord SL');
    await (await input(/^Date/)).setValue('2026-03-31');
    await (await input(/^Base amount/)).setValue(base);
  }

  async function save(): Promise<void> {
    await (await button('Save')).click();
    await settle();
  }

  afterEach(() => backend.verify());

  describe('creating', () => {
    beforeEach(() => open({ entityId: 'e1' }));

    it('requires category, provider, date and base amount and sends nothing otherwise', async () => {
      await save();

      for (const [label, message] of [
        [/^Category/, 'Category is required'],
        [/^Provider$/, 'Provider is required'],
        [/^Date/, 'Date is required'],
        [/^Base amount/, 'Base amount is required'],
      ] as const) {
        expect(await (await formField(label)).getTextErrors()).toEqual([message]);
      }
      backend.expectNone(() => true);
      expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
    });

    it('creates with only the required fields so the backend supplies its defaults', async () => {
      await fillRequired();
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
      expect(req.request.body).toEqual({
        category: '621',
        provider_name: 'Landlord SL',
        expense_date: '2026-03-31',
        base_amount: '1234.50',
        invoice_type: 'F1',
      });
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
      expect(saved$).toHaveBeenCalledWith(saved);
    });

    it('sends every field the user set, with money as strings', async () => {
      await fillRequired('1234.50');
      await (await input(/^Provider tax id/)).setValue('B12345678');
      await (await input(/^Description/)).setValue('Office rent');
      await (await input(/^IVA rate/)).setValue('10');
      await (await input(/^Deductible/)).setValue('50');
      const operation = await select(/^Operation type/);
      await operation.open();
      await operation.clickOptions({ text: 'Taxable' });
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
      expect(req.request.body).toEqual({
        category: '621',
        provider_name: 'Landlord SL',
        provider_tax_id: 'B12345678',
        description: 'Office rent',
        expense_date: '2026-03-31',
        base_amount: '1234.50',
        invoice_type: 'F1',
        iva_rate: '10',
        deductible_percentage: '50',
        operation_type: 'taxable',
      });
      expect(typeof req.request.body.base_amount).toBe('string');
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('accepts a comma as the decimal separator and sends the dot form with its digits unchanged', async () => {
      await fillRequired('1234,5');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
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

    it('rejects a percentage above 100', async () => {
      await fillRequired();
      await (await input(/^IVA rate/)).setValue('150');
      await save();

      expect(await (await formField(/^IVA rate/)).getTextErrors()).toEqual(['Enter a percentage from 0 to 100']);
      backend.expectNone(() => true);
    });

    it('stays open with the input intact and shows the rejection when the backend answers 422', async () => {
      await fillRequired('1234.50');
      await save();

      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' })
        .flush({ detail: [{ loc: ['body', 'base_amount'], msg: 'Input should be a valid decimal' }] }, { status: 422, statusText: 'Unprocessable' });
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('base_amount: Input should be a valid decimal');
      expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
      expect(await (await input(/^Provider$/)).getValue()).toBe('Landlord SL');
      expect(await (await input(/^Base amount/)).getValue()).toBe('1234.50');
      expect(await (await select(/^Category/)).getValueText()).toBe('621. Rentals and royalties (rental costs)');
    });

    it('offers exactly the backend\'s 32 gasto accounts, grouped under headings that cannot be chosen', async () => {
      const category = await select(/^Category/);
      await category.open();

      const groups = await category.getOptionGroups();
      expect(await Promise.all(groups.map((g) => g.getLabelText()))).toEqual([
        '60. Purchases',
        '62. External services',
        '63. Taxes',
        '64. Personnel expenses',
        '66. Financial expenses',
        '68. Amortization charges',
      ]);
      expect(await Promise.all(groups.map(async (g) => (await g.getOptions()).length))).toEqual([3, 16, 1, 6, 3, 3]);
      const labels = await Promise.all((await category.getOptions()).map((o) => o.getText()));
      expect(labels).toHaveLength(32);
      expect(labels.slice(0, 4)).toEqual([
        '600. Purchases of goods (materials)',
        '602. Other supplies',
        '607. Work carried out by other companies (not independent professionals)',
        '621. Rentals and royalties (rental costs)',
      ]);
      expect(labels).toContain('6294. IT equipment');
      expect(labels.slice(-3)).toEqual([
        '680. Amortization of intangible assets',
        '681. Amortization of tangible assets',
        '682. Amortization of investment property',
      ]);
      await category.close();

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

    describe('invoice number, provider country and invoice type', () => {
      const chooseCountry = async (name: string) => {
        const country = await select(/^Provider country/);
        await country.open();
        await country.clickOptions({ text: name });
      };
      const chooseType = async (name: string) => {
        const type = await select(/^Invoice type/);
        await type.open();
        await type.clickOptions({ text: name });
      };

      it('preselects the full invoice and leaves the number and country empty', async () => {
        expect(await (await select(/^Invoice type/)).getValueText()).toBe('Full invoice (F1)');
        expect(await (await input(/^Invoice number/)).getValue()).toBe('');
        expect(await (await select(/^Provider country/)).getValueText()).toBe('No country');
      });

      it('sends the number, the country and the type the user chose', async () => {
        await fillRequired('148.66');
        await (await input(/^Invoice number/)).setValue('  781209600187 ');
        await chooseCountry('Ireland');
        await (await input(/^Provider tax id/)).setValue('IE9740425P');
        await chooseType('Simplified invoice (F2)');
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
        expect(req.request.body).toEqual({
          category: '621',
          provider_name: 'Landlord SL',
          provider_tax_id: 'IE9740425P',
          provider_country: 'IE',
          invoice_number: '781209600187',
          invoice_type: 'F2',
          expense_date: '2026-03-31',
          base_amount: '148.66',
        });
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('sends neither number nor country when they are left alone', async () => {
        await fillRequired();
        await (await input(/^Invoice number/)).setValue('   ');
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
        expect(req.request.body).not.toHaveProperty('invoice_number');
        expect(req.request.body).not.toHaveProperty('provider_country');
        expect(req.request.body.invoice_type).toBe('F1');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('offers the invoice types the backend accepts, and nothing else', async () => {
        const type = await select(/^Invoice type/);
        await type.open();
        expect(await Promise.all((await type.getOptions()).map((o) => o.getText()))).toEqual(['Full invoice (F1)', 'Simplified invoice (F2)']);
      });

      it('lists the EU member states first and then the other countries', async () => {
        const country = await select(/^Provider country/);
        await country.open();

        const groups = await country.getOptionGroups();
        expect(await Promise.all(groups.map((group) => group.getLabelText()))).toEqual(['European Union', 'Other countries']);
        const eu = await Promise.all((await groups[0].getOptions()).map((o) => o.getText()));
        const rest = await Promise.all((await groups[1].getOptions()).map((o) => o.getText()));
        expect(eu).toHaveLength(27);
        expect(eu).toContain('Ireland');
        expect(eu).not.toContain('United States');
        expect(rest).toContain('United States');
      });

      it('hints the VAT prefix of an EU country other than Spain, and only then', async () => {
        const hints = async () => (await formField(/^Provider tax id/)).getTextHints();
        expect(await hints()).toEqual([]);

        await chooseCountry('Ireland');
        expect(await hints()).toEqual(['Starts with IE']);

        await chooseCountry('Greece');
        expect(await hints()).toEqual(['Starts with EL']);

        await chooseCountry('Spain');
        expect(await hints()).toEqual([]);

        await chooseCountry('United States');
        expect(await hints()).toEqual([]);
      });

      it('stays open with the input intact when the backend rejects a mismatching VAT number', async () => {
        await fillRequired();
        await chooseCountry('Germany');
        await (await input(/^Provider tax id/)).setValue('FR12345678901');
        await (await input(/^Invoice number/)).setValue('A-1');
        await save();

        backend
          .expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' })
          .flush(
            { detail: [{ loc: ['body'], msg: 'Value error, provider_tax_id must start with the VAT prefix of provider_country' }] },
            { status: 422, statusText: 'Unprocessable' },
          );
        await settle();
        await fixture.whenStable();

        expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('must start with the VAT prefix');
        expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
        expect(await (await select(/^Provider country/)).getValueText()).toBe('Germany');
        expect(await (await input(/^Provider tax id/)).getValue()).toBe('FR12345678901');
        expect(await (await input(/^Invoice number/)).getValue()).toBe('A-1');
      });
    });
  });

  describe('editing a gasto with an invoice number, a country and a simplified invoice', () => {
    const stored: Expense = { ...saved, provider_country: 'US', provider_tax_id: 'PMB 90375', invoice_number: 'INV-1407', invoice_type: 'F2' };
    beforeEach(() => open({ entityId: 'e1', expense: stored }));

    it('shows the stored number, country and type', async () => {
      expect(await (await input(/^Invoice number/)).getValue()).toBe('INV-1407');
      expect(await (await select(/^Provider country/)).getValueText()).toBe('United States');
      expect(await (await select(/^Invoice type/)).getValueText()).toBe('Simplified invoice (F2)');
    });

    it('sends them unchanged when only the amount is edited', async () => {
      await (await input(/^Base amount/)).setValue('99.90');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/expenses/x1' });
      expect(req.request.body).toMatchObject({ provider_country: 'US', invoice_number: 'INV-1407', invoice_type: 'F2' });
      req.flush({ ...stored, base_amount: '99.90' });
      await settle();
    });

    it('sends an emptied number and an unchosen country as null so both are cleared', async () => {
      await (await input(/^Invoice number/)).setValue('');
      const country = await select(/^Provider country/);
      await country.open();
      await country.clickOptions({ text: 'No country' });
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/expenses/x1' });
      expect(req.request.body.invoice_number).toBeNull();
      expect(req.request.body.provider_country).toBeNull();
      expect(req.request.body.invoice_type).toBe('F2');
      const cleared = { ...stored, invoice_number: null, provider_country: null };
      req.flush(cleared);
      await settle();
      expect(saved$).toHaveBeenCalledWith(cleared);
    });

    it('offers no contact picker', async () => {
      expect(await loader.getHarnessOrNull(MatAutocompleteHarness)).toBeNull();
    });
  });

  describe('editing', () => {
    beforeEach(() => open({ entityId: 'e1', expense: saved }));

    it('shows the stored values', async () => {
      expect(await (await select(/^Category/)).getValueText()).toBe('621. Rentals and royalties (rental costs)');
      expect(await (await input(/^Provider$/)).getValue()).toBe('Landlord SL');
      expect(await (await input(/^Date/)).getValue()).toBe('2026-03-31');
      expect(await (await input(/^Base amount/)).getValue()).toBe('1234.50');
      expect(await (await input(/^IVA rate/)).getValue()).toBe('21.00');
      expect(await (await input(/^Deductible/)).getValue()).toBe('100.00');
      expect(await (await select(/^Operation type/)).getValueText()).toBe('Taxable');
    });

    it('patches the gasto under its entity with the changed amount', async () => {
      await (await input(/^Base amount/)).setValue('99.90');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/expenses/x1' });
      expect(req.request.body).toMatchObject({ base_amount: '99.90', provider_name: 'Landlord SL', iva_rate: '21.00' });
      expect(req.request.body.provider_tax_id).toBeNull();
      expect(typeof req.request.body.base_amount).toBe('string');
      const updated = { ...saved, base_amount: '99.90' };
      req.flush(updated);
      await settle();
      expect(saved$).toHaveBeenCalledWith(updated);
    });

    it('does not offer a "default" operation type and requires the rates when editing', async () => {
      await (await input(/^IVA rate/)).setValue('');
      await save();

      expect(await (await formField(/^IVA rate/)).getTextErrors()).toEqual(['IVA rate is required']);
      backend.expectNone(() => true);
      const operation = await select(/^Operation type/);
      await operation.open();
      expect(await Promise.all((await operation.getOptions()).map((o) => o.getText()))).not.toContain('Default (taxable)');
    });

    it('leaves the gasto unchanged when cancelled', async () => {
      await (await input(/^Base amount/)).setValue('5');
      await (await button('Cancel')).click();

      backend.expectNone(() => true);
      expect(cancelled).toHaveBeenCalledTimes(1);
      expect(saved$).not.toHaveBeenCalled();
    });
  });

  describe('contact picker', () => {
    const telefonica: Contact = {
      id: 'c1',
      entity_id: 'e1',
      name: 'Telefónica',
      tax_id: 'A82018474',
      country: 'ES',
      default_category: '628',
      default_iva_rate: '21.00',
      default_deductible_percentage: '50.00',
      default_operation_type: 'taxable',
      default_description: 'Mobile line',
      income_count: 0,
      expense_count: 0,
    };
    const plain: Contact = { id: 'c2', entity_id: 'e1', name: 'Corner Shop', tax_id: null, country: null, income_count: 0, expense_count: 0 };
    const other: Contact = { id: 'c3', entity_id: 'e1', name: 'Cloud Inc', tax_id: 'US123', country: 'US', income_count: 0, expense_count: 0 };

    const picker = () => loader.getHarness(MatAutocompleteHarness);
    const optionTexts = async () => Promise.all((await (await picker()).getOptions()).map((option) => option.getText()));
    const pick = async (name: string) => (await picker()).selectOption({ text: new RegExp(`^${name}`) });

    async function fillRest(): Promise<void> {
      await (await input(/^Date/)).setValue('2026-03-31');
      await (await input(/^Base amount/)).setValue('100.00');
    }

    describe('searching', () => {
      beforeEach(() => open({ entityId: 'e1' }, [telefonica, plain, other]));

      it("offers the entity's contacts and narrows them by what is typed, by name or tax id", async () => {
        const field = await picker();
        await field.focus();
        expect(await optionTexts()).toEqual(['Telefónica · A82018474', 'Corner Shop', 'Cloud Inc · US123']);

        await field.enterText('cloud');
        expect(await optionTexts()).toEqual(['Cloud Inc · US123']);
        await field.clear();
        await field.enterText('A8201');
        expect(await optionTexts()).toEqual(['Telefónica · A82018474']);
      });

      it('fills the provider fields from the contact and leaves them editable', async () => {
        await pick('Telefónica');

        expect(await (await input(/^Provider$/)).getValue()).toBe('Telefónica');
        expect(await (await input(/^Provider tax id/)).getValue()).toBe('A82018474');

        await (await input(/^Provider$/)).setValue('Telefónica Móviles');
        expect(await (await input(/^Provider$/)).getValue()).toBe('Telefónica Móviles');
      });

      it("shows the contact's defaults in the form before anything is submitted", async () => {
        await pick('Telefónica');

        expect(await (await select(/^Category/)).getValueText()).toBe('628. Utilities (water, electricity, gas)');
        expect(await (await input(/^IVA rate/)).getValue()).toBe('21.00');
        expect(await (await input(/^Deductible/)).getValue()).toBe('50.00');
        expect(await (await select(/^Operation type/)).getValueText()).toBe('Taxable');
        expect(await (await input(/^Description/)).getValue()).toBe('Mobile line');
        backend.expectNone(() => true);
      });

      it('creates the gasto with the contact id and the values shown in the form', async () => {
        await pick('Telefónica');
        await fillRest();
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
        expect(req.request.body).toEqual({
          contact_id: 'c1',
          category: '628',
          provider_name: 'Telefónica',
          provider_tax_id: 'A82018474',
          provider_country: 'ES',
          description: 'Mobile line',
          expense_date: '2026-03-31',
          base_amount: '100.00',
          invoice_type: 'F1',
          iva_rate: '21.00',
          deductible_percentage: '50.00',
          operation_type: 'taxable',
        });
        req.flush({ ...saved, contact_id: 'c1' }, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('saves a changed pre-filled category, not the contact\'s default', async () => {
        await pick('Telefónica');
        await fillRest();
        const category = await select(/^Category/);
        await category.open();
        await category.clickOptions({ text: /^621\./ });
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
        expect(req.request.body.category).toBe('621');
        expect(req.request.body.contact_id).toBe('c1');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('leaves category, rates and description alone when the contact has no defaults', async () => {
        await (await input(/^IVA rate/)).setValue('10');
        await (await input(/^Description/)).setValue('Typed first');
        await pick('Corner Shop');

        expect(await (await input(/^Provider$/)).getValue()).toBe('Corner Shop');
        expect(await (await input(/^IVA rate/)).getValue()).toBe('10');
        expect(await (await input(/^Deductible/)).getValue()).toBe('');
        expect(await (await select(/^Category/)).getValueText()).toBe('');
        expect(await (await input(/^Description/)).getValue()).toBe('Typed first');
      });

      it('replaces the identity and the link when a second contact is picked', async () => {
        await pick('Telefónica');
        // search again by typing over the name (an emptied box would drop the link instead)
        const host = await (await picker()).host();
        await host.setInputValue('Corner');
        await host.dispatchEvent('input');
        await pick('Corner Shop');

        expect(await (await input(/^Provider$/)).getValue()).toBe('Corner Shop');
        expect(await (await input(/^Provider tax id/)).getValue()).toBe('');

        await fillRest();
        await save();
        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
        expect(req.request.body.contact_id).toBe('c2');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('drops the link but keeps the filled-in values when the picker is emptied', async () => {
        await pick('Telefónica');
        await (await picker()).clear();
        await fillRest();
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
        expect(req.request.body.contact_id).toBeUndefined();
        expect(req.request.body.provider_name).toBe('Telefónica');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });

      it('creates without a link when the provider is typed by hand', async () => {
        const category = await select(/^Category/);
        await category.open();
        await category.clickOptions({ text: /^621\./ });
        await (await input(/^Provider$/)).setValue('Typed Provider');
        await fillRest();
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
        expect(req.request.body.contact_id).toBeUndefined();
        expect(req.request.body.provider_name).toBe('Typed Provider');
        req.flush(saved, { status: 201, statusText: 'Created' });
        await settle();
      });
    });

    describe('without contacts', () => {
      beforeEach(() => open({ entityId: 'e1' }));

      it('says there are none and leaves the provider fields working', async () => {
        expect(await (await formField(/^Contact/)).getTextHints()).toEqual(['You have no contacts yet. Add them under Contacts.']);
        const field = await picker();
        await field.focus();
        expect(await field.isOpen()).toBe(false);

        await (await input(/^Provider$/)).setValue('By hand');
        expect(await (await input(/^Provider$/)).getValue()).toBe('By hand');
      });
    });

    describe('editing', () => {
      beforeEach(() => open({ entityId: 'e1', expense: { ...saved, contact_id: 'c1' } }));

      it('offers no picker and keeps the link without resending it', async () => {
        expect(await loader.getAllHarnesses(MatAutocompleteHarness)).toHaveLength(0);
        backend.expectNone(() => true);

        await save();

        const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/expenses/x1' });
        expect('contact_id' in req.request.body).toBe(false);
        req.flush({ ...saved, contact_id: 'c1' });
        await settle();
      });
    });

    describe('provider country', () => {
      const linkedin: Contact = { id: 'c4', entity_id: 'e1', name: 'LinkedIn Ireland', tax_id: 'IE9740425P', country: 'IE', income_count: 0, expense_count: 0 };
      beforeEach(() => open({ entityId: 'e1' }, [telefonica, plain, other, linkedin]));

      it("fills the country from the contact's and leaves it editable", async () => {
        await pick('LinkedIn Ireland');

        const country = await select(/^Provider country/);
        expect(await country.getValueText()).toBe('Ireland');
        expect(await (await formField(/^Provider tax id/)).getTextHints()).toEqual(['Starts with IE']);

        await country.open();
        await country.clickOptions({ text: 'France' });
        expect(await country.getValueText()).toBe('France');
      });

      it('leaves the country empty for a contact without one', async () => {
        await pick('Corner Shop');

        expect(await (await select(/^Provider country/)).getValueText()).toBe('No country');
      });

      it('replaces an earlier country when another contact is picked', async () => {
        await pick('LinkedIn Ireland');
        const host = await (await picker()).host();
        await host.setInputValue('Cloud');
        await host.dispatchEvent('input');
        await pick('Cloud Inc');

        expect(await (await select(/^Provider country/)).getValueText()).toBe('United States');
      });

      it('sends the country along with the contact id and the provider values', async () => {
        await pick('LinkedIn Ireland');
        const category = await select(/^Category/);
        await category.open();
        await category.clickOptions({ text: /^621\./ });
        await fillRest();
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
        expect(req.request.body).toMatchObject({
          contact_id: 'c4',
          provider_name: 'LinkedIn Ireland',
          provider_tax_id: 'IE9740425P',
          provider_country: 'IE',
        });
        req.flush({ ...saved, contact_id: 'c4' }, { status: 201, statusText: 'Created' });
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
  describe('amortizing a purchase', () => {
    const toggle = () => loader.getHarnessOrNull(MatCheckboxHarness.with({ label: /amortized/i }));
    const note = () => (fixture.nativeElement as HTMLElement).querySelector('.amortize-note')?.textContent ?? '';
    const post = () => backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });

    beforeEach(() => open({ entityId: 'e1' }));

    it('is off by default and then sends no asset details', async () => {
      await fillRequired('1500.00');
      expect(await (await toggle())?.isChecked()).toBe(false);
      expect(await formFieldOrNull(/^Annual amortization/)).toBeNull();
      await save();

      const req = post();
      expect('asset' in req.request.body).toBe(false);
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('shows the amortization fields when chosen, with monthly preselected and the gasto date as start', async () => {
      await fillRequired('1500.00');
      await (await toggle())?.check();

      expect(await (await input(/^Annual amortization/)).getValue()).toBe('');
      expect(await (await select(/^Amortization method/)).getValueText()).toBe('Monthly');
      expect(await (await input(/^Start of depreciation/)).getValue()).toBe('2026-03-31');
    });

    it('keeps the start of depreciation the user set when the date changes later', async () => {
      await fillRequired('1500.00');
      await (await toggle())?.check();
      await (await input(/^Start of depreciation/)).setValue('2026-04-05');
      await (await input(/^Date/)).setValue('2026-03-30');

      expect(await (await input(/^Start of depreciation/)).getValue()).toBe('2026-04-05');
    });

    it('follows the gasto date while the user has not set its own', async () => {
      await fillRequired('1500.00');
      await (await toggle())?.check();
      await (await input(/^Date/)).setValue('2026-03-30');

      expect(await (await input(/^Start of depreciation/)).getValue()).toBe('2026-03-30');
    });

    it('saves the gasto and the amortization in one request, money as strings', async () => {
      await fillRequired('1500.00');
      await (await toggle())?.check();
      await (await input(/^Annual amortization/)).setValue('300,00');
      await save();

      const req = post();
      expect(req.request.body).toEqual({
        category: '621',
        provider_name: 'Landlord SL',
        expense_date: '2026-03-31',
        base_amount: '1500.00',
        invoice_type: 'F1',
        asset: { annual_amortization_amount: '300.00', amortization_method: 'monthly', acquisition_date: '2026-03-31' },
      });
      expect(typeof req.request.body.asset.annual_amortization_amount).toBe('string');
      req.flush({ ...saved, asset_id: 'a1' }, { status: 201, statusText: 'Created' });
      await settle();
      expect(saved$).toHaveBeenCalledWith({ ...saved, asset_id: 'a1' });
    });

    it('sends the chosen method and start of depreciation', async () => {
      await fillRequired('1500.00');
      await (await toggle())?.check();
      await (await input(/^Annual amortization/)).setValue('300');
      const method = await select(/^Amortization method/);
      await method.open();
      await method.clickOptions({ text: 'Quarterly' });
      await (await input(/^Start of depreciation/)).setValue('2026-04-02');
      await save();

      const req = post();
      expect(req.request.body.asset).toEqual({
        annual_amortization_amount: '300',
        amortization_method: 'quarterly',
        acquisition_date: '2026-04-02',
      });
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('requires the annual amortization once chosen and sends nothing otherwise', async () => {
      await fillRequired('1500.00');
      await (await toggle())?.check();
      await save();

      expect(await (await formField(/^Annual amortization/)).getTextErrors()).toEqual(['Annual amortization is required']);
      backend.expectNone(() => true);
      expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
    });

    it('rejects an annual amortization above the base amount', async () => {
      await fillRequired('1500.00');
      await (await toggle())?.check();
      await (await input(/^Annual amortization/)).setValue('1500.01');
      await save();

      expect(await (await formField(/^Annual amortization/)).getTextErrors()).toEqual([
        'Annual amortization cannot exceed the acquisition cost',
      ]);
      backend.expectNone(() => true);
    });

    it('ignores a hidden, invalid amortization once the choice is off', async () => {
      await fillRequired('1500.00');
      const choice = await toggle();
      await choice?.check();
      await (await input(/^Annual amortization/)).setValue('abc');
      await choice?.uncheck();
      await save();

      const req = post();
      expect('asset' in req.request.body).toBe(false);
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('stays open with the input intact when the backend rejects the combined request', async () => {
      await fillRequired('1500.00');
      await (await toggle())?.check();
      await (await input(/^Annual amortization/)).setValue('300');
      await save();

      post().flush({ detail: 'annual_amortization_amount cannot exceed acquisition_cost' }, { status: 422, statusText: 'Unprocessable' });
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('cannot exceed');
      expect(saved$).not.toHaveBeenCalled();
      expect(cancelled).not.toHaveBeenCalled();
      expect(await (await toggle())?.isChecked()).toBe(true);
      expect(await (await input(/^Annual amortization/)).getValue()).toBe('300');
      expect(await (await input(/^Base amount/)).getValue()).toBe('1500.00');
    });

    it('is available for a taxable gasto at 100% in an ordinary category', async () => {
      await fillRequired('1500.00');
      await (await input(/^Deductible/)).setValue('100');
      const operation = await select(/^Operation type/);
      await operation.open();
      await operation.clickOptions({ text: 'Taxable' });

      expect(await toggle()).not.toBeNull();
    });

    it('is unavailable below 100% deductible and says what to do instead', async () => {
      await fillRequired('1500.00');
      await (await input(/^Deductible/)).setValue('50');

      expect(await toggle()).toBeNull();
      expect(note()).toContain('enter it in Bienes with its cost including IVA');
    });

    it('is unavailable for an operation type that is not taxable, and the choice is cleared', async () => {
      await fillRequired('1500.00');
      await (await toggle())?.check();
      await (await input(/^Annual amortization/)).setValue('300');
      const operation = await select(/^Operation type/);
      await operation.open();
      await operation.clickOptions({ text: 'Exempt' });

      expect(await toggle()).toBeNull();
      expect(await formFieldOrNull(/^Annual amortization/)).toBeNull();

      await save();
      const req = post();
      expect('asset' in req.request.body).toBe(false);
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('comes back unchecked when the gasto qualifies again', async () => {
      await fillRequired('1500.00');
      await (await toggle())?.check();
      const deductible = await input(/^Deductible/);
      await deductible.setValue('50');
      await deductible.setValue('100');

      expect(await (await toggle())?.isChecked()).toBe(false);
    });

    it.each(['680', '681', '682'])('is unavailable in the amortization account %s', async (account) => {
      await fillRequired('1500.00');
      const category = await select(/^Category/);
      await category.open();
      await category.clickOptions({ text: new RegExp(`^${account}\\.`) });

      expect(await toggle()).toBeNull();
      expect(note()).toContain('amortization account (680, 681 or 682) cannot be amortized from here');
    });

    it('is available in account 6293 and in a neighbouring account that is not an amortization one', async () => {
      await fillRequired('1500.00');
      const category = await select(/^Category/);
      await category.open();
      await category.clickOptions({ text: /^6293\./ });

      expect(await toggle()).not.toBeNull();
    });

    it('is cleared when the category changes to an amortization account', async () => {
      await fillRequired('1500.00');
      await (await toggle())?.check();
      await (await input(/^Annual amortization/)).setValue('300');
      const category = await select(/^Category/);
      await category.open();
      await category.clickOptions({ text: /^681\./ });

      expect(await toggle()).toBeNull();
      expect(await formFieldOrNull(/^Annual amortization/)).toBeNull();

      await save();
      const req = post();
      expect(req.request.body.category).toBe('681');
      expect('asset' in req.request.body).toBe(false);
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });
  });

  describe('copying', () => {
    // a gasto from an earlier quarter with every optional field set, an asset and a link to a contact
    const source: Expense = {
      ...saved,
      id: 'x9',
      category: '629',
      provider_name: 'Telefónica',
      provider_tax_id: 'A82018474',
      provider_country: 'ES',
      invoice_number: 'FT-2026-114',
      invoice_type: 'F1',
      description: 'Mobile line',
      expense_date: '2026-02-10',
      base_amount: '60.00',
      iva_rate: '21.00',
      deductible_percentage: '100.00',
      operation_type: 'taxable',
      asset_id: 'a1',
      contact_id: 'c1',
    };
    const toggle = () => loader.getHarnessOrNull(MatCheckboxHarness.with({ label: /amortized/i }));
    const post = () => backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
    const hasChanges = () => fixture.componentInstance.hasChanges();

    // today is pinned so "today's date" does not depend on when the suite runs
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
    });
    afterEach(() => vi.useRealTimers());

    it('shows the source values with today\'s date and a blank invoice number, and is a create form', async () => {
      await open({ entityId: 'e1', copyOf: source });

      expect(await (await select(/^Category/)).getValueText()).toMatch(/^629\./);
      expect(await (await input(/^Provider$/)).getValue()).toBe('Telefónica');
      expect(await (await input(/^Provider tax id/)).getValue()).toBe('A82018474');
      expect(await (await select(/^Provider country/)).getValueText()).toBe('Spain');
      expect(await (await select(/^Invoice type/)).getValueText()).toBe('Full invoice (F1)');
      expect(await (await input(/^Description/)).getValue()).toBe('Mobile line');
      expect(await (await input(/^Base amount/)).getValue()).toBe('60.00');
      expect(await (await input(/^IVA rate/)).getValue()).toBe('21.00');
      expect(await (await input(/^Deductible/)).getValue()).toBe('100.00');
      expect(await (await select(/^Operation type/)).getValueText()).toBe('Taxable');
      expect(await (await input(/^Invoice number/)).getValue()).toBe('');
      expect(await (await input(/^Date/)).getValue()).toBe('2026-06-15');
      // a create form, not the edit page of a gasto with an asset: no note about one, no Copy button
      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('through its amortization');
      expect(await loader.getAllHarnesses(MatButtonHarness.with({ text: /Copy$/ }))).toHaveLength(0);
    });

    it('creates with a POST of the copied values and the contact link, without invoice number or asset', async () => {
      await open({ entityId: 'e1', copyOf: source });
      await save();

      const req = post();
      expect(req.request.body).toEqual({
        category: '629',
        provider_name: 'Telefónica',
        provider_tax_id: 'A82018474',
        provider_country: 'ES',
        description: 'Mobile line',
        expense_date: '2026-06-15',
        base_amount: '60.00',
        invoice_type: 'F1',
        iva_rate: '21.00',
        deductible_percentage: '100.00',
        operation_type: 'taxable',
        contact_id: 'c1',
      });
      req.flush({ ...saved, id: 'new' }, { status: 201, statusText: 'Created' });
      await settle();
      expect(saved$).toHaveBeenCalled();
    });

    it('starts without amortization though the source had an asset, and asks for it afresh when chosen', async () => {
      await open({ entityId: 'e1', copyOf: source });
      expect(await (await toggle())?.isChecked()).toBe(false);
      expect(await formFieldOrNull(/^Annual amortization/)).toBeNull();

      await (await toggle())?.check();
      expect(await (await input(/^Annual amortization/)).getValue()).toBe('');
      expect(await (await select(/^Amortization method/)).getValueText()).toBe('Monthly');
      // the start follows the copy's date, not the source's
      expect(await (await input(/^Start of depreciation/)).getValue()).toBe('2026-06-15');
      await (await input(/^Date/)).setValue('2026-06-20');
      expect(await (await input(/^Start of depreciation/)).getValue()).toBe('2026-06-20');
    });

    it('sends an asset only when the user chose one and gave the annual amount', async () => {
      await open({ entityId: 'e1', copyOf: source });
      await (await toggle())?.check();
      await (await input(/^Annual amortization/)).setValue('20');
      await save();

      const req = post();
      expect(req.request.body.asset).toEqual({
        annual_amortization_amount: '20',
        amortization_method: 'monthly',
        acquisition_date: '2026-06-15',
      });
      req.flush({ ...saved, id: 'new' }, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('does not offer the amortized choice once the deductible percentage is below 100', async () => {
      await open({ entityId: 'e1', copyOf: source });
      expect(await toggle()).not.toBeNull();

      await (await input(/^Deductible/)).setValue('50');

      expect(await toggle()).toBeNull();
    });

    it('does not offer the amortized choice for a source in an amortization account', async () => {
      await open({ entityId: 'e1', copyOf: { ...source, category: '681', asset_id: null } });

      expect(await toggle()).toBeNull();
      expect((fixture.nativeElement as HTMLElement).querySelector('.amortize-note')?.textContent).toContain('amortization account');
    });

    it('sends no link when the source had none because its contact was deleted', async () => {
      await open({ entityId: 'e1', copyOf: { ...source, contact_id: null } });
      await save();

      const req = post();
      expect(req.request.body).not.toHaveProperty('contact_id');
      req.flush({ ...saved, id: 'new' }, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('is not an unsaved change until the user types, and then it is', async () => {
      await open({ entityId: 'e1', copyOf: source });
      expect(hasChanges()).toBe(false);

      await (await input(/^Base amount/)).setValue('70.00');
      expect(hasChanges()).toBe(true);
    });

    it('does not submit when a required field is emptied', async () => {
      await open({ entityId: 'e1', copyOf: source });
      await (await input(/^Provider$/)).setValue('');
      await save();

      expect(await (await formField(/^Provider$/)).getTextErrors()).toEqual(['Provider is required']);
      backend.expectNone(() => true);
    });

    it('stays open with the input intact when the backend rejects a country that disagrees with the tax id', async () => {
      await open({ entityId: 'e1', copyOf: source });
      const country = await select(/^Provider country/);
      await country.open();
      await country.clickOptions({ text: 'Ireland' });
      await save();

      post().flush({ detail: 'provider_tax_id must start with IE' }, { status: 422, statusText: 'Unprocessable' });
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('must start with IE');
      expect(saved$).not.toHaveBeenCalled();
      expect(await (await input(/^Provider$/)).getValue()).toBe('Telefónica');
      expect(await (await select(/^Provider country/)).getValueText()).toBe('Ireland');
    });

    describe('the Copy button of the edit page', () => {
      it('asks the page for a copy, also for a gasto with an asset and with typed changes, and sends nothing', async () => {
        await open({ entityId: 'e1', expense: source });
        const requested = vi.fn();
        fixture.componentInstance.copyRequested.subscribe(requested);
        await (await input(/^Base amount/)).setValue('70.00');

        const copy = await loader.getHarness(MatButtonHarness.with({ text: /Copy$/ }));
        expect(await copy.isDisabled()).toBe(false);
        await copy.click();

        expect(requested).toHaveBeenCalledTimes(1);
        backend.expectNone(() => true);
      });
    });

    describe('in Spanish', () => {
      beforeEach(() => localStorage.removeItem(LOCALE_KEY));

      it('words the Copy button of the edit page in Spanish', async () => {
        await open({ entityId: 'e1', expense: source });

        expect(await loader.getAllHarnesses(MatButtonHarness.with({ text: /Copiar$/ }))).toHaveLength(1);
      });

      it('shows a copy with the Spanish labels and today\'s date', async () => {
        await open({ entityId: 'e1', copyOf: source });

        expect(await (await input(/^Proveedor$/)).getValue()).toBe('Telefónica');
        expect(await (await input(/^Número de factura/)).getValue()).toBe('');
        expect(await (await input(/^Fecha/)).getValue()).toBe('2026-06-15');
      });
    });
  });

  describe('what counts as a change for leaving', () => {
    const telefonica: Contact = { id: 'c1', entity_id: 'e1', name: 'Telefónica', tax_id: 'A82018474', country: 'ES', income_count: 0, expense_count: 0 };
    const hasChanges = () => fixture.componentInstance.hasChanges();

    it('is false on a create form nobody touched', async () => {
      await open({ entityId: 'e1' }, [telefonica]);
      expect(hasChanges()).toBe(false);
    });

    it('is false on an edit form until a field is changed, though the start of depreciation follows its date', async () => {
      await open({ entityId: 'e1', expense: saved });
      expect(hasChanges()).toBe(false);
    });

    it('is true once the user types in a field', async () => {
      await open({ entityId: 'e1', expense: saved });
      await (await input(/^Base amount/)).setValue('5');
      expect(hasChanges()).toBe(true);
    });

    it('is true after picking a contact, though nothing was typed', async () => {
      await open({ entityId: 'e1' }, [telefonica]);
      await (await loader.getHarness(MatAutocompleteHarness)).selectOption({ text: /^Telefónica/ });
      expect(hasChanges()).toBe(true);
    });

    it('stays true when the contact is cleared again, because the filled values stay', async () => {
      await open({ entityId: 'e1' }, [telefonica]);
      const picker = await loader.getHarness(MatAutocompleteHarness);
      await picker.selectOption({ text: /^Telefónica/ });
      await picker.clear();
      expect(await (await input(/^Provider$/)).getValue()).toBe('Telefónica');
      expect(hasChanges()).toBe(true);
    });
  });

  describe('editing a gasto that has an asset', () => {
    beforeEach(() => open({ entityId: 'e1', expense: { ...saved, asset_id: 'a1' } }));

    it('says its price is deducted through the amortization and offers no amortized choice', async () => {
      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(text).toContain('counts in Modelo 130 through its amortization in Bienes');
      expect(await loader.getHarnessOrNull(MatCheckboxHarness)).toBeNull();
    });

    it('patches without asset details', async () => {
      await (await input(/^Base amount/)).setValue('1400.00');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/expenses/x1' });
      expect('asset' in req.request.body).toBe(false);
      req.flush({ ...saved, base_amount: '1400.00', asset_id: 'a1' });
      await settle();
    });
  });

  describe('editing a gasto without an asset', () => {
    beforeEach(() => open({ entityId: 'e1', expense: saved }));

    it('offers no amortized choice and no note about one', async () => {
      expect(await loader.getHarnessOrNull(MatCheckboxHarness)).toBeNull();
      expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('through its amortization');
    });
  });

  describe('invoice number, provider country and invoice type in Spanish', () => {
    beforeEach(() => {
      localStorage.removeItem(LOCALE_KEY);
      return open({ entityId: 'e1' });
    });

    it('words the labels, the choices and the country names in Spanish', async () => {
      expect(await (await input(/^Número de factura/)).getValue()).toBe('');
      const type = await select(/^Tipo de factura/);
      expect(await type.getValueText()).toBe('Factura completa (F1)');
      await type.open();
      expect(await Promise.all((await type.getOptions()).map((o) => o.getText()))).toEqual(['Factura completa (F1)', 'Factura simplificada (F2)']);
      await type.close();

      const country = await select(/^País del proveedor/);
      expect(await country.getValueText()).toBe('Sin país');
      await country.open();
      await country.clickOptions({ text: 'Irlanda' });
      expect(await (await formField(/^NIF del proveedor/)).getTextHints()).toEqual(['Empieza por IE']);
    });
  });

  describe('the category in Spanish', () => {
    beforeEach(() => {
      localStorage.removeItem(LOCALE_KEY);
      return open({ entityId: 'e1' });
    });

    it('words the headings and the accounts with ContaSimple\'s names', async () => {
      const category = await select(/^Categoría/);
      await category.open();

      const groups = await category.getOptionGroups();
      expect(await Promise.all(groups.map((g) => g.getLabelText()))).toEqual([
        '60. Compras',
        '62. Servicios exteriores',
        '63. Tributos',
        '64. Gastos de personal',
        '66. Gastos financieros',
        '68. Dotaciones para amortizaciones',
      ]);
      const labels = await Promise.all((await category.getOptions()).map((o) => o.getText()));
      expect(labels).toContain('623. Servicios de profesionales independientes');
      expect(labels).toContain('6294. Material Informático');
      expect(labels).toContain('682. Amortización de las inversiones inmobiliarias');
    });
  });

  describe('amortizing a purchase in Spanish', () => {
    beforeEach(() => {
      localStorage.removeItem(LOCALE_KEY);
      return open({ entityId: 'e1' });
    });

    it('words the choice and its fields in Spanish', async () => {
      const choice = await loader.getHarness(MatCheckboxHarness.with({ label: /Esta compra se amortiza/ }));
      await choice.check();

      expect(await formFieldOrNull(/^Amortización anual/)).not.toBeNull();
      expect(await formFieldOrNull(/^Inicio de la amortización/)).not.toBeNull();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('En el Modelo 130 solo cuenta la amortización');
    });

    it('explains in Spanish when the choice is unavailable', async () => {
      await (await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: /^Porcentaje deducible/ })).then((f) => f.getControl()) as MatInputHarness).setValue('50');

      expect((fixture.nativeElement as HTMLElement).textContent).toContain('regístrala en Bienes con su coste incluido el IVA');
    });
  });
});
