import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSortHeaderHarness } from '@angular/material/sort/testing';
import { MatTableHarness } from '@angular/material/table/testing';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { BankAccountList } from './bank-account-list';
import { BankAccount } from './bank-accounts-data';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

const ES = 'ES9121000418450200051332';
const DE = 'DE89370400440532013000';
const GB = 'GB82WEST12345698765432';

const account = (id: string, over: Partial<BankAccount> = {}): BankAccount => ({
  id,
  entity_id: 'a',
  iban: ES,
  label: 'Principal',
  ...over,
});

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('BankAccountList', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<BankAccountList>;
  let loader: HarnessLoader;
  let root: HTMLElement;

  /** Opens the list for entity "a" and returns the pending accounts request. */
  async function open(): Promise<TestRequest> {
    TestBed.inject(TokenStore).set('tok');
    const entities = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush([entity('a'), entity('b')]);
    await settle();
    expect(entities.selected()?.id).toBe('a');

    fixture = TestBed.createComponent(BankAccountList);
    loader = TestbedHarnessEnvironment.loader(fixture);
    root = fixture.nativeElement;
    // not whenStable(): it waits for pending HTTP, and this request is flushed by the caller
    await settle();
    return backend.expectOne('/api/v1/entities/a/bank-accounts');
  }

  async function flushRows(req: TestRequest, rows: BankAccount[]): Promise<void> {
    req.flush(rows);
    await settle();
    await fixture.whenStable();
  }

  /** Harness access to dialogs, which render in the overlay outside the component. */
  const overlay = () => TestbedHarnessEnvironment.documentRootLoader(fixture);
  const column = async (name: string) => (await (await loader.getHarness(MatTableHarness)).getCellTextByColumnName())[name].text;
  const rowButton = (label: string) => loader.getHarness(MatButtonHarness.with({ selector: `[aria-label="${label}"]` }));
  const dialogText = async () => (await overlay().getHarness(MatDialogHarness)).getText();
  const cancelDialog = async () => (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();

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
    it('lists each account with its label and its IBAN in groups of four', async () => {
      await flushRows(await open(), [account('1')]);

      const table = await loader.getHarness(MatTableHarness);
      expect((await table.getCellTextByIndex()).map((cells) => cells.slice(0, 2))).toEqual([['Principal', 'ES91 2100 0418 4502 0005 1332']]);
      expect(root.querySelector('h1')?.textContent).toBe('Bank accounts');
    });

    it('leaves the label cell empty for an account without a label, and shows its IBAN', async () => {
      await flushRows(await open(), [account('1', { label: null })]);

      expect(await column('label')).toEqual(['no data']);
      expect(await column('iban')).toEqual(['ES91 2100 0418 4502 0005 1332']);
    });

    it('shows a spinner, not an empty list, while loading', async () => {
      const req = await open();
      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.textContent).not.toContain('No bank accounts yet');
      await flushRows(req, []);
    });

    it('shows an empty state with a way to add the first account', async () => {
      await flushRows(await open(), []);
      expect(root.textContent).toContain('No bank accounts yet');
      expect(root.querySelector('table')).toBeNull();

      await (await loader.getHarness(MatButtonHarness.with({ text: 'Add your first bank account' }))).click();
      expect(await dialogText()).toContain('New bank account');
      await cancelDialog();
    });

    it('shows an error with a retry, not an empty list, when loading fails', async () => {
      const req = await open();
      req.flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('Your bank accounts could not be loaded.');
      expect(root.textContent).not.toContain('No bank accounts yet');

      // a harness click would wait for the reload it starts, which is answered below
      [...root.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Retry')!.click();
      await settle();
      await flushRows(backend.expectOne('/api/v1/entities/a/bank-accounts'), [account('1')]);
      expect(await column('label')).toEqual(['Principal']);
    });

    it('shows a not-found state when the backend answers 404 for the entity', async () => {
      const req = await open();
      req.flush({ detail: 'Not found' }, { status: 404, statusText: 'Not Found' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be found');
      expect(root.querySelector('table')).toBeNull();
    });

    it('filters by label or IBAN, with or without spaces, and says so when nothing matches', async () => {
      await flushRows(await open(), [account('1', { label: 'Principal', iban: ES }), account('2', { label: 'Ahorro', iban: DE })]);
      const filter = await loader.getHarness(MatInputHarness);

      await filter.setValue('ahorr');
      expect(await column('label')).toEqual(['Ahorro']);
      await filter.setValue('es9121');
      expect(await column('label')).toEqual(['Principal']);
      await filter.setValue('ES91 2100');
      expect(await column('label')).toEqual(['Principal']);
      await filter.setValue('de89 3704');
      expect(await column('label')).toEqual(['Ahorro']);
      await filter.setValue('zzz');
      expect(root.textContent).toContain('No bank account matches the search');
    });

    it('sorts by label, A to Z, to begin with, and can sort the other way', async () => {
      await flushRows(await open(), [
        account('1', { label: 'Zeta', iban: ES }),
        account('2', { label: 'Alfa', iban: DE }),
        account('3', { label: 'Mid', iban: GB }),
      ]);
      expect(await column('label')).toEqual(['Alfa', 'Mid', 'Zeta']);

      const header = await loader.getHarness(MatSortHeaderHarness.with({ label: 'Label' }));
      await header.click();
      expect(await column('label')).toEqual(['Zeta', 'Mid', 'Alfa']);
    });

    it("shows the new entity's accounts after switching and cancels the previous entity's pending request", async () => {
      const entities = TestBed.inject(EntityContext);
      const pendingForA = await open();

      entities.select('b');
      await settle();

      expect(pendingForA.cancelled).toBe(true);
      expect(root.querySelector('mat-spinner')).not.toBeNull();

      await flushRows(backend.expectOne('/api/v1/entities/b/bank-accounts'), [account('9', { entity_id: 'b', label: 'Entity B account' })]);
      expect(await column('label')).toEqual(['Entity B account']);
    });
  });

  describe('deleting', () => {
    it('names the account and says that ingresos keep their payment IBAN', async () => {
      await flushRows(await open(), [account('1')]);

      await (await rowButton('Delete account Principal (ES91 2100 0418 4502 0005 1332)')).click();

      const text = await dialogText();
      expect(text).toContain('Delete the account Principal (ES91 2100 0418 4502 0005 1332)?');
      expect(text).toContain('Incomes already issued keep the IBAN they were issued with.');
      await cancelDialog();
    });

    it('names an account without a label by its IBAN', async () => {
      await flushRows(await open(), [account('1', { label: null })]);

      await (await rowButton('Delete account ES91 2100 0418 4502 0005 1332')).click();

      expect(await dialogText()).toContain('Delete the account ES91 2100 0418 4502 0005 1332?');
      await cancelDialog();
    });

    it('leaves the account alone if cancelled', async () => {
      await flushRows(await open(), [account('1')]);

      await (await rowButton('Delete account Principal (ES91 2100 0418 4502 0005 1332)')).click();
      await cancelDialog();
      await settle();

      backend.expectNone(() => true);
      expect(await column('label')).toEqual(['Principal']);
    });

    it('deletes after confirmation and the account disappears once the list is reloaded', async () => {
      await flushRows(await open(), [account('1')]);

      await (await rowButton('Delete account Principal (ES91 2100 0418 4502 0005 1332)')).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();

      backend
        .expectOne({ method: 'DELETE', url: '/api/v1/entities/a/bank-accounts/1' })
        .flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      await flushRows(backend.expectOne('/api/v1/entities/a/bank-accounts'), []);

      expect(root.textContent).toContain('No bank accounts yet');
      expect(root.querySelector('table')).toBeNull();
    });

    it('keeps the account in the list and shows the failure when the backend rejects the deletion', async () => {
      await flushRows(await open(), [account('1')]);

      await (await rowButton('Delete account Principal (ES91 2100 0418 4502 0005 1332)')).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();

      backend
        .expectOne({ method: 'DELETE', url: '/api/v1/entities/a/bank-accounts/1' })
        .flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(await column('label')).toEqual(['Principal']);
      expect(document.body.textContent).toContain('The server returned an error (500).');
    });
  });

  describe('creating and editing', () => {
    it('opens the dialog pre-filled to edit and reloads the list once it is saved', async () => {
      await flushRows(await open(), [account('1')]);

      await (await rowButton('Edit account Principal (ES91 2100 0418 4502 0005 1332)')).click();
      expect(await dialogText()).toContain('Edit bank account');

      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Save' }))).click();
      await settle();
      backend
        .expectOne({ method: 'PATCH', url: '/api/v1/entities/a/bank-accounts/1' })
        .flush(account('1', { label: 'Renombrada' }));
      await settle();

      await flushRows(backend.expectOne('/api/v1/entities/a/bank-accounts'), [account('1', { label: 'Renombrada' })]);
      expect(await column('label')).toEqual(['Renombrada']);
    });

    it('creates an account from the dialog and shows it in the list', async () => {
      await flushRows(await open(), [account('1')]);

      await (await loader.getHarness(MatButtonHarness.with({ text: /Add bank account$/ }))).click();
      expect(await dialogText()).toContain('New bank account');
      const iban = await (await overlay().getHarness(MatInputHarness.with({ selector: '.mono' })));
      await iban.setValue('de89 3704 0044 0532 0130 00');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Save' }))).click();
      await settle();

      const post = backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/bank-accounts' });
      expect(post.request.body).toEqual({ iban: 'de89 3704 0044 0532 0130 00' });
      post.flush(account('2', { iban: DE, label: null }), { status: 201, statusText: 'Created' });
      await settle();

      await flushRows(backend.expectOne('/api/v1/entities/a/bank-accounts'), [account('1'), account('2', { iban: DE, label: null })]);
      expect(await column('iban')).toEqual(['DE89 3704 0044 0532 0130 00', 'ES91 2100 0418 4502 0005 1332']);
    });

    it('does not reload if the dialog is cancelled', async () => {
      await flushRows(await open(), [account('1')]);

      await (await loader.getHarness(MatButtonHarness.with({ text: /Add bank account$/ }))).click();
      await cancelDialog();
      await settle();

      backend.expectNone(() => true);
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));

    it('shows the screen and the delete confirmation in Spanish, with the IBAN grouped', async () => {
      await flushRows(await open(), [account('1')]);

      expect(root.querySelector('h1')?.textContent).toBe('Cuentas bancarias');
      expect(await column('iban')).toEqual(['ES91 2100 0418 4502 0005 1332']);

      await (await rowButton('Eliminar cuenta Principal (ES91 2100 0418 4502 0005 1332)')).click();
      const text = await dialogText();
      expect(text).toContain('¿Eliminar la cuenta Principal (ES91 2100 0418 4502 0005 1332)?');
      expect(text).toContain('Los ingresos ya emitidos conservan el IBAN con el que se emitieron.');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancelar' }))).click();
    });

    it('uses the feminine wording of the empty state and of an empty search', async () => {
      await flushRows(await open(), []);
      expect(root.textContent).toContain('Aún no hay cuentas bancarias.');
      expect(root.textContent).toContain('Añade tu primera cuenta bancaria');
    });

    it('says no account matches the search, in the feminine', async () => {
      await flushRows(await open(), [account('1')]);
      await (await loader.getHarness(MatInputHarness)).setValue('zzz');

      expect(root.textContent).toContain('Ninguna cuenta bancaria coincide con la búsqueda.');
    });
  });
});
