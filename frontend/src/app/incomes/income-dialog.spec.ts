import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatAutocompleteHarness } from '@angular/material/autocomplete/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { vi } from 'vitest';
import { IncomeDialog, IncomeDialogData } from './income-dialog';
import { Income } from './incomes-data';
import { Contact } from '../contacts/contacts-data';
import { LOCALE_KEY } from '../core/storage-keys';

// The specs read the English copy; Spanish, the default, is covered where it matters.
beforeEach(() => localStorage.setItem(LOCALE_KEY, 'en'));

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
  iva_amount: '210.00',
  irpf_withholding_amount: '150.00',
  total_amount: '1060.00',
};

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('IncomeDialog', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<IncomeDialog>;
  let loader: HarnessLoader;
  let close: ReturnType<typeof vi.fn>;

  async function open(data: IncomeDialogData, contacts: Contact[] = []): Promise<void> {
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
    fixture = TestBed.createComponent(IncomeDialog);
    loader = TestbedHarnessEnvironment.loader(fixture);
    // not whenStable() yet: it waits for pending HTTP, and the contact picker's request is flushed here
    await settle();
    if (!data.income) {
      backend.expectOne('/api/v1/entities/e1/contacts').flush(contacts);
    }
    await fixture.whenStable();
  }

  const formField = (label: RegExp) => loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
  const input = async (label: RegExp) => (await (await formField(label)).getControl()) as MatInputHarness;
  const select = async (label: RegExp) => (await (await formField(label)).getControl()) as MatSelectHarness;
  const button = (text: string) => loader.getHarness(MatButtonHarness.with({ text }));

  async function fillRequired(base = '1000.00'): Promise<void> {
    await (await input(/^Invoice number/)).setValue('2026-001');
    await (await input(/^Date/)).setValue('2026-03-31');
    await (await input(/^Client$/)).setValue('Acme SL');
    await (await input(/^Base amount/)).setValue(base);
  }

  async function save(): Promise<void> {
    await (await button('Save')).click();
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
      expect(close).not.toHaveBeenCalled();
    });

    it('creates with only the required fields so the backend supplies its defaults', async () => {
      await fillRequired();
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body).toEqual({
        invoice_number: '2026-001',
        issue_date: '2026-03-31',
        client_name: 'Acme SL',
        base_amount: '1000.00',
      });
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
      expect(close).toHaveBeenCalledWith(saved);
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
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
      expect(req.request.body).toEqual({
        invoice_number: '2026-001',
        issue_date: '2026-03-31',
        client_name: 'Acme SL',
        client_tax_id: 'B12345678',
        description: 'March retainer',
        base_amount: '1234.50',
        iva_rate: '10',
        irpf_withholding_rate: '7',
        operation_type: 'exempt',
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
      expect(close).not.toHaveBeenCalled();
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
      expect(close).toHaveBeenCalledWith(undefined);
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
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Edit income record');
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
        description: 'March retainer',
        base_amount: '99.90',
        iva_rate: '21.00',
        irpf_withholding_rate: '15.00',
        operation_type: 'taxable',
      });
      const updated = { ...saved, base_amount: '99.90' };
      req.flush(updated);
      await settle();
      expect(close).toHaveBeenCalledWith(updated);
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
      expect(close).toHaveBeenCalledWith(undefined);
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
        expect(close).not.toHaveBeenCalled();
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
        });
        req.flush({ ...saved, contact_id: 'c1' }, { status: 201, statusText: 'Created' });
        await settle();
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
});
