import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatAutocompleteHarness } from '@angular/material/autocomplete/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatCheckboxHarness } from '@angular/material/checkbox/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { vi } from 'vitest';
import { ExpenseDialog, ExpenseDialogData } from './expense-dialog';
import { Expense } from './expenses-data';
import { Contact } from '../contacts/contacts-data';
import { LOCALE_KEY } from '../core/storage-keys';

// The specs read the English copy; Spanish, the default, is covered where it matters.
beforeEach(() => localStorage.setItem(LOCALE_KEY, 'en'));

const saved: Expense = {
  id: 'x1',
  entity_id: 'e1',
  category: 'alquiler',
  provider_name: 'Landlord SL',
  provider_tax_id: null,
  description: null,
  expense_date: '2026-03-31',
  base_amount: '1234.50',
  iva_rate: '21.00',
  deductible_percentage: '100.00',
  operation_type: 'taxable',
  iva_amount: '259.25',
  deductible_base_amount: '1234.50',
  total_amount: '1493.75',
  asset_id: null,
};

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('ExpenseDialog', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<ExpenseDialog>;
  let loader: HarnessLoader;
  let close: ReturnType<typeof vi.fn>;

  async function open(data: ExpenseDialogData, contacts: Contact[] = []): Promise<void> {
    close = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ExpenseDialog);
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
    await category.clickOptions({ text: 'Rent' });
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
      expect(close).not.toHaveBeenCalled();
    });

    it('creates with only the required fields so the backend supplies its defaults', async () => {
      await fillRequired();
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
      expect(req.request.body).toEqual({
        category: 'alquiler',
        provider_name: 'Landlord SL',
        expense_date: '2026-03-31',
        base_amount: '1234.50',
      });
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
      expect(close).toHaveBeenCalledWith(saved);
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
        category: 'alquiler',
        provider_name: 'Landlord SL',
        provider_tax_id: 'B12345678',
        description: 'Office rent',
        expense_date: '2026-03-31',
        base_amount: '1234.50',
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
      expect(close).not.toHaveBeenCalled();
      expect(await (await input(/^Provider$/)).getValue()).toBe('Landlord SL');
      expect(await (await input(/^Base amount/)).getValue()).toBe('1234.50');
      expect(await (await select(/^Category/)).getValueText()).toBe('Rent');
    });

    it('offers exactly the backend\'s categories and operation types', async () => {
      const category = await select(/^Category/);
      await category.open();
      const labels = await Promise.all((await category.getOptions()).map((o) => o.getText()));
      expect(labels).toEqual([
        'Rent',
        'Utilities',
        'Office supplies',
        'Autónomo social security',
        'Professional services',
        'Meals and subsistence',
        'Travel',
        'Insurance',
        'Advertising and marketing',
        'Software and subscriptions',
        'Training',
        'Amortization (amortizaciones)',
        'Other expenses',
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
      expect(close).toHaveBeenCalledWith(undefined);
    });
  });

  describe('editing', () => {
    beforeEach(() => open({ entityId: 'e1', expense: saved }));

    it('shows the stored values', async () => {
      expect(await (await select(/^Category/)).getValueText()).toBe('Rent');
      expect(await (await input(/^Provider$/)).getValue()).toBe('Landlord SL');
      expect(await (await input(/^Date/)).getValue()).toBe('2026-03-31');
      expect(await (await input(/^Base amount/)).getValue()).toBe('1234.50');
      expect(await (await input(/^IVA rate/)).getValue()).toBe('21.00');
      expect(await (await input(/^Deductible/)).getValue()).toBe('100.00');
      expect(await (await select(/^Operation type/)).getValueText()).toBe('Taxable');
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Edit expense');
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
      expect(close).toHaveBeenCalledWith(updated);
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
      expect(close).toHaveBeenCalledWith(undefined);
    });
  });

  describe('contact picker', () => {
    const telefonica: Contact = {
      id: 'c1',
      entity_id: 'e1',
      name: 'Telefónica',
      tax_id: 'A82018474',
      country: 'ES',
      default_category: 'suministros',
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

        expect(await (await select(/^Category/)).getValueText()).toBe('Utilities');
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
          category: 'suministros',
          provider_name: 'Telefónica',
          provider_tax_id: 'A82018474',
          description: 'Mobile line',
          expense_date: '2026-03-31',
          base_amount: '100.00',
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
        await category.clickOptions({ text: 'Rent' });
        await save();

        const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
        expect(req.request.body.category).toBe('alquiler');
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
        await category.clickOptions({ text: 'Rent' });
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
        category: 'alquiler',
        provider_name: 'Landlord SL',
        expense_date: '2026-03-31',
        base_amount: '1500.00',
        asset: { annual_amortization_amount: '300.00', amortization_method: 'monthly', acquisition_date: '2026-03-31' },
      });
      expect(typeof req.request.body.asset.annual_amortization_amount).toBe('string');
      req.flush({ ...saved, asset_id: 'a1' }, { status: 201, statusText: 'Created' });
      await settle();
      expect(close).toHaveBeenCalledWith({ ...saved, asset_id: 'a1' });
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
      expect(close).not.toHaveBeenCalled();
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
      expect(close).not.toHaveBeenCalled();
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

    it('is unavailable in the amortizaciones category', async () => {
      await fillRequired('1500.00');
      const category = await select(/^Category/);
      await category.open();
      await category.clickOptions({ text: 'Amortization (amortizaciones)' });

      expect(await toggle()).toBeNull();
      expect(note()).toContain('Amortizaciones category cannot be amortized from here');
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
