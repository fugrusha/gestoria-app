import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { vi } from 'vitest';
import { LOCALE_KEY } from '../core/storage-keys';
import { ContactDialog, ContactDialogData } from './contact-dialog';
import { Contact } from './contacts-data';

// The specs read the English copy; Spanish, the default, is covered where it matters.
beforeEach(() => localStorage.setItem(LOCALE_KEY, 'en'));

const saved: Contact = {
  id: 'c1',
  entity_id: 'e1',
  name: 'Acme GmbH',
  tax_id: 'DE123456789',
  country: 'DE',
  address: 'Hauptstraße 1\n10115 Berlin',
  default_iva_rate: '0.00',
  default_operation_type: 'non_subject',
  default_irpf_rate: '0.00',
  default_description: 'Consulting',
  default_category: '623',
  default_income_category: '705',
  default_deductible_percentage: '50.00',
  income_count: 0,
  expense_count: 0,
};

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('ContactDialog', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<ContactDialog>;
  let loader: HarnessLoader;
  let close: ReturnType<typeof vi.fn>;

  async function open(data: ContactDialogData): Promise<void> {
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
    fixture = TestBed.createComponent(ContactDialog);
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
  }

  const formField = (label: RegExp) => loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
  const input = async (label: RegExp) => (await (await formField(label)).getControl()) as MatInputHarness;
  const select = async (label: RegExp) => (await (await formField(label)).getControl()) as MatSelectHarness;
  const button = (text: string) => loader.getHarness(MatButtonHarness.with({ text }));
  const choose = async (label: RegExp, option: string) => {
    const field = await select(label);
    await field.open();
    await field.clickOptions({ text: option });
  };

  /** Sets the multi-line address: the harness types key by key, so a line break is set on the element instead. */
  async function typeAddress(text: string): Promise<void> {
    const area = (fixture.nativeElement as HTMLElement).querySelector('textarea')!;
    area.value = text;
    area.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function save(label = 'Save'): Promise<void> {
    await (await button(label)).click();
    await settle();
  }

  afterEach(() => backend.verify());

  describe('creating', () => {
    beforeEach(() => open({ entityId: 'e1' }));

    it('creates with a two-line address, line breaks kept and the text trimmed', async () => {
      await (await input(/^Name/)).setValue('Acme GmbH');
      await typeAddress('  Hauptstraße 1\n10115 Berlin  ');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/contacts' });
      expect(req.request.body).toEqual({ name: 'Acme GmbH', address: 'Hauptstraße 1\n10115 Berlin' });
      req.flush({ ...saved }, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('sends no address when it is left empty or only spaces', async () => {
      await (await input(/^Name/)).setValue('Acme GmbH');
      await typeAddress('  \n ');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/contacts' });
      expect('address' in req.request.body).toBe(false);
      req.flush({ ...saved }, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('requires the name and sends nothing otherwise', async () => {
      await save();

      expect(await (await formField(/^Name/)).getTextErrors()).toEqual(['Name is required']);
      backend.expectNone(() => true);
      expect(close).not.toHaveBeenCalled();
    });

    it('creates with only the name, leaving every other field out', async () => {
      await (await input(/^Name/)).setValue('  Acme GmbH ');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/contacts' });
      expect(req.request.body).toEqual({ name: 'Acme GmbH' });
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
      expect(close).toHaveBeenCalledWith(saved);
    });

    it('sends the country, tax id and every default the user set, with percentages as strings', async () => {
      await (await input(/^Name/)).setValue('Acme GmbH');
      await choose(/^Country/, 'Germany');
      await (await input(/^Tax ID/)).setValue('DE123456789');
      await choose(/^Operation type/, 'Non-subject');
      await (await input(/^IVA rate/)).setValue('0');
      await (await input(/^IRPF withholding/)).setValue('7,5');
      await choose(/^Expense category/, '623. Independent professional services');
      await choose(/^Income category/, '705. Provision of services');
      await (await input(/^Deductible/)).setValue('50');
      await (await input(/^Description/)).setValue('Consulting');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/contacts' });
      expect(req.request.body).toEqual({
        name: 'Acme GmbH',
        country: 'DE',
        tax_id: 'DE123456789',
        default_operation_type: 'non_subject',
        default_iva_rate: '0',
        default_irpf_rate: '7.5',
        default_category: '623',
        default_income_category: '705',
        default_deductible_percentage: '50',
        default_description: 'Consulting',
      });
      expect(typeof req.request.body.default_iva_rate).toBe('string');
      expect(typeof req.request.body.default_irpf_rate).toBe('string');
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('rejects a default percentage outside 0 to 100 and sends nothing', async () => {
      await (await input(/^Name/)).setValue('Acme GmbH');
      await (await input(/^IVA rate/)).setValue('101');
      await (await input(/^Deductible/)).setValue('abc');
      await save();

      expect(await (await formField(/^IVA rate/)).getTextErrors()).toEqual(['Enter a percentage from 0 to 100']);
      expect(await (await formField(/^Deductible/)).getTextErrors()).toEqual(['Enter a percentage from 0 to 100']);
      backend.expectNone(() => true);
    });

    it('offers exactly the backend\'s operation types and categories, each with an empty choice', async () => {
      const operation = await select(/^Operation type/);
      await operation.open();
      expect(await Promise.all((await operation.getOptions()).map((o) => o.getText()))).toEqual([
        'No default',
        'Taxable',
        'Exempt',
        'Non-subject',
        'Reverse charge (inversión del sujeto pasivo)',
      ]);
      await operation.close();

      const category = await select(/^Expense category/);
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
      const texts = await Promise.all((await category.getOptions()).map((o) => o.getText()));
      expect(texts[0]).toBe('No default');
      expect(texts).toHaveLength(33);
      expect(texts).toContain('6294. IT equipment');
      await category.close();

      const income = await select(/^Income category/);
      await income.open();
      const incomeGroups = await income.getOptionGroups();
      expect(await Promise.all(incomeGroups.map((g) => g.getLabelText()))).toEqual([
        '70. Sale of goods or services',
        '74. Subsidies',
        '75. Other operating income',
        '76. Financial income',
      ]);
      const incomeTexts = await Promise.all((await income.getOptions()).map((o) => o.getText()));
      expect(incomeTexts[0]).toBe('No default');
      expect(incomeTexts).toHaveLength(10);
      expect(incomeTexts).toContain('7098. Other provision of services');
    });

    it('lists the EU member states first, then the others, with an empty choice', async () => {
      const country = await select(/^Country/);
      await country.open();

      const groups = await country.getOptionGroups();
      expect(await Promise.all(groups.map((group) => group.getLabelText()))).toEqual(['European Union', 'Other countries']);
      expect(await (await country.getOptions()).at(0)?.getText()).toBe('No country');
      const eu = await Promise.all((await groups[0].getOptions()).map((option) => option.getText()));
      expect(eu).toHaveLength(27);
      expect(eu).toContain('Germany');
      expect(eu).not.toContain('United States');
    });

    it('hints at the VAT prefix of an EU country other than Spain, using EL for Greece', async () => {
      const hints = async () => (await formField(/^Tax ID/)).getTextHints();
      expect(await hints()).toEqual([]);

      await choose(/^Country/, 'Germany');
      expect(await hints()).toEqual(['Starts with DE']);
      await choose(/^Country/, 'Greece');
      expect(await hints()).toEqual(['Starts with EL']);
      await choose(/^Country/, 'Spain');
      expect(await hints()).toEqual([]);
      await choose(/^Country/, 'United States');
      expect(await hints()).toEqual([]);
    });

    it('stays open with the input intact and shows the rejection when the prefix does not match', async () => {
      await (await input(/^Name/)).setValue('Acme GmbH');
      await choose(/^Country/, 'Germany');
      await (await input(/^Tax ID/)).setValue('FR12345678901');
      await save();

      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/e1/contacts' })
        .flush(
          { detail: [{ loc: ['body'], msg: 'Value error, tax_id must start with the VAT prefix of country' }] },
          { status: 422, statusText: 'Unprocessable' },
        );
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('VAT prefix');
      expect(close).not.toHaveBeenCalled();
      expect(await (await input(/^Name/)).getValue()).toBe('Acme GmbH');
      expect(await (await select(/^Country/)).getValueText()).toBe('Germany');
      expect(await (await input(/^Tax ID/)).getValue()).toBe('FR12345678901');
    });

    it('cancels without sending anything', async () => {
      await (await input(/^Name/)).setValue('Acme GmbH');
      await (await button('Cancel')).click();

      backend.expectNone(() => true);
      expect(close).toHaveBeenCalledWith(undefined);
    });
  });

  describe('editing', () => {
    beforeEach(() => open({ entityId: 'e1', contact: saved }));

    it('shows the stored name, tax id, country and defaults', async () => {
      expect(await (await input(/^Name/)).getValue()).toBe('Acme GmbH');
      expect(await (await input(/^Tax ID/)).getValue()).toBe('DE123456789');
      expect(await (await select(/^Country/)).getValueText()).toBe('Germany');
      expect(await (await select(/^Operation type/)).getValueText()).toBe('Non-subject');
      expect(await (await input(/^IVA rate/)).getValue()).toBe('0.00');
      expect(await (await input(/^IRPF withholding/)).getValue()).toBe('0.00');
      expect(await (await select(/^Expense category/)).getValueText()).toBe('623. Independent professional services');
      expect(await (await select(/^Income category/)).getValueText()).toBe('705. Provision of services');
      expect(await (await input(/^Deductible/)).getValue()).toBe('50.00');
      expect(await (await input(/^Description/)).getValue()).toBe('Consulting');
    });

    it('pre-fills the stored address with its line breaks', async () => {
      expect(await (await input(/^Address/)).getValue()).toBe('Hauptstraße 1\n10115 Berlin');
    });

    it('patches the contact under its entity with every field and the changed name', async () => {
      await (await input(/^Name/)).setValue('Acme Holding');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/contacts/c1' });
      expect(req.request.body).toEqual({
        name: 'Acme Holding',
        tax_id: 'DE123456789',
        country: 'DE',
        address: 'Hauptstraße 1\n10115 Berlin',
        default_iva_rate: '0.00',
        default_operation_type: 'non_subject',
        default_irpf_rate: '0.00',
        default_description: 'Consulting',
        default_category: '623',
        default_income_category: '705',
        default_deductible_percentage: '50.00',
      });
      req.flush({ ...saved, name: 'Acme Holding' });
      await settle();
      expect(close).toHaveBeenCalledWith({ ...saved, name: 'Acme Holding' });
    });

    it('sends emptied optional fields as null so they are cleared', async () => {
      await (await input(/^Tax ID/)).setValue('');
      await choose(/^Country/, 'No country');
      await choose(/^Operation type/, 'No default');
      await choose(/^Expense category/, 'No default');
      await choose(/^Income category/, 'No default');
      await (await input(/^IVA rate/)).setValue('');
      await (await input(/^IRPF withholding/)).setValue('');
      await (await input(/^Deductible/)).setValue('');
      await (await input(/^Description/)).setValue('');
      await typeAddress('');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/contacts/c1' });
      expect(req.request.body).toEqual({
        name: 'Acme GmbH',
        tax_id: null,
        country: null,
        address: null,
        default_iva_rate: null,
        default_operation_type: null,
        default_irpf_rate: null,
        default_description: null,
        default_category: null,
        default_income_category: null,
        default_deductible_percentage: null,
      });
      req.flush({ ...saved, tax_id: null });
      await settle();
    });

    it('leaves the contact unchanged when cancelled', async () => {
      await (await input(/^Name/)).setValue('Changed');
      await (await button('Cancel')).click();

      backend.expectNone(() => true);
      expect(close).toHaveBeenCalledWith(undefined);
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => {
      localStorage.removeItem(LOCALE_KEY);
      return open({ entityId: 'e1' });
    });

    it('names the fields, the defaults and the countries in Spanish', async () => {
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Nuevo contacto');
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Valores por defecto');

      const country = await select(/^País/);
      await country.open();
      const groups = await country.getOptionGroups();
      expect(await Promise.all(groups.map((group) => group.getLabelText()))).toEqual(['Unión Europea', 'Otros países']);
      expect(await (await country.getOptions()).at(0)?.getText()).toBe('Sin país');
      await country.close();

      const operation = await select(/^Tipo de operación/);
      await operation.open();
      expect(await (await operation.getOptions()).at(0)?.getText()).toBe('Sin valor por defecto');
      await operation.close();

      const expense = await select(/^Categoría de gasto/);
      await expense.open();
      expect(await Promise.all((await expense.getOptions()).map((o) => o.getText()))).toContain('623. Servicios de profesionales independientes');
      await expense.close();
      const income = await select(/^Categoría de ingreso/);
      await income.open();
      expect(await Promise.all((await income.getOptions()).map((o) => o.getText()))).toContain('705. Prestación de servicios');
    });

    it('asks for the name and hints at the prefix in Spanish', async () => {
      await save('Guardar');
      expect(await (await formField(/^Nombre/)).getTextErrors()).toEqual(['Escribe el nombre']);

      await choose(/^País/, 'Grecia');
      expect(await (await formField(/^NIF/)).getTextHints()).toEqual(['Empieza por EL']);
    });

    it('labels the address in Spanish', async () => {
      expect(await (await formField(/^Dirección/)).getTextHints()).toEqual([
        'Se copia a la dirección del cliente de un ingreso nuevo. Se conservan los saltos de línea.',
      ]);
    });

    it('explains the percentage rule in Spanish', async () => {
      await (await input(/^Nombre/)).setValue('Acme');
      await (await input(/^Tipo de IVA/)).setValue('200');
      await save('Guardar');

      expect(await (await formField(/^Tipo de IVA/)).getTextErrors()).toEqual(['Escribe un porcentaje de 0 a 100']);
      backend.expectNone(() => true);
    });
  });
});
