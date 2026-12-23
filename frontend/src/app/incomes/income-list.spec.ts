import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSortHeaderHarness } from '@angular/material/sort/testing';
import { MatTableHarness } from '@angular/material/table/testing';
import { Router, provideRouter } from '@angular/router';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { TokenStore } from '../core/token-store';
import { IncomeList } from './income-list';
import { Income } from './incomes-data';
import { LOCALE_KEY } from '../core/storage-keys';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

const income = (id: string, over: Partial<Income> = {}): Income => ({
  id,
  entity_id: 'a',
  invoice_number: '2026-001',
  issue_date: '2026-03-31',
  client_name: 'Acme SL',
  base_amount: '1000.00',
  iva_rate: '21.00',
  irpf_withholding_rate: '15.00',
  operation_type: 'taxable',
  category: '705',
  iva_amount: '210.00',
  irpf_withholding_amount: '150.00',
  total_amount: '1060.00',
  ...over,
});

/** Stands in for the form page, which is not what these specs are about. */
@Component({ template: '' })
class FormPageStub {}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('IncomeList', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<IncomeList>;
  let loader: HarnessLoader;
  let root: HTMLElement;

  /** Opens the list for entity "a" and returns the pending incomes request. */
  async function open(): Promise<TestRequest> {
    TestBed.inject(TokenStore).set('tok');
    const entities = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush([entity('a'), entity('b')]);
    await settle();
    expect(entities.selected()?.id).toBe('a');

    fixture = TestBed.createComponent(IncomeList);
    loader = TestbedHarnessEnvironment.loader(fixture);
    root = fixture.nativeElement;
    // not whenStable(): it waits for pending HTTP, and this request is flushed by the caller
    await settle();
    return backend.expectOne('/api/v1/entities/a/incomes');
  }

  async function flushRows(req: TestRequest, rows: Income[]): Promise<void> {
    req.flush(rows);
    await settle();
    await fixture.whenStable();
  }

  /** Harness access to dialogs, which render in the overlay outside the component. */
  const overlay = () => TestbedHarnessEnvironment.documentRootLoader(fixture);
  const column = async (name: string) => (await (await loader.getHarness(MatTableHarness)).getCellTextByColumnName())[name].text;

  const router = () => TestBed.inject(Router);

  async function clickAdd(text: string | RegExp): Promise<void> {
    await (await loader.getHarness(MatButtonHarness.with({ text }))).click();
    await settle();
  }

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'ingresos/nuevo', component: FormPageStub },
          { path: 'ingresos/:id', component: FormPageStub },
        ]),
        // jsdom never fires animation events, so dialogs would otherwise not report "closed"
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  describe('listing', () => {
    it('lists each income with date, invoice, client, category, base, IVA, withholding and total as the backend returned them', async () => {
      await flushRows(await open(), [
        income('1', { base_amount: '1234.50', iva_amount: '259.25', irpf_withholding_amount: '185.18', total_amount: '1308.57' }),
      ]);

      const table = await loader.getHarness(MatTableHarness);
      const rows = await table.getCellTextByIndex();
      expect(rows.map((cells) => cells.slice(0, 8))).toEqual([['31/03/2026', '2026-001', 'Acme SL', '705. Provision of services', '1,234.50', '259.25', '185.18', '1,308.57']]);
      expect(root.querySelector('h1')?.textContent).toBe('Income');
    });

    it('shows a spinner, not an empty list, while loading', async () => {
      const req = await open();
      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.textContent).not.toContain('No income records yet');
      await flushRows(req, []);
    });

    it('shows an empty state with a way to add the first income', async () => {
      await flushRows(await open(), []);
      expect(root.textContent).toContain('No income records yet');
      expect(root.querySelector('table')).toBeNull();

      await clickAdd('Add your first income record');
      expect(router().url).toBe('/ingresos/nuevo');
    });

    it('shows an error, not an empty list, when loading fails', async () => {
      const req = await open();
      req.flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('Your income records could not be loaded.');
      expect(root.textContent).not.toContain('No income records yet');
    });

    it('shows a not-found state when the backend answers 404 for the entity', async () => {
      const req = await open();
      req.flush({ detail: 'Not found' }, { status: 404, statusText: 'Not Found' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be found');
      expect(root.querySelector('table')).toBeNull();
    });

    it('filters by client, invoice number, tax id or description', async () => {
      await flushRows(await open(), [
        income('1', { client_name: 'Acme SL', invoice_number: 'A-1' }),
        income('2', { client_name: 'Beta SA', invoice_number: 'B-7' }),
        income('3', { client_name: 'Gamma', invoice_number: 'C-3', client_tax_id: 'B99999999' }),
        income('4', { client_name: 'Delta', invoice_number: 'D-4', description: 'consulting' }),
      ]);
      const filter = await loader.getHarness(MatInputHarness);

      await filter.setValue('beta');
      expect(await column('client_name')).toEqual(['Beta SA']);
      await filter.setValue('C-3');
      expect(await column('client_name')).toEqual(['Gamma']);
      await filter.setValue('99999999');
      expect(await column('client_name')).toEqual(['Gamma']);
      await filter.setValue('consult');
      expect(await column('client_name')).toEqual(['Delta']);
      await filter.setValue('zzz');
      expect(root.textContent).toContain('No income record matches the search');
    });

    it('lists the newest issue date first', async () => {
      await flushRows(await open(), [
        income('1', { issue_date: '2026-01-10', client_name: 'A' }),
        income('2', { issue_date: '2026-03-05', client_name: 'B' }),
        income('3', { issue_date: '2026-02-20', client_name: 'C' }),
      ]);
      expect(await column('client_name')).toEqual(['B', 'C', 'A']);
    });

    it("shows the new entity's incomes after switching and cancels the previous entity's pending request", async () => {
      const entities = TestBed.inject(EntityContext);
      const pendingForA = await open();

      entities.select('b');
      await settle();

      // a's request is cancelled, so its reply can never replace b's data; b is loading, not empty
      expect(pendingForA.cancelled).toBe(true);
      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.textContent).not.toContain('No income records yet');

      await flushRows(backend.expectOne('/api/v1/entities/b/incomes'), [income('9', { entity_id: 'b', client_name: 'Entity B client' })]);
      expect(await column('client_name')).toEqual(['Entity B client']);
    });
  });

  describe('opening the form pages', () => {
    it('goes to the create page from the add button instead of opening a dialog', async () => {
      await flushRows(await open(), [income('1')]);

      await clickAdd(/Add income record$/);

      expect(router().url).toBe('/ingresos/nuevo');
      expect(document.querySelector('mat-dialog-container')).toBeNull();
    });

    it('goes to the edit page of the row, by its id', async () => {
      await flushRows(await open(), [income('1', { client_name: 'Acme SL' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Edit income record 2026-001"]' }))).click();
      await settle();

      expect(router().url).toBe('/ingresos/1');
      expect(document.querySelector('mat-dialog-container')).toBeNull();
    });

    it('carries the filter and the sort to the form page, so the way back finds the list as it was left', async () => {
      await flushRows(await open(), [
        income('1', { client_name: 'Acme SL', base_amount: '5.00' }),
        income('2', { client_name: 'Beta SA', invoice_number: 'B-2', base_amount: '9.00' }),
      ]);
      await (await loader.getHarness(MatInputHarness)).setValue('beta');
      await (await loader.getHarness(MatSortHeaderHarness.with({ label: /^Tax base/ }))).click();
      await settle();
      expect(router().url).toBe('/?q=beta&sort=base_amount&dir=asc');

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Edit income record B-2"]' }))).click();
      await settle();

      expect(router().url).toBe('/ingresos/2?q=beta&sort=base_amount&dir=asc');
    });

    it('goes to the create page with the id of the row as copy, and Add still opens an empty one', async () => {
      await flushRows(await open(), [income('7', { invoice_number: 'B-7' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Copy income record B-7"]' }))).click();
      await settle();

      expect(router().url).toBe('/ingresos/nuevo?copy=7');
      expect(document.querySelector('mat-dialog-container')).toBeNull();

      await router().navigateByUrl('/');
      await clickAdd(/Add income record$/);
      expect(router().url).toBe('/ingresos/nuevo');
    });

    it('carries the filter and the sort to the copy page beside the copy id', async () => {
      await flushRows(await open(), [
        income('1', { client_name: 'Acme SL', base_amount: '5.00' }),
        income('2', { client_name: 'Beta SA', invoice_number: 'B-2', base_amount: '9.00' }),
      ]);
      await (await loader.getHarness(MatInputHarness)).setValue('beta');
      await settle();

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Copy income record B-2"]' }))).click();
      await settle();

      const url = new URL(router().url, 'http://x');
      expect(url.pathname).toBe('/ingresos/nuevo');
      expect(url.searchParams.get('copy')).toBe('2');
      expect(url.searchParams.get('q')).toBe('beta');
    });

    it('shows a list opened with a filter and a sort in the address as the address says', async () => {
      await router().navigateByUrl('/?q=beta&sort=client_name&dir=desc');
      await flushRows(await open(), [income('1', { client_name: 'Acme SL' }), income('2', { client_name: 'Beta SA' }), income('3', { client_name: 'Beta Two' })]);

      expect(await (await loader.getHarness(MatInputHarness)).getValue()).toBe('beta');
      expect(await column('client_name')).toEqual(['Beta Two', 'Beta SA']);
    });
  });

  describe('deleting', () => {
    it('offers no delete on an issued invoice', async () => {
      await flushRows(await open(), [income('1', { issued_at: '2026-07-31T10:00:00Z' })]);

      const labels = [...(fixture.nativeElement as HTMLElement).querySelectorAll('td button')].map((b) => b.getAttribute('aria-label'));
      expect(labels.some((label) => label?.startsWith('Edit'))).toBe(true);
      expect(labels.some((label) => label?.startsWith('Delete'))).toBe(false);
    });

    it('asks for confirmation before deleting and leaves the income alone if cancelled', async () => {
      await flushRows(await open(), [income('1', { client_name: 'Acme SL' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete income record 2026-001"]' }))).click();
      const text = await (await overlay().getHarness(MatDialogHarness)).getText();
      expect(text).toContain('2026-001');
      expect(text).toContain('Acme SL');

      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();

      backend.expectNone(() => true);
      expect(await column('client_name')).toEqual(['Acme SL']);
    });

    it('deletes after confirmation and the income disappears once the list is reloaded', async () => {
      await flushRows(await open(), [income('1')]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete income record 2026-001"]' }))).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();

      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a/incomes/1' }).flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      await flushRows(backend.expectOne('/api/v1/entities/a/incomes'), []);

      expect(root.textContent).toContain('No income records yet');
      expect(root.querySelector('table')).toBeNull();
    });
  });
});
