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
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AssetDialog, AssetDialogData } from './asset-dialog';
import { Asset } from './assets-data';
import { LOCALE_KEY } from '../core/storage-keys';

// The specs read the English copy; Spanish, the default, is covered where it matters.
beforeEach(() => localStorage.setItem(LOCALE_KEY, 'en'));

const saved: Asset = {
  id: 'a1',
  entity_id: 'e1',
  description: 'MacBook Pro',
  acquisition_date: '2026-01-15',
  acquisition_cost: '2400.00',
  annual_amortization_amount: '300.00',
  amortization_method: 'quarterly',
  expense_id: null,
};

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('AssetDialog', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<AssetDialog>;
  let loader: HarnessLoader;
  let close: ReturnType<typeof vi.fn>;

  async function open(data: AssetDialogData): Promise<void> {
    close = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AssetDialog);
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
  }

  const formField = (label: RegExp) => loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
  const input = async (label: RegExp) => (await (await formField(label)).getControl()) as MatInputHarness;
  const select = async (label: RegExp) => (await (await formField(label)).getControl()) as MatSelectHarness;
  const button = (text: string) => loader.getHarness(MatButtonHarness.with({ text }));
  const text = () => (fixture.nativeElement as HTMLElement).textContent!;

  async function fillRequired(cost = '1200.00', amortization = '300.00'): Promise<void> {
    await (await input(/^Description/)).setValue('MacBook Pro');
    await (await input(/^Acquisition date/)).setValue('2026-01-15');
    await (await input(/^Acquisition cost/)).setValue(cost);
    await (await input(/^Annual amortization/)).setValue(amortization);
  }

  async function save(): Promise<void> {
    await (await button('Save')).click();
    await settle();
  }

  afterEach(() => backend.verify());

  describe('creating', () => {
    beforeEach(() => open({ entityId: 'e1' }));

    it('requires every field and sends nothing otherwise', async () => {
      await save();

      for (const [label, message] of [
        [/^Description/, 'Description is required'],
        [/^Acquisition date/, 'Date is required'],
        [/^Acquisition cost/, 'Acquisition cost is required'],
        [/^Annual amortization/, 'Annual amortization is required'],
      ] as const) {
        expect(await (await formField(label)).getTextErrors()).toEqual([message]);
      }
      backend.expectNone(() => true);
      expect(close).not.toHaveBeenCalled();
    });

    it('preselects monthly and sends it with money as strings when the method is left alone', async () => {
      expect(await (await select(/^Amortization method/)).getValueText()).toBe('Monthly');
      await fillRequired('1200.00', '300.00');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/assets' });
      expect(req.request.body).toEqual({
        description: 'MacBook Pro',
        acquisition_date: '2026-01-15',
        acquisition_cost: '1200.00',
        annual_amortization_amount: '300.00',
        amortization_method: 'monthly',
      });
      expect(typeof req.request.body.acquisition_cost).toBe('string');
      expect(typeof req.request.body.annual_amortization_amount).toBe('string');
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
      expect(close).toHaveBeenCalledWith(saved);
    });

    it('sends the method the user chose', async () => {
      await fillRequired();
      const method = await select(/^Amortization method/);
      await method.open();
      await method.clickOptions({ text: 'Quarterly' });
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/assets' });
      expect(req.request.body.amortization_method).toBe('quarterly');
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it("offers exactly the backend's methods, each described in plain words", async () => {
      const method = await select(/^Amortization method/);
      await method.open();
      expect(await Promise.all((await method.getOptions()).map((o) => o.getText()))).toEqual(['Monthly', 'Quarterly', 'Full year']);

      expect(text()).toContain('1/12 of the annual amount per month');
      await method.clickOptions({ text: 'Full year' });
      expect(text()).toContain('the whole annual amount from the acquisition quarter on');
      expect(text()).toContain('Later years count a quarter of the annual amount per quarter');
    });

    it('accepts a comma as the decimal separator and sends the dot form with its digits unchanged', async () => {
      await fillRequired('1200,5', '300,25');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/assets' });
      expect(req.request.body.acquisition_cost).toBe('1200.5');
      expect(req.request.body.annual_amortization_amount).toBe('300.25');
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('rejects an amount that is not a number and sends nothing', async () => {
      await fillRequired('abc', 'x');
      await save();

      expect(await (await formField(/^Acquisition cost/)).getTextErrors()).toEqual(['Enter an amount like 1234.50']);
      expect(await (await formField(/^Annual amortization/)).getTextErrors()).toEqual(['Enter an amount like 1234.50']);
      backend.expectNone(() => true);
    });

    it('rejects a cost of zero or less', async () => {
      await fillRequired('0', '0');
      await save();
      expect(await (await formField(/^Acquisition cost/)).getTextErrors()).toEqual(['Acquisition cost must be above zero']);
      backend.expectNone(() => true);

      await (await input(/^Acquisition cost/)).setValue('-5');
      await save();
      expect(await (await formField(/^Acquisition cost/)).getTextErrors()).toEqual(['Enter an amount like 1234.50']);
      backend.expectNone(() => true);
    });

    it('rejects an amortization above the cost, on the amortization field', async () => {
      await fillRequired('1000.00', '1000.01');
      await save();

      expect(await (await formField(/^Annual amortization/)).getTextErrors()).toEqual([
        'Annual amortization cannot exceed the acquisition cost',
      ]);
      expect(await (await formField(/^Acquisition cost/)).getTextErrors()).toEqual([]);
      backend.expectNone(() => true);
    });

    it('accepts an amortization equal to the cost', async () => {
      await fillRequired('1000.00', '1000');
      await save();
      backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/assets' }).flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('accepts zero amortization for an asset that does not depreciate', async () => {
      await fillRequired('50000.00', '0');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/assets' });
      expect(req.request.body.annual_amortization_amount).toBe('0');
      req.flush(saved, { status: 201, statusText: 'Created' });
      await settle();
    });

    it('stays open with the input intact and shows the rejection when the backend answers 422', async () => {
      await fillRequired();
      await save();

      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/e1/assets' })
        .flush(
          { detail: [{ loc: ['body', 'annual_amortization_amount'], msg: 'Value error, cannot exceed' }] },
          { status: 422, statusText: 'Unprocessable' },
        );
      await settle();
      await fixture.whenStable();

      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain(
        'annual_amortization_amount: Value error, cannot exceed',
      );
      expect(close).not.toHaveBeenCalled();
      expect(await (await input(/^Description/)).getValue()).toBe('MacBook Pro');
      expect(await (await input(/^Acquisition cost/)).getValue()).toBe('1200.00');
    });

    it('cancels without sending anything', async () => {
      await fillRequired();
      await (await button('Cancel')).click();

      backend.expectNone(() => true);
      expect(close).toHaveBeenCalledWith(undefined);
    });
  });

  describe('editing', () => {
    beforeEach(() => open({ entityId: 'e1', asset: saved }));

    it('shows the stored values, including the method', async () => {
      expect(await (await input(/^Description/)).getValue()).toBe('MacBook Pro');
      expect(await (await input(/^Acquisition date/)).getValue()).toBe('2026-01-15');
      expect(await (await input(/^Acquisition cost/)).getValue()).toBe('2400.00');
      expect(await (await input(/^Annual amortization/)).getValue()).toBe('300.00');
      expect(await (await select(/^Amortization method/)).getValueText()).toBe('Quarterly');
      expect(text()).toContain('Edit asset');
    });

    it('patches the asset under its entity with every field and the changed amount', async () => {
      await (await input(/^Annual amortization/)).setValue('250.00');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/assets/a1' });
      expect(req.request.body).toEqual({
        description: 'MacBook Pro',
        acquisition_date: '2026-01-15',
        acquisition_cost: '2400.00',
        annual_amortization_amount: '250.00',
        amortization_method: 'quarterly',
      });
      const updated = { ...saved, annual_amortization_amount: '250.00' };
      req.flush(updated);
      await settle();
      expect(close).toHaveBeenCalledWith(updated);
    });

    it('lets the method be changed', async () => {
      const method = await select(/^Amortization method/);
      await method.open();
      await method.clickOptions({ text: 'Full year' });
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/assets/a1' });
      expect(req.request.body.amortization_method).toBe('full_year');
      req.flush({ ...saved, amortization_method: 'full_year' });
      await settle();
    });

    it('blocks lowering the cost below the stored amortization', async () => {
      await (await input(/^Acquisition cost/)).setValue('299.99');
      await save();

      expect(await (await formField(/^Annual amortization/)).getTextErrors()).toEqual([
        'Annual amortization cannot exceed the acquisition cost',
      ]);
      backend.expectNone(() => true);
    });

    it('leaves the asset unchanged when cancelled', async () => {
      await (await input(/^Annual amortization/)).setValue('5');
      await (await button('Cancel')).click();

      backend.expectNone(() => true);
      expect(close).toHaveBeenCalledWith(undefined);
    });
  });
  describe('editing an asset that comes from a gasto', () => {
    const linked: Asset = { ...saved, expense_id: 'x1', acquisition_cost: '1500.00', annual_amortization_amount: '300.00' };

    beforeEach(() => open({ entityId: 'e1', asset: linked }));

    it('shows the cost as stored but does not let it be changed, and says where to change it', async () => {
      const cost = await input(/^Acquisition cost/);
      expect(await cost.getValue()).toBe('1500.00');
      expect(await cost.isDisabled()).toBe(true);
      expect(text()).toContain('The cost follows the base of the gasto it comes from');
      const link = (fixture.nativeElement as HTMLElement).querySelector('a[href="/gastos"]');
      expect(link?.textContent).toContain('Go to Gastos');
    });

    it('keeps the other fields editable and patches without the cost', async () => {
      expect(await (await input(/^Annual amortization/)).isDisabled()).toBe(false);
      await (await input(/^Annual amortization/)).setValue('250.00');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/assets/a1' });
      expect(req.request.body).toEqual({
        description: 'MacBook Pro',
        acquisition_date: '2026-01-15',
        annual_amortization_amount: '250.00',
        amortization_method: 'quarterly',
      });
      expect('acquisition_cost' in req.request.body).toBe(false);
      req.flush({ ...linked, annual_amortization_amount: '250.00' });
      await settle();
      expect(close).toHaveBeenCalled();
    });

    it('still blocks an amortization above the cost it shows', async () => {
      await (await input(/^Annual amortization/)).setValue('1500.01');
      await save();

      expect(await (await formField(/^Annual amortization/)).getTextErrors()).toEqual([
        'Annual amortization cannot exceed the acquisition cost',
      ]);
      backend.expectNone(() => true);
    });
  });

  describe('editing an asset that has no gasto', () => {
    beforeEach(() => open({ entityId: 'e1', asset: saved }));

    it('lets the cost be edited as before and shows no pointer to gastos', async () => {
      expect(await (await input(/^Acquisition cost/)).isDisabled()).toBe(false);
      expect(text()).not.toContain('follows the base of the gasto');
      expect((fixture.nativeElement as HTMLElement).querySelector('a[href="/gastos"]')).toBeNull();
    });
  });

  describe('editing an asset that comes from a gasto, in Spanish', () => {
    beforeEach(() => {
      localStorage.removeItem(LOCALE_KEY);
      return open({ entityId: 'e1', asset: { ...saved, expense_id: 'x1' } });
    });

    it('words the cost note and the link in Spanish', async () => {
      expect(text()).toContain('El coste sigue la base del gasto del que viene. Se cambia en Gastos.');
      expect(text()).toContain('Ir a Gastos');
    });
  });
});
