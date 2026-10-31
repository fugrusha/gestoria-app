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
import { ExpenseDialog, ExpenseDialogData } from './expense-dialog';
import { Expense } from './expenses-data';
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

  async function open(data: ExpenseDialogData): Promise<void> {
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
    await fixture.whenStable();
  }

  const formField = (label: RegExp) => loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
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
});
