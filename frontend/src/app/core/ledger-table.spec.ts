import { HttpErrorResponse, httpResource, provideHttpClient } from '@angular/common/http';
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
import { LedgerColumn, LedgerTable } from './ledger-table';
import { LOCALE_KEY } from './storage-keys';

// The specs read the English copy; Spanish, the default, is covered where it matters.
beforeEach(() => localStorage.setItem(LOCALE_KEY, 'en'));

interface Thing {
  id: string;
  name: string;
  amount: string;
  note: string;
}

const thing = (id: string, over: Partial<Thing> = {}): Thing => ({ id, name: `Thing ${id}`, amount: '10.00', note: '', ...over });

@Component({
  imports: [LedgerTable],
  template: `
    <app-ledger-table
      [list]="list"
      [columns]="columns"
      [searchText]="searchText"
      [defaultSort]="defaultSort"
      [remove]="remove"
      title="Things"
      singular="thing"
      plural="things"
      filterPlaceholder="Name, note"
      [rowLabel]="rowLabel"
      [deleteMessage]="deleteMessage"
      [deleteErrors]="deleteErrors"
      (add)="added = added + 1"
      (edit)="edited.push($event)"
    />
  `,
})
class Host {
  added = 0;
  edited: Thing[] = [];
  removed: string[] = [];
  removeError: unknown;

  readonly list = httpResource<Thing[]>(() => '/api/v1/things');
  readonly columns: LedgerColumn<Thing>[] = [
    { key: 'name', header: 'Name', value: (row) => row.name },
    { key: 'amount', header: 'Amount', value: (row) => row.amount, kind: 'money' },
  ];
  // `note` is searchable without being a column
  readonly searchText = (row: Thing) => [row.name, row.note];
  readonly defaultSort = { active: 'name', direction: 'asc' as const };
  readonly rowLabel = (row: Thing) => `thing ${row.name}`;
  readonly deleteMessage = (row: Thing) => `Delete ${row.name}? This cannot be undone.`;
  deleteErrors: Record<number, string> = {};
  readonly remove = async (row: Thing): Promise<void> => {
    if (this.removeError) {
      throw this.removeError;
    }
    this.removed.push(row.id);
  };
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('LedgerTable', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<Host>;
  let loader: HarnessLoader;
  let root: HTMLElement;
  let host: Host;

  /** Renders the table and returns its pending request. */
  async function open(): Promise<TestRequest> {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    loader = TestbedHarnessEnvironment.loader(fixture);
    root = fixture.nativeElement;
    // not whenStable(): it waits for pending HTTP, and this request is flushed by the caller
    await settle();
    return backend.expectOne('/api/v1/things');
  }

  async function flushRows(req: TestRequest, rows: Thing[]): Promise<void> {
    req.flush(rows);
    await settle();
    await fixture.whenStable();
  }

  const overlay = () => TestbedHarnessEnvironment.documentRootLoader(fixture);
  const names = async () => (await (await loader.getHarness(MatTableHarness)).getCellTextByColumnName())['name'].text;

  beforeEach(() => {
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

  describe('states', () => {
    it('shows the title, a spinner and no empty message while loading', async () => {
      const req = await open();
      expect(root.querySelector('h1')?.textContent).toBe('Things');
      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.textContent).not.toContain('No things yet');
      expect(root.querySelector('table')).toBeNull();
      await flushRows(req, []);
    });

    it('shows an empty state whose button emits add', async () => {
      await flushRows(await open(), []);
      expect(root.textContent).toContain('No things yet');
      expect(root.querySelector('table')).toBeNull();

      await (await loader.getHarness(MatButtonHarness.with({ text: 'Add your first thing' }))).click();
      expect(host.added).toBe(1);
    });

    it('emits add from the header button', async () => {
      await flushRows(await open(), [thing('1')]);
      await (await loader.getHarness(MatButtonHarness.with({ text: /Add thing$/ }))).click();
      expect(host.added).toBe(1);
    });

    it('shows an error, not an empty list, when loading fails and recovers on retry', async () => {
      const req = await open();
      req.flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('Your things could not be loaded.');
      expect(root.textContent).not.toContain('No things yet');

      // a native click: a harness click would wait for the request this one starts
      [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Retry')!.click();
      await settle();
      await flushRows(backend.expectOne('/api/v1/things'), [thing('1')]);
      expect(root.querySelector('table')).not.toBeNull();
      expect(root.querySelector('[role=alert]')).toBeNull();
    });

    it('shows a not-found state when the backend answers 404', async () => {
      const req = await open();
      req.flush({ detail: 'Not found' }, { status: 404, statusText: 'Not Found' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be found');
      expect(root.querySelector('table')).toBeNull();
    });
  });

  describe('filter and sort', () => {
    it('filters on the configured search text, including fields that are not columns', async () => {
      await flushRows(await open(), [thing('1', { name: 'Alpha' }), thing('2', { name: 'Beta', note: 'urgent' })]);
      const filter = await loader.getHarness(MatInputHarness);

      await filter.setValue('urgent');
      expect(await names()).toEqual(['Beta']);
      await filter.setValue('ALPHA');
      expect(await names()).toEqual(['Alpha']);
      await filter.setValue('');
      expect(await names()).toEqual(['Alpha', 'Beta']);
      await filter.setValue('zzz');
      expect(root.textContent).toContain('No thing matches the search');
    });

    it('starts on the default sort and sorts text columns by locale order', async () => {
      await flushRows(await open(), [thing('1', { name: 'B' }), thing('2', { name: 'C' }), thing('3', { name: 'A' })]);
      expect(await names()).toEqual(['A', 'B', 'C']);

      const header = await loader.getHarness(MatSortHeaderHarness.with({ label: 'Name' }));
      await header.click();
      expect(await names()).toEqual(['C', 'B', 'A']);
    });

    it('sorts money columns numerically and leaves the displayed amounts as the backend returned them', async () => {
      // as text "100.00" would sort before "25.50"
      await flushRows(await open(), [
        thing('1', { name: 'A', amount: '100.00' }),
        thing('2', { name: 'B', amount: '25.50' }),
        thing('3', { name: 'C', amount: '9.00' }),
      ]);
      const table = await loader.getHarness(MatTableHarness);
      const amounts = async () => (await table.getCellTextByColumnName())['amount'].text;

      const header = await loader.getHarness(MatSortHeaderHarness.with({ label: 'Amount' }));
      await header.click();
      expect(await amounts()).toEqual(['9.00', '25.50', '100.00']);
      await header.click();
      expect(await amounts()).toEqual(['100.00', '25.50', '9.00']);
    });
  });

  describe('row actions', () => {
    it('emits the row to edit and labels the buttons for assistive tech', async () => {
      await flushRows(await open(), [thing('1', { name: 'Alpha' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Edit thing Alpha"]' }))).click();
      expect(host.edited.map((row) => row.id)).toEqual(['1']);
      await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete thing Alpha"]' }));
    });

    it('does not delete when the confirmation is cancelled', async () => {
      await flushRows(await open(), [thing('1', { name: 'Alpha' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete thing Alpha"]' }))).click();
      const dialog = await overlay().getHarness(MatDialogHarness);
      expect(await dialog.getText()).toContain('Delete Alpha? This cannot be undone.');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();

      expect(host.removed).toEqual([]);
      backend.expectNone(() => true);
      expect(await names()).toEqual(['Alpha']);
    });

    it('removes the confirmed row and reloads the list', async () => {
      await flushRows(await open(), [thing('1', { name: 'Alpha' })]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete thing Alpha"]' }))).click();
      await overlay().getHarness(MatDialogHarness);
      // a native click: a harness click would wait for the reload this one starts
      [...document.querySelectorAll('mat-dialog-actions button')].find((b) => b.textContent?.trim() === 'Delete')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await settle();

      expect(host.removed).toEqual(['1']);
      await flushRows(backend.expectOne('/api/v1/things'), []);
      expect(root.textContent).toContain('No things yet');
    });

    it('keeps the row and shows why when removing fails', async () => {
      await flushRows(await open(), [thing('1', { name: 'Alpha' })]);
      host.removeError = new HttpErrorResponse({ status: 409, error: { detail: 'Thing is in use' } });

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete thing Alpha"]' }))).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();

      expect(await (await overlay().getHarness(MatSnackBarHarness)).getMessage()).toContain('Thing is in use');
      backend.expectNone(() => true);
      expect(await names()).toEqual(['Alpha']);
    });

    it('shows the translated message for a status the ledger maps instead of the backend text', async () => {
      await flushRows(await open(), [thing('1', { name: 'Alpha' })]);
      host.deleteErrors = { 409: 'expenses.deleteHasAsset' };
      host.removeError = new HttpErrorResponse({ status: 409, error: { detail: 'Delete the asset of this gasto first' } });

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Delete thing Alpha"]' }))).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();

      const message = await (await overlay().getHarness(MatSnackBarHarness)).getMessage();
      expect(message).toContain('Delete its asset in Bienes first');
      expect(message).not.toContain('Delete the asset of this gasto first');
      expect(await names()).toEqual(['Alpha']);
    });
  });
});
