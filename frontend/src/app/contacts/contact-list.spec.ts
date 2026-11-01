import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatTableHarness } from '@angular/material/table/testing';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { ContactList } from './contact-list';
import { Contact } from './contacts-data';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

const contact = (id: string, over: Partial<Contact> = {}): Contact => ({
  id,
  entity_id: 'a',
  name: 'Acme GmbH',
  tax_id: 'DE123456789',
  country: 'DE',
  income_count: 0,
  expense_count: 0,
  ...over,
});

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('ContactList', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<ContactList>;
  let loader: HarnessLoader;
  let root: HTMLElement;

  /** Opens the list for entity "a" and returns the pending contacts request. */
  async function open(): Promise<TestRequest> {
    TestBed.inject(TokenStore).set('tok');
    const entities = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush([entity('a'), entity('b')]);
    await settle();
    expect(entities.selected()?.id).toBe('a');

    fixture = TestBed.createComponent(ContactList);
    loader = TestbedHarnessEnvironment.loader(fixture);
    root = fixture.nativeElement;
    // not whenStable(): it waits for pending HTTP, and this request is flushed by the caller
    await settle();
    return backend.expectOne('/api/v1/entities/a/contacts');
  }

  async function flushRows(req: TestRequest, rows: Contact[]): Promise<void> {
    req.flush(rows);
    await settle();
    await fixture.whenStable();
  }

  /** Harness access to dialogs, which render in the overlay outside the component. */
  const overlay = () => TestbedHarnessEnvironment.documentRootLoader(fixture);
  const column = async (name: string) => (await (await loader.getHarness(MatTableHarness)).getCellTextByColumnName())[name].text;
  const deleteButton = (label: string) => loader.getHarness(MatButtonHarness.with({ selector: `[aria-label="${label}"]` }));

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
    it('lists each contact with name, tax id, country by name and the linked counts', async () => {
      await flushRows(await open(), [contact('1', { income_count: 3, expense_count: 2 })]);

      const table = await loader.getHarness(MatTableHarness);
      expect((await table.getCellTextByIndex()).map((cells) => cells.slice(0, 5))).toEqual([['Acme GmbH', 'DE123456789', 'Germany', '3', '2']]);
      expect(root.querySelector('h1')?.textContent).toBe('Contacts');
    });

    it('shows the table\'s "no data" mark when the contact has no tax id or country', async () => {
      await flushRows(await open(), [contact('1', { tax_id: null, country: null })]);

      expect(await column('tax_id')).toEqual(['no data']);
      expect(await column('country')).toEqual(['no data']);
    });

    it('shows a spinner, not an empty list, while loading', async () => {
      const req = await open();
      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.textContent).not.toContain('No contacts yet');
      await flushRows(req, []);
    });

    it('shows an empty state with a way to add the first contact', async () => {
      await flushRows(await open(), []);
      expect(root.textContent).toContain('No contacts yet');
      expect(root.querySelector('table')).toBeNull();

      await (await loader.getHarness(MatButtonHarness.with({ text: 'Add your first contact' }))).click();
      expect(await (await overlay().getHarness(MatDialogHarness)).getText()).toContain('New contact');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    });

    it('shows an error, not an empty list, when loading fails', async () => {
      const req = await open();
      req.flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('Your contacts could not be loaded.');
      expect(root.textContent).not.toContain('No contacts yet');
    });

    it('shows a not-found state when the backend answers 404 for the entity', async () => {
      const req = await open();
      req.flush({ detail: 'Not found' }, { status: 404, statusText: 'Not Found' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be found');
      expect(root.querySelector('table')).toBeNull();
    });

    it('filters by name or tax id and says so when nothing matches', async () => {
      await flushRows(await open(), [
        contact('1', { name: 'Acme GmbH', tax_id: 'DE123456789' }),
        contact('2', { name: 'Beta SA', tax_id: 'B99999999' }),
      ]);
      const filter = await loader.getHarness(MatInputHarness);

      await filter.setValue('beta');
      expect(await column('name')).toEqual(['Beta SA']);
      await filter.setValue('123456');
      expect(await column('name')).toEqual(['Acme GmbH']);
      await filter.setValue('zzz');
      expect(root.textContent).toContain('No contact matches the search');
    });

    it('sorts by name, A to Z, to begin with', async () => {
      await flushRows(await open(), [contact('1', { name: 'Zeta' }), contact('2', { name: 'Alfa' }), contact('3', { name: 'Mid' })]);
      expect(await column('name')).toEqual(['Alfa', 'Mid', 'Zeta']);
    });

    it("shows the new entity's contacts after switching and cancels the previous entity's pending request", async () => {
      const entities = TestBed.inject(EntityContext);
      const pendingForA = await open();

      entities.select('b');
      await settle();

      expect(pendingForA.cancelled).toBe(true);
      expect(root.querySelector('mat-spinner')).not.toBeNull();

      await flushRows(backend.expectOne('/api/v1/entities/b/contacts'), [contact('9', { entity_id: 'b', name: 'Entity B contact' })]);
      expect(await column('name')).toEqual(['Entity B contact']);
    });
  });

  describe('deleting', () => {
    const dialogText = async () => (await overlay().getHarness(MatDialogHarness)).getText();

    it('warns with the counts when ingresos and gastos are linked, and says they lose the link', async () => {
      await flushRows(await open(), [contact('1', { income_count: 3, expense_count: 2 })]);

      await (await deleteButton('Delete contact Acme GmbH')).click();

      const text = await dialogText();
      expect(text).toContain('linked to 3 income records and 2 expenses');
      expect(text).toContain('keep all their values but lose the link');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    });

    it('names only what is linked, in the singular for one', async () => {
      await flushRows(await open(), [contact('1', { income_count: 1 }), contact('2', { name: 'Beta', expense_count: 1 })]);

      await (await deleteButton('Delete contact Acme GmbH')).click();
      expect(await dialogText()).toContain('linked to 1 income record.');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();

      await (await deleteButton('Delete contact Beta')).click();
      expect(await dialogText()).toContain('linked to 1 expense.');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    });

    it('only asks to confirm when nothing is linked', async () => {
      await flushRows(await open(), [contact('1')]);

      await (await deleteButton('Delete contact Acme GmbH')).click();

      const text = await dialogText();
      expect(text).toContain('Delete the contact Acme GmbH?');
      expect(text).not.toContain('linked');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    });

    it('leaves the contact alone if cancelled', async () => {
      await flushRows(await open(), [contact('1')]);

      await (await deleteButton('Delete contact Acme GmbH')).click();
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();

      backend.expectNone(() => true);
      expect(await column('name')).toEqual(['Acme GmbH']);
    });

    it('deletes after confirmation and the contact disappears once the list is reloaded', async () => {
      await flushRows(await open(), [contact('1', { income_count: 2 })]);

      await (await deleteButton('Delete contact Acme GmbH')).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();

      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a/contacts/1' }).flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      await flushRows(backend.expectOne('/api/v1/entities/a/contacts'), []);

      expect(root.textContent).toContain('No contacts yet');
      expect(root.querySelector('table')).toBeNull();
    });

    it('keeps the contact in the list and shows the failure when the backend rejects the deletion', async () => {
      await flushRows(await open(), [contact('1')]);

      await (await deleteButton('Delete contact Acme GmbH')).click();
      await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Delete' }))).click();
      await settle();

      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a/contacts/1' }).flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(await column('name')).toEqual(['Acme GmbH']);
      expect(document.body.textContent).toContain('The server returned an error (500).');
    });
  });

  describe('creating and editing', () => {
    it('opens the dialog pre-filled to edit and reloads the list once it is saved', async () => {
      await flushRows(await open(), [contact('1')]);

      await (await loader.getHarness(MatButtonHarness.with({ selector: '[aria-label="Edit contact Acme GmbH"]' }))).click();
      expect(await (await overlay().getHarness(MatDialogHarness)).getText()).toContain('Edit contact');

      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Save' }))).click();
      await settle();
      const patch = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a/contacts/1' });
      patch.flush(contact('1'));
      await settle();

      await flushRows(backend.expectOne('/api/v1/entities/a/contacts'), [contact('1', { income_count: 1 })]);
      expect(await column('income_count')).toEqual(['1']);
    });

    it('does not reload if the dialog is cancelled', async () => {
      await flushRows(await open(), [contact('1')]);

      await (await loader.getHarness(MatButtonHarness.with({ text: /Add contact$/ }))).click();
      expect(await (await overlay().getHarness(MatDialogHarness)).getText()).toContain('New contact');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
      await settle();

      backend.expectNone(() => true);
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));

    it('shows the screen, the country and the delete warning in Spanish', async () => {
      await flushRows(await open(), [contact('1', { income_count: 3, expense_count: 1 })]);

      expect(root.querySelector('h1')?.textContent).toBe('Contactos');
      expect(await column('country')).toEqual(['Alemania']);

      await (await deleteButton('Eliminar contacto Acme GmbH')).click();
      const text = await (await overlay().getHarness(MatDialogHarness)).getText();
      expect(text).toContain('vinculado a 3 ingresos y 1 gasto');
      expect(text).toContain('pierden el vínculo con este contacto');
      await (await overlay().getHarness(MatButtonHarness.with({ text: 'Cancelar' }))).click();
    });

    it('shows the empty state in Spanish', async () => {
      await flushRows(await open(), []);
      expect(root.textContent).toContain('Aún no hay contactos.');
    });
  });
});
