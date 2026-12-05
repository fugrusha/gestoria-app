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
import { MatSnackBarHarness } from '@angular/material/snack-bar/testing';
import { MatSortHeaderHarness } from '@angular/material/sort/testing';
import { MatTableHarness } from '@angular/material/table/testing';
import { Router, provideRouter } from '@angular/router';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { TokenStore } from '../core/token-store';
import { ExpenseList } from './expense-list';
import { Expense } from './expenses-data';
import { LOCALE_KEY } from '../core/storage-keys';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

const expense = (id: string, over: Partial<Expense> = {}): Expense => ({
  currency: 'EUR',
  original_amount: null,
  exchange_rate: null,
  exchange_rate_date: null,
  exchange_rate_source: null,
  id,
  entity_id: 'a',
  category: '621',
  provider_name: 'Landlord SL',
  expense_date: '2026-03-31',
  base_amount: '100.00',
  iva_rate: '21.00',
  deductible_percentage: '100.00',
  operation_type: 'taxable',
  invoice_type: 'F1',
  iva_amount: '21.00',
  deductible_base_amount: '100.00',
  total_amount: '121.00',
  asset_id: null,
  ...over,
});

/** Stands in for the form page, which is not what these specs are about. */
@Component({ template: '' })
class FormPageStub {}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('ExpenseList', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<ExpenseList>;
  let loader: HarnessLoader;
  let root: HTMLElement;

  /** Opens the list for entity "a" and returns the pending expenses request. */
  async function open(): Promise<TestRequest> {
    TestBed.inject(TokenStore).set('tok');
    const entities = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush([entity('a'), entity('b')]);
    await settle();
    expect(entities.selected()?.id).toBe('a');

    fixture = TestBed.createComponent(ExpenseList);
    loader = TestbedHarnessEnvironment.loader(fixture);
    root = fixture.nativeElement;
    // not whenStable(): it waits for pending HTTP, and this request is flushed by the caller
    await settle();
    return backend.expectOne('/api/v1/entities/a/expenses');
  }

  async function flushRows(req: TestRequest, rows: Expense[]): Promise<void> {
    req.flush(rows);
    await settle();
    await fixture.whenStable();
  }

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
          { path: 'gastos/nuevo', component: FormPageStub },
          { path: 'gastos/:id', component: FormPageStub },
        ]),
        // jsdom never fires animation events, so dialogs would otherwise not report "closed"
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('shows a spinner, not an empty list, while loading', async () => {
    const req = await open();
    expect(root.querySelector('mat-spinner')).not.toBeNull();
    expect(root.textContent).not.toContain('No expenses yet');
    expect(root.querySelector('table')).toBeNull();
    await flushRows(req, []);
  });

  it('lists each gasto with date, provider, category, base, IVA and total as the backend returned them', async () => {
    const req = await open();
    await flushRows(req, [expense('1', { base_amount: '1234.50', iva_amount: '259.25', total_amount: '1493.75' })]);

    const table = await loader.getHarness(MatTableHarness);
    const rows = await table.getCellTextByIndex();
    expect(rows.map((cells) => cells.slice(0, 6))).toEqual([['31/03/2026', 'Landlord SL', '621. Rentals and royalties (rental costs)', '1,234.50', '259.25', '1,493.75']]);
  });

  it('marks a gasto that has an asset and no other', async () => {
    const req = await open();
    await flushRows(req, [
      expense('1', { provider_name: 'PCComponentes', category: '6293', asset_id: 'a1' }),
      expense('2', { provider_name: 'Landlord SL' }),
    ]);

    const table = await loader.getHarness(MatTableHarness);
    const categories = (await table.getCellTextByColumnName())['category'].text;
    expect(categories).toEqual(['6293. Office supplies · amortized', '621. Rentals and royalties (rental costs)']);
  });

  it('finds the amortized gastos by the mark', async () => {
    const req = await open();
    await flushRows(req, [
      expense('1', { provider_name: 'PCComponentes', category: '6293', asset_id: 'a1' }),
      expense('2', { provider_name: 'Landlord SL' }),
    ]);

    await (await loader.getHarness(MatInputHarness)).setValue('amortized');

    const table = await loader.getHarness(MatTableHarness);
    expect((await table.getCellTextByColumnName())['provider_name'].text).toEqual(['PCComponentes']);
  });

  it('shows an empty state when the entity has no gastos', async () => {
    const req = await open();
    await flushRows(req, []);
    expect(root.textContent).toContain('No expenses yet');
    expect(root.querySelector('table')).toBeNull();
  });

  it('shows an error with retry, not an empty list, when loading fails, and recovers on retry', async () => {
    const req = await open();
    req.flush({}, { status: 500, statusText: 'Server Error' });
    await settle();
    await fixture.whenStable();

    expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be loaded');
    expect(root.textContent).not.toContain('No expenses yet');

    [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Retry')!.click();
    await settle();
    await flushRows(backend.expectOne('/api/v1/entities/a/expenses'), [expense('1')]);
    expect(root.querySelector('table')).not.toBeNull();
    expect(root.querySelector('[role=alert]')).toBeNull();
  });

  it('shows a not-found state when the backend answers 404 for the entity', async () => {
    const req = await open();
    req.flush({ detail: 'Not found' }, { status: 404, statusText: 'Not Found' });
    await settle();
    await fixture.whenStable();

    expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be found');
    expect(root.querySelector('table')).toBeNull();
  });

  it('filters by provider, category or description', async () => {
    const req = await open();
    await flushRows(req, [
      expense('1', { provider_name: 'Landlord SL' }),
      expense('2', { provider_name: 'Mutua', category: '625' }),
      expense('3', { provider_name: 'Cafe', description: 'client lunch' }),
    ]);
    const filter = await loader.getHarness(MatInputHarness);
    const table = await loader.getHarness(MatTableHarness);
    const providers = async () => (await table.getCellTextByColumnName())['provider_name'].text;

    await filter.setValue('insurance');
    expect(await providers()).toEqual(['Mutua']);
    await filter.setValue('lunch');
    expect(await providers()).toEqual(['Cafe']);
    await filter.setValue('');
    expect((await providers()).length).toBe(3);
    await filter.setValue('zzz');
    expect(root.textContent).toContain('No expense matches the search');
  });

  it('sorts newest first by default and re-sorts amounts numerically, not as text', async () => {
    const req = await open();
    // newest first is B, C, A; by base ascending it is C, B, A; as text "100.00" would sort before "25.50"
    await flushRows(req, [
      expense('1', { expense_date: '2026-01-10', provider_name: 'A', base_amount: '100.00' }),
      expense('2', { expense_date: '2026-03-05', provider_name: 'B', base_amount: '25.50' }),
      expense('3', { expense_date: '2026-02-20', provider_name: 'C', base_amount: '9.00' }),
    ]);
    const table = await loader.getHarness(MatTableHarness);
    const providers = async () => (await table.getCellTextByColumnName())['provider_name'].text;

    expect(await providers()).toEqual(['B', 'C', 'A']);

    const base = await loader.getHarness(MatSortHeaderHarness.with({ label: 'Tax base (€)' }));
    await base.click();
    expect(await providers()).toEqual(['C', 'B', 'A']);
    await base.click();
    expect(await providers()).toEqual(['A', 'B', 'C']);
  });

  it("shows the new entity's gastos after switching and cancels the previous entity's pending request", async () => {
    const entities = TestBed.inject(EntityContext);
    const pendingForA = await open(); // still waiting for entity a's gastos

    entities.select('b');
    await settle();

    // a's request is cancelled, so its reply can never replace b's data; b is loading, not empty
    expect(pendingForA.cancelled).toBe(true);
    expect(root.querySelector('mat-spinner')).not.toBeNull();
    expect(root.textContent).not.toContain('No expenses yet');

    await flushRows(backend.expectOne('/api/v1/entities/b/expenses'), [expense('9', { entity_id: 'b', provider_name: 'Entity B supplier' })]);
    const table = await loader.getHarness(MatTableHarness);
    expect((await table.getCellTextByColumnName())['provider_name'].text).toEqual(['Entity B supplier']);
  });

  it("drops the previous entity's rows while the next entity loads", async () => {
    const entities = TestBed.inject(EntityContext);
    await flushRows(await open(), [expense('1', { provider_name: 'Entity A supplier' })]);

    entities.select('b');
    await settle();

    expect(root.querySelector('mat-spinner')).not.toBeNull();
    expect(root.textContent).not.toContain('Entity A supplier');
    await flushRows(backend.expectOne('/api/v1/entities/b/expenses'), []);
  });
  describe('opening the form pages', () => {
    it('goes to the create page from the add button instead of opening a dialog', async () => {
      await flushRows(await open(), [expense('1')]);

      await clickAdd(/Add expense$/);

      expect(router().url).toBe('/gastos/nuevo');
      expect(document.querySelector('mat-dialog-container')).toBeNull();
    });

    it('goes to the create page from the empty state', async () => {
      await flushRows(await open(), []);

      await clickAdd('Add your first expense');

      expect(router().url).toBe('/gastos/nuevo');
    });

    it('goes to the edit page of the row, by its id', async () => {
      await flushRows(await open(), [expense('1', { provider_name: 'Landlord SL' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Edit expense from Landlord SL"]' }))).click();
      await settle();

      expect(router().url).toBe('/gastos/1');
      expect(document.querySelector('mat-dialog-container')).toBeNull();
    });

    it('carries the filter and the sort to the form page, so the way back finds the list as it was left', async () => {
      await flushRows(await open(), [
        expense('1', { provider_name: 'Landlord SL', base_amount: '5.00' }),
        expense('2', { provider_name: 'Mutua', category: '625', base_amount: '9.00' }),
      ]);
      await (await loader.getHarness(MatInputHarness)).setValue('mutua');
      await (await loader.getHarness(MatSortHeaderHarness.with({ label: 'Tax base (€)' }))).click();
      await settle();
      expect(router().url).toBe('/?q=mutua&sort=base_amount&dir=asc');

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Edit expense from Mutua"]' }))).click();
      await settle();

      expect(router().url).toBe('/gastos/2?q=mutua&sort=base_amount&dir=asc');
    });

    it('goes to the create page with the id of the row as copy, and Add still opens an empty one', async () => {
      await flushRows(await open(), [expense('7', { provider_name: 'Landlord SL' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Copy expense from Landlord SL"]' }))).click();
      await settle();

      expect(router().url).toBe('/gastos/nuevo?copy=7');
      expect(document.querySelector('mat-dialog-container')).toBeNull();

      await router().navigateByUrl('/');
      await clickAdd(/Add expense$/);
      expect(router().url).toBe('/gastos/nuevo');
    });

    it('carries the filter and the sort to the copy page beside the copy id', async () => {
      await flushRows(await open(), [
        expense('1', { provider_name: 'Landlord SL', base_amount: '5.00' }),
        expense('2', { provider_name: 'Mutua', category: '625', base_amount: '9.00' }),
      ]);
      await (await loader.getHarness(MatInputHarness)).setValue('mutua');
      await settle();

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Copy expense from Mutua"]' }))).click();
      await settle();

      const url = new URL(router().url, 'http://x');
      expect(url.pathname).toBe('/gastos/nuevo');
      expect(url.searchParams.get('copy')).toBe('2');
      expect(url.searchParams.get('q')).toBe('mutua');
    });

    it('shows a list opened with a filter and a sort in the address as the address says', async () => {
      await router().navigateByUrl('/?q=a&sort=provider_name&dir=desc');
      await flushRows(await open(), [expense('1', { provider_name: 'Alfa' }), expense('2', { provider_name: 'Beta' }), expense('3', { provider_name: 'Zeta' })]);

      expect(await (await loader.getHarness(MatInputHarness)).getValue()).toBe('a');
      const table = await loader.getHarness(MatTableHarness);
      expect((await table.getCellTextByColumnName())['provider_name'].text).toEqual(['Zeta', 'Beta', 'Alfa']);
    });
  });

  describe('deleting', () => {
    /** Harness access to dialogs and snack bars, which render in the overlay outside the component. */
    const overlay = () => TestbedHarnessEnvironment.documentRootLoader(fixture);

    it('asks for confirmation before deleting and leaves the gasto alone if cancelled', async () => {
      await flushRows(await open(), [expense('1', { provider_name: 'Landlord SL' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete expense from Landlord SL"]' }))).click();
      expect(await (await overlay().getHarness(MatDialogHarness)).getText()).toContain('Landlord SL');

      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();

      backend.expectNone(() => true);
      const table = await loader.getHarness(MatTableHarness);
      expect((await table.getCellTextByColumnName())['provider_name'].text).toEqual(['Landlord SL']);
    });

    it('deletes after confirmation and the gasto disappears once the list is reloaded', async () => {
      await flushRows(await open(), [expense('1', { provider_name: 'Landlord SL' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete expense from Landlord SL"]' }))).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();

      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a/expenses/1' }).flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      await flushRows(backend.expectOne('/api/v1/entities/a/expenses'), []);

      expect(root.textContent).toContain('No expenses yet');
      expect(root.querySelector('table')).toBeNull();
    });

    it('shows the translated reason, not the backend text, when a gasto with an asset is refused', async () => {
      await flushRows(await open(), [expense('1', { provider_name: 'Landlord SL', asset_id: 'a1' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete expense from Landlord SL"]' }))).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();
      backend
        .expectOne({ method: 'DELETE', url: '/api/v1/entities/a/expenses/1' })
        .flush({ detail: 'Delete the asset of this gasto first' }, { status: 409, statusText: 'Conflict' });
      await settle();

      const message = await (await overlay().getHarness(MatSnackBarHarness)).getMessage();
      expect(message).toContain('Delete its asset in Bienes first');
      backend.expectNone(() => true);
      const table = await loader.getHarness(MatTableHarness);
      expect((await table.getCellTextByColumnName())['provider_name'].text).toEqual(['Landlord SL']);
    });

    it('keeps the gasto and shows why when deleting fails', async () => {
      await flushRows(await open(), [expense('1', { provider_name: 'Landlord SL' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete expense from Landlord SL"]' }))).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();
      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a/expenses/1' }).flush({ detail: 'Expense not found' }, { status: 404, statusText: 'Not Found' });
      await settle();

      expect(await (await overlay().getHarness(MatSnackBarHarness)).getMessage()).toContain('Expense not found');
      backend.expectNone(() => true);
      const table = await loader.getHarness(MatTableHarness);
      expect((await table.getCellTextByColumnName())['provider_name'].text).toEqual(['Landlord SL']);
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));

    const overlay = () => TestbedHarnessEnvironment.documentRootLoader(fixture);

    it('marks a gasto that has an asset in Spanish', async () => {
      const req = await open();
      await flushRows(req, [expense('1', { category: '6293', asset_id: 'a1' })]);

      const table = await loader.getHarness(MatTableHarness);
      expect((await table.getCellTextByColumnName())['category'].text).toEqual(['6293. Material de Oficina · amortizado']);
    });

    it('explains in Spanish why a gasto with an asset cannot be deleted', async () => {
      await flushRows(await open(), [expense('1', { provider_name: 'Landlord SL', asset_id: 'a1' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Eliminar gasto de Landlord SL"]' }))).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Eliminar' }))).click();
      await settle();
      backend
        .expectOne({ method: 'DELETE', url: '/api/v1/entities/a/expenses/1' })
        .flush({ detail: 'Delete the asset of this gasto first' }, { status: 409, statusText: 'Conflict' });
      await settle();

      expect(await (await overlay().getHarness(MatSnackBarHarness)).getMessage()).toContain('Elimina primero ese bien');
    });

    it('words the heading, columns, rows, count and row actions in Spanish', async () => {
      const req = await open();
      await flushRows(req, [expense('1', { base_amount: '1234.50', iva_amount: '259.25', total_amount: '1493.75' })]);

      expect(root.querySelector('h1')?.textContent).toBe('Gastos');
      const table = await loader.getHarness(MatTableHarness);
      expect((await table.getCellTextByIndex()).map((cells) => cells.slice(0, 6))).toEqual([
        ['31/03/2026', 'Landlord SL', '621. Arrendamientos y cánones (coste de los alquileres)', '1.234,50', '259,25', '1.493,75'],
      ]);
      expect(await (await loader.getHarness(MatSortHeaderHarness.with({ label: 'Base imponible (€)' }))).getLabel()).toBe('Base imponible (€)');
      expect(root.querySelector('[aria-label="Editar gasto de Landlord SL"]')).not.toBeNull();
      expect(root.querySelector('[aria-label="Copiar gasto de Landlord SL"]')).not.toBeNull();
      expect(root.querySelector('[aria-label="Eliminar gasto de Landlord SL"]')).not.toBeNull();
      expect(root.textContent).toContain('1 gasto');
    });

    it('words the empty and no-match states in Spanish', async () => {
      const req = await open();
      await flushRows(req, []);
      expect(root.textContent).toContain('Aún no hay gastos.');
      expect(root.textContent).toContain('Añade tu primer gasto');
    });
  });
});
