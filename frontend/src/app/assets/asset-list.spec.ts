import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSnackBarHarness } from '@angular/material/snack-bar/testing';
import { MatSortHeaderHarness } from '@angular/material/sort/testing';
import { MatTableHarness } from '@angular/material/table/testing';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { TokenStore } from '../core/token-store';
import { AssetList } from './asset-list';
import { Asset } from './assets-data';
import { LOCALE_KEY } from '../core/storage-keys';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

const asset = (id: string, over: Partial<Asset> = {}): Asset => ({
  id,
  entity_id: 'a',
  description: 'MacBook Pro',
  acquisition_date: '2026-01-15',
  acquisition_cost: '2400.00',
  annual_amortization_amount: '300.00',
  amortization_method: 'monthly',
  expense_id: null,
  ...over,
});

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('AssetList', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<AssetList>;
  let loader: HarnessLoader;
  let root: HTMLElement;

  /** Opens the list for entity "a" and returns the pending assets request. */
  async function open(): Promise<TestRequest> {
    TestBed.inject(TokenStore).set('tok');
    const entities = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush([entity('a'), entity('b')]);
    await settle();
    expect(entities.selected()?.id).toBe('a');

    fixture = TestBed.createComponent(AssetList);
    loader = TestbedHarnessEnvironment.loader(fixture);
    root = fixture.nativeElement;
    // not whenStable(): it waits for pending HTTP, and this request is flushed by the caller
    await settle();
    return backend.expectOne('/api/v1/entities/a/assets');
  }

  async function flushRows(req: TestRequest, rows: Asset[]): Promise<void> {
    req.flush(rows);
    await settle();
    await fixture.whenStable();
  }

  /** Harness access to dialogs, which render in the overlay outside the component. */
  const overlay = () => TestbedHarnessEnvironment.documentRootLoader(fixture);
  const column = async (name: string) => (await (await loader.getHarness(MatTableHarness)).getCellTextByColumnName())[name].text;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        // jsdom never fires animation events, so dialogs would otherwise not report "closed"
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  describe('listing', () => {
    it('lists each asset with date, description, cost, annual amortization and method as the backend returned them', async () => {
      await flushRows(await open(), [
        asset('1', { acquisition_cost: '1234.50', annual_amortization_amount: '300.5', amortization_method: 'full_year' }),
      ]);

      const rows = await (await loader.getHarness(MatTableHarness)).getCellTextByIndex();
      expect(rows.map((cells) => cells.slice(0, 5))).toEqual([['15/01/2026', 'MacBook Pro', '1,234.50', '300.50', 'Full year']]);
      expect(root.querySelector('h1')?.textContent).toBe('Investment assets');
    });

    it('tells the user the amortization counts in Modelo 130 and must not be duplicated as a gasto, whether or not there are assets', async () => {
      const req = await open();
      const note = () => root.querySelector('.notice')!.textContent!;
      expect(note()).toContain('included in your Modelo 130');

      await flushRows(req, []);
      expect(note()).toContain('included in your Modelo 130');
      expect(note()).toContain('as an expense');
      expect(note()).toContain('amortization accounts (680, 681 or 682)');
      expect(root.textContent).toContain('No assets yet');
    });

    it('reads in Spanish by default: heading, the double-deduction warning, method and amounts', async () => {
      localStorage.removeItem(LOCALE_KEY);
      const req = await open();
      await flushRows(req, [asset('1', { acquisition_cost: '1234.50', annual_amortization_amount: '300.50', amortization_method: 'full_year' })]);

      expect(root.querySelector('h1')?.textContent).toBe('Bienes de inversión');
      expect(root.querySelector('.notice')!.textContent).toContain('Modelo 130');
      expect(root.querySelector('.notice')!.textContent).toContain('cuentas de amortización (680, 681 o 682)');
      const rows = await (await loader.getHarness(MatTableHarness)).getCellTextByIndex();
      expect(rows[0].slice(0, 5)).toEqual(['15/01/2026', 'MacBook Pro', '1.234,50', '300,50', 'Año completo']);
      expect(root.querySelector('[aria-label="Editar bien MacBook Pro"]')).not.toBeNull();
    });

    it('marks an asset that comes from a gasto and no other', async () => {
      await flushRows(await open(), [asset('1', { expense_id: 'x1' }), asset('2', { description: 'Standing desk' })]);

      expect((await column('description')).sort()).toEqual(['MacBook Pro · from a gasto', 'Standing desk']);
    });

    it('marks it in Spanish too', async () => {
      localStorage.removeItem(LOCALE_KEY);
      await flushRows(await open(), [asset('1', { expense_id: 'x1' })]);

      expect(await column('description')).toEqual(['MacBook Pro · de un gasto']);
    });

    it('tells the user an asset entered on its own carries no IVA into Modelo 303, and where to enter a purchase instead', async () => {
      await flushRows(await open(), []);

      const note = root.querySelector('.notice')!.textContent!;
      expect(note).toContain('carries no IVA into Modelo 303');
      expect(note).toContain('enter it in Gastos and mark it as amortized');
    });

    it('says the same in Spanish', async () => {
      localStorage.removeItem(LOCALE_KEY);
      await flushRows(await open(), []);

      const note = root.querySelector('.notice')!.textContent!;
      expect(note).toContain('no lleva su IVA al Modelo 303');
      expect(note).toContain('regístrala en Gastos y marca que se amortiza');
    });

    it('shows a spinner, not an empty list, while loading', async () => {
      const req = await open();
      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.textContent).not.toContain('No assets yet');
      await flushRows(req, []);
    });

    it('shows an empty state with a way to add the first asset', async () => {
      await flushRows(await open(), []);
      expect(root.textContent).toContain('No assets yet');
      expect(root.querySelector('table')).toBeNull();

      await (await loader.getHarness(MatButtonHarness.with({ text: 'Add your first asset' }))).click();
      expect(await (await overlay().getHarness(MatDialogHarness)).getText()).toContain('New asset');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    });

    it('shows an error, not an empty list, when loading fails', async () => {
      const req = await open();
      req.flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('Your assets could not be loaded.');
      expect(root.textContent).not.toContain('No assets yet');
    });

    it('shows a not-found state when the backend answers 404 for the entity', async () => {
      const req = await open();
      req.flush({ detail: 'Not found' }, { status: 404, statusText: 'Not Found' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be found');
      expect(root.querySelector('table')).toBeNull();
    });

    it('filters by description', async () => {
      await flushRows(await open(), [
        asset('1', { description: 'MacBook Pro' }),
        asset('2', { description: 'Standing desk' }),
        asset('3', { description: 'Office chair' }),
      ]);
      const filter = await loader.getHarness(MatInputHarness);

      await filter.setValue('desk');
      expect(await column('description')).toEqual(['Standing desk']);
      await filter.setValue('zzz');
      expect(root.textContent).toContain('No asset matches the search');
    });

    it('lists the newest acquisition first', async () => {
      await flushRows(await open(), [
        asset('1', { acquisition_date: '2026-01-10', description: 'A' }),
        asset('2', { acquisition_date: '2026-03-05', description: 'B' }),
        asset('3', { acquisition_date: '2026-02-20', description: 'C' }),
      ]);
      expect(await column('description')).toEqual(['B', 'C', 'A']);
    });

    it('sorts by cost numerically and still shows each amount as returned', async () => {
      await flushRows(await open(), [
        asset('1', { description: 'Small', acquisition_cost: '99.90' }),
        asset('2', { description: 'Big', acquisition_cost: '1000.00' }),
        asset('3', { description: 'Mid', acquisition_cost: '250.50' }),
      ]);

      const header = await loader.getHarness(MatSortHeaderHarness.with({ label: 'Cost (€)' }));
      await header.click();

      expect(await column('description')).toEqual(['Small', 'Mid', 'Big']);
      expect(await column('acquisition_cost')).toEqual(['99.90', '250.50', '1,000.00']);
    });

    it("shows the new entity's assets after switching and cancels the previous entity's pending request", async () => {
      const entities = TestBed.inject(EntityContext);
      const pendingForA = await open();

      entities.select('b');
      await settle();

      expect(pendingForA.cancelled).toBe(true);
      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.textContent).not.toContain('No assets yet');

      await flushRows(backend.expectOne('/api/v1/entities/b/assets'), [asset('9', { entity_id: 'b', description: 'Entity B asset' })]);
      expect(await column('description')).toEqual(['Entity B asset']);
    });
  });

  describe('creating, editing and deleting', () => {
    const field = async (label: RegExp) =>
      (await (await overlay().getHarness(MatFormFieldHarness.with({ floatingLabelText: label }))).getControl()) as MatInputHarness;

    it('reloads the list after an asset is created', async () => {
      await flushRows(await open(), []);
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Add your first asset' }))).click();

      await (await field(/^Description/)).setValue('Standing desk');
      await (await field(/^Acquisition date/)).setValue('2026-04-01');
      await (await field(/^Acquisition cost/)).setValue('600');
      await (await field(/^Annual amortization/)).setValue('120');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Save' }))).click();
      await settle();

      const post = backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/assets' });
      expect(post.request.body).toEqual({
        description: 'Standing desk',
        acquisition_date: '2026-04-01',
        acquisition_cost: '600',
        annual_amortization_amount: '120',
        amortization_method: 'monthly',
      });
      post.flush(asset('new', { description: 'Standing desk' }), { status: 201, statusText: 'Created' });
      await settle();

      await flushRows(backend.expectOne('/api/v1/entities/a/assets'), [
        asset('new', { description: 'Standing desk', acquisition_cost: '600.00', annual_amortization_amount: '120.00' }),
      ]);
      expect(await column('description')).toEqual(['Standing desk']);
      expect(await column('acquisition_cost')).toEqual(['600.00']);
    });

    it('opens the dialog pre-filled to edit and reloads the list once it is saved', async () => {
      await flushRows(await open(), [asset('1', { amortization_method: 'quarterly' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Edit asset MacBook Pro"]' }))).click();
      expect(await (await overlay().getHarness(MatDialogHarness)).getText()).toContain('Edit asset');
      expect(await (await field(/^Description/)).getValue()).toBe('MacBook Pro');

      await (await field(/^Annual amortization/)).setValue('250');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Save' }))).click();
      await settle();

      const patch = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a/assets/1' });
      expect(patch.request.body.annual_amortization_amount).toBe('250');
      expect(patch.request.body.amortization_method).toBe('quarterly');
      patch.flush(asset('1', { annual_amortization_amount: '250' }));
      await settle();

      await flushRows(backend.expectOne('/api/v1/entities/a/assets'), [asset('1', { annual_amortization_amount: '250.00' })]);
      expect(await column('annual_amortization_amount')).toEqual(['250.00']);
    });

    it('does not reload if the dialog is cancelled', async () => {
      await flushRows(await open(), [asset('1')]);

      await (await loader.getHarness(MatButtonHarness.with({ text: /Add asset$/ }))).click();
      expect(await (await overlay().getHarness(MatDialogHarness)).getText()).toContain('New asset');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();

      backend.expectNone(() => true);
    });

    it('warns that past Modelo 130 quarters will change, and leaves the asset alone if cancelled', async () => {
      await flushRows(await open(), [asset('1')]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete asset MacBook Pro"]' }))).click();
      const text = await (await overlay().getHarness(MatDialogHarness)).getText();
      expect(text).toContain('MacBook Pro');
      expect(text).toContain('will no longer count in Modelo 130 for any quarter');

      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();

      backend.expectNone(() => true);
      expect(await column('description')).toEqual(['MacBook Pro']);
    });

    it('says the gasto stays and counts as a current expense when the asset comes from one', async () => {
      await flushRows(await open(), [asset('1', { expense_id: 'x1' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete asset MacBook Pro"]' }))).click();
      const text = await (await overlay().getHarness(MatDialogHarness)).getText();
      expect(text).toContain('will no longer count in Modelo 130 for any quarter');
      expect(text).toContain('The gasto is not deleted and will count in Modelo 130 as a current expense');

      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();
      backend.expectNone(() => true);
    });

    it('does not mention a gasto when the asset has none', async () => {
      await flushRows(await open(), [asset('1')]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete asset MacBook Pro"]' }))).click();
      expect(await (await overlay().getHarness(MatDialogHarness)).getText()).not.toContain('gasto');

      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();
    });

    it('deletes after confirmation and the asset disappears once the list is reloaded', async () => {
      await flushRows(await open(), [asset('1')]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete asset MacBook Pro"]' }))).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();

      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a/assets/1' }).flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      await flushRows(backend.expectOne('/api/v1/entities/a/assets'), []);

      expect(root.textContent).toContain('No assets yet');
      expect(root.querySelector('table')).toBeNull();
    });

    it('keeps the asset and shows the failure when the backend rejects the deletion', async () => {
      await flushRows(await open(), [asset('1')]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete asset MacBook Pro"]' }))).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();

      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a/assets/1' }).flush({ detail: 'Asset not found' }, { status: 404, statusText: 'Not Found' });
      await settle();

      expect(await (await overlay().getHarness(MatSnackBarHarness)).getMessage()).toContain('Asset not found');
      backend.expectNone(() => true);
      expect(await column('description')).toEqual(['MacBook Pro']);
    });
  });
});
