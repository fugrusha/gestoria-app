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
import { IncomeDialog, IncomeDialogData } from './income-dialog';
import { Income } from './incomes-data';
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

  async function open(data: IncomeDialogData): Promise<void> {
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
});
