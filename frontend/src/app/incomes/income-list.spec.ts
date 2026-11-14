import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader, manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatTableHarness } from '@angular/material/table/testing';
import { vi } from 'vitest';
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

  /**
   * Clicks an add button. The create dialog's contact picker then asks for the entity's contacts;
   * answering here lets the harness settle (it would wait on the pending request forever).
   */
  async function clickAdd(text: string | RegExp): Promise<void> {
    const add = await loader.getHarness(MatButtonHarness.with({ text }));
    await manualChangeDetection(async () => {
      await add.click();
    });
    await settle();
    backend.expectOne('/api/v1/entities/a/contacts').flush([]);
    backend.expectOne((request) => request.url === '/api/v1/entities/a/incomes/next-number').flush({ invoice_number: '260001' });
    await settle();
  }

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
      expect(await (await overlay().getHarness(MatDialogHarness)).getText()).toContain('New income record');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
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

  describe('creating, editing and deleting', () => {
    const field = async (label: RegExp) =>
      (await (await overlay().getHarness(MatFormFieldHarness.with({ floatingLabelText: label }))).getControl()) as MatInputHarness;

    it('reloads the list with the backend\'s computed amounts after an income is created', async () => {
      await flushRows(await open(), []);
      await clickAdd('Add your first income record');

      await (await field(/^Invoice number/)).setValue('2026-002');
      await (await field(/^Date/)).setValue('2026-04-01');
      await (await field(/^Client$/)).setValue('Beta SA');
      await (await field(/^Base amount/)).setValue('500');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Save' }))).click();
      await settle();

      const post = backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/incomes' });
      expect(post.request.body).toEqual({ invoice_number: '2026-002', issue_date: '2026-04-01', client_name: 'Beta SA', base_amount: '500', category: '705' });
      post.flush(income('new', { client_name: 'Beta SA' }), { status: 201, statusText: 'Created' });
      await settle();

      // the list is re-fetched rather than patched locally, so the amounts shown are the backend's
      await flushRows(backend.expectOne('/api/v1/entities/a/incomes'), [income('new', { client_name: 'Beta SA', base_amount: '500.00', iva_amount: '105.00' })]);
      expect(await column('client_name')).toEqual(['Beta SA']);
      expect(await column('iva_amount')).toEqual(['105.00']);
    });

    it('opens the dialog pre-filled to edit and reloads the list once it is saved', async () => {
      await flushRows(await open(), [income('1', { client_name: 'Acme SL' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Edit income record 2026-001"]' }))).click();
      expect(await (await overlay().getHarness(MatDialogHarness)).getText()).toContain('Edit income record');
      expect(await (await field(/^Client$/)).getValue()).toBe('Acme SL');

      await (await field(/^Base amount/)).setValue('2000');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Save' }))).click();
      await settle();

      const patch = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a/incomes/1' });
      expect(patch.request.body.base_amount).toBe('2000');
      patch.flush(income('1', { base_amount: '2000' }));
      await settle();

      await flushRows(backend.expectOne('/api/v1/entities/a/incomes'), [income('1', { base_amount: '2000.00', iva_amount: '420.00' })]);
      expect(await column('base_amount')).toEqual(['2,000.00']);
      expect(await column('iva_amount')).toEqual(['420.00']);
    });

    it('does not reload if the dialog is cancelled', async () => {
      await flushRows(await open(), [income('1')]);

      await clickAdd(/Add income record$/);
      expect(await (await overlay().getHarness(MatDialogHarness)).getText()).toContain('New income record');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();

      backend.expectNone(() => true);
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
