import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader, manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatAutocompleteHarness } from '@angular/material/autocomplete/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Contact } from '../contacts/contacts-data';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { unsavedChangesGuard } from '../core/unsaved-changes';
import { IncomeFormPage } from './income-form-page';
import { IncomeList } from './income-list';
import { Income } from './incomes-data';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

const stored: Income = {
  id: 'i1',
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
};

const acme: Contact = { id: 'c1', entity_id: 'a', name: 'Acme GmbH', tax_id: 'DE123456789', country: 'DE', income_count: 0, expense_count: 0 };

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('IncomeFormPage', () => {
  let backend: HttpTestingController;
  let harness: RouterTestingHarness;
  let fixture: ComponentFixture<unknown>;
  let loader: HarnessLoader;

  const router = () => TestBed.inject(Router);
  const overlay = () => TestbedHarnessEnvironment.documentRootLoader(fixture);
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const NEXT_NUMBER = (request: { url: string }) => request.url === '/api/v1/entities/a/incomes/next-number';

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'ingresos', component: IncomeList },
          { path: 'ingresos/nuevo', component: IncomeFormPage, canDeactivate: [unsavedChangesGuard] },
          { path: 'ingresos/:id', component: IncomeFormPage, canDeactivate: [unsavedChangesGuard] },
        ]),
        // jsdom never fires animation events, so dialogs would otherwise not report "closed"
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // leaving for the list makes it ask for its rows; none of these specs is about them
    backend.match((request) => request.method === 'GET' && /\/incomes$/.test(request.url)).forEach((request) => request.flush([]));
    backend.verify();
  });

  /** Loads the entities (a and b, a selected) and opens `url`. Answers nothing else. */
  async function visit(url: string): Promise<void> {
    TestBed.inject(TokenStore).set('tok');
    TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush([entity('a'), entity('b')]);
    await settle();
    harness = await RouterTestingHarness.create();
    fixture = harness.fixture;
    loader = TestbedHarnessEnvironment.loader(fixture);
    await harness.navigateByUrl(url);
    await settle();
  }

  /** The create page asks for the entity's contacts (the picker) and the suggested number. */
  async function answerCreate(contacts: Contact[] = [], suggestion = '260005'): Promise<void> {
    backend.expectOne('/api/v1/entities/a/contacts').flush(contacts);
    backend.expectOne(NEXT_NUMBER).flush({ invoice_number: suggestion });
    await settle();
    await fixture.whenStable();
  }

  /** The edit page asks for the income itself. */
  async function answerItem(income: Income = stored): Promise<void> {
    backend.expectOne('/api/v1/entities/a/incomes/i1').flush(income);
    await settle();
    await fixture.whenStable();
  }

  /** Leaving for the list creates it, and it asks for its rows; a harness call would wait for that answer. */
  async function answerList(rows: Income[] = [], entityId = 'a'): Promise<void> {
    backend.expectOne(`/api/v1/entities/${entityId}/incomes`).flush(rows);
    await settle();
    await fixture.whenStable();
  }

  const field = async (label: RegExp) =>
    (await (await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }))).getControl()) as MatInputHarness;
  const button = (name: string) => loader.getHarness(MatButtonHarness.with({ text: name }));
  /**
   * Presses a button. Most of them start a request or a navigation that ends in one, and a harness click waits
   * for pending requests, which are only answered afterwards, so change detection is left to `settle`.
   */
  async function press(target: Promise<MatButtonHarness>): Promise<void> {
    const harnessButton = await target;
    await manualChangeDetection(async () => {
      await harnessButton.click();
    });
    await settle();
  }
  // The dialogs are read and pressed through the DOM, not a harness: a guard keeps the navigation pending until
  // the user answers, and a harness call waits for pending navigations, so it would never return.
  const dialogText = async () => document.querySelector('mat-dialog-container')?.textContent ?? '';
  async function pressDialog(name: string): Promise<void> {
    const target = [...document.querySelectorAll('mat-dialog-container button')].find((candidate) => candidate.textContent?.trim() === name);
    expect(target, `a "${name}" button in the dialog`).toBeDefined();
    (target as HTMLButtonElement).click();
    await settle();
  }
  // not a harness call: leaving for the list leaves its request pending, and a harness would wait for it
  const hasDialog = async () => document.querySelector('mat-dialog-container') !== null;

  describe('loading an income by its id', () => {
    it('shows the stored values when the edit URL is opened directly or reloaded', async () => {
      await visit('/ingresos/i1');
      await answerItem();

      expect(text()).toContain('Edit income');
      expect(await (await field(/^Client$/)).getValue()).toBe('Acme SL');
      expect(await (await field(/^Invoice number/)).getValue()).toBe('2026-001');
      expect(await (await field(/^Base amount/)).getValue()).toBe('1000.00');
      // an edit page asks for no contacts and no number suggestion
      backend.expectNone(() => true);
    });

    it('shows a loading state and no form, so nothing can be saved over a row that has not arrived', async () => {
      await visit('/ingresos/i1');

      expect(fixture.nativeElement.querySelector('mat-spinner')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(text()).toContain('Edit income');
      await answerItem();
      expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
      expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
    });

    it.each([404, 422])('shows not-found with a link to the list and no form when the backend answers %s', async (status) => {
      await visit('/ingresos/nope');
      backend.expectOne('/api/v1/entities/a/incomes/nope').flush({ detail: 'x' }, { status, statusText: 'Failed' });
      await settle();
      await fixture.whenStable();

      expect(text()).toContain('This record was not found');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
      const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')].map((a) => a.getAttribute('href'));
      expect(links).toContain('/ingresos');
    });

    it('shows an error with a retry on any other failure, and the form once the retry succeeds', async () => {
      await visit('/ingresos/i1');
      backend.expectOne('/api/v1/entities/a/incomes/i1').flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(text()).toContain('This record could not be loaded');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();

      await press(button('Retry'));
      await answerItem();
      expect(text()).not.toContain('could not be loaded');
      expect(await (await field(/^Client$/)).getValue()).toBe('Acme SL');
    });
  });

  describe('the create page', () => {
    it('shows the create form with its prefilled number and requests no income', async () => {
      await visit('/ingresos/nuevo');
      await answerCreate();

      expect(text()).toContain('New income');
      expect(await (await field(/^Invoice number/)).getValue()).toBe('260005');
      expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
    });

    it('is also served for "nuevo" and not mistaken for an id', async () => {
      await visit('/ingresos/nuevo');
      await answerCreate();
      backend.expectNone('/api/v1/entities/a/incomes/nuevo');
    });
  });

  describe('saving and cancelling', () => {
    it('returns to the list after saving, keeping the list query, without asking', async () => {
      await visit('/ingresos/i1?q=acme&sort=client_name&dir=desc');
      await answerItem();
      await (await field(/^Base amount/)).setValue('2000');

      await press(button('Save'));
      backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a/incomes/i1' }).flush({ ...stored, base_amount: '2000.00' });
      await settle();

      // the list is made afresh and asks the backend for its rows
      await answerList([{ ...stored, base_amount: '2000.00' }]);
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos?q=acme&sort=client_name&dir=desc');
    });

    it('creates and returns to the list', async () => {
      await visit('/ingresos/nuevo');
      await answerCreate();
      await (await field(/^Date/)).setValue('2026-04-01');
      await (await field(/^Client$/)).setValue('Beta SA');
      await (await field(/^Base amount/)).setValue('500');

      await press(button('Save'));
      const post = backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/incomes' });
      expect(post.request.body.invoice_number).toBe('260005');
      post.flush({ ...stored, id: 'new' }, { status: 201, statusText: 'Created' });
      await settle();

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos');
    });

    it('cancels without asking and sends nothing when nothing was changed', async () => {
      await visit('/ingresos/i1?q=acme');
      await answerItem();

      await press(button('Cancel'));

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos?q=acme');
      backend.expectOne('/api/v1/entities/a/incomes').flush([]);
    });

    it('stays on the page with the input intact when the save is refused', async () => {
      await visit('/ingresos/i1');
      await answerItem();
      await (await field(/^Invoice number/)).setValue('260001');

      await press(button('Save'));
      backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a/incomes/i1' }).flush({ detail: 'in use' }, { status: 409, statusText: 'Conflict' });
      await settle();
      await fixture.whenStable();

      expect(router().url).toBe('/ingresos/i1');
      expect(text()).toContain('already has this invoice number');
      expect(await (await field(/^Invoice number/)).getValue()).toBe('260001');
    });

    it('has a way back to the list that keeps its query', async () => {
      await visit('/ingresos/i1?q=acme');
      await answerItem();
      const back = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a.back-link')];
      expect(back).toHaveLength(1);
      expect(back[0].getAttribute('href')).toBe('/ingresos?q=acme');
    });
  });

  describe('leaving with unsaved changes', () => {
    async function visitChanged(): Promise<void> {
      await visit('/ingresos/i1?q=acme');
      await answerItem();
      await (await field(/^Client$/)).setValue('Acme Holdings');
    }

    it('asks first when Cancel is used after a change, and leaves, discarding the input, when confirmed', async () => {
      await visitChanged();

      await press(button('Cancel'));
      expect(await dialogText()).toContain('Leave without saving?');
      expect(router().url).toBe('/ingresos/i1?q=acme');

      await pressDialog('Leave');

      expect(router().url).toBe('/ingresos?q=acme');
      backend.expectNone((request) => request.method !== 'GET');
      backend.expectOne('/api/v1/entities/a/incomes').flush([]);
    });

    it('stays, with the input intact, when the confirmation is declined', async () => {
      await visitChanged();

      await press(button('Cancel'));
      await pressDialog('Cancel');

      expect(router().url).toBe('/ingresos/i1?q=acme');
      expect(await (await field(/^Client$/)).getValue()).toBe('Acme Holdings');
    });

    it('asks as well when another navigation is started, such as the way back link', async () => {
      await visitChanged();

      void router().navigateByUrl('/ingresos');
      await settle();

      expect(await dialogText()).toContain('Leave without saving?');
      await pressDialog('Cancel');
      expect(router().url).toBe('/ingresos/i1?q=acme');
    });

    it('asks as well for the back button, and stays when declined', async () => {
      // history: list, then the form
      await visit('/ingresos');
      // the app starts this at bootstrap (initial navigation); the harness navigates by hand and never does
      router().setUpLocationChangeListener();
      await answerList([stored]);
      await router().navigateByUrl('/ingresos/i1');
      await settle();
      await answerItem();
      await (await field(/^Client$/)).setValue('Acme Holdings');

      TestBed.inject(Location).back();
      await new Promise((resolve) => setTimeout(resolve, 50));
      TestBed.tick();

      expect(await dialogText()).toContain('Leave without saving?');
      await pressDialog('Cancel');
      expect(router().url).toBe('/ingresos/i1');
      expect(await (await field(/^Client$/)).getValue()).toBe('Acme Holdings');
    });

    it('does not ask when nothing was changed, whichever way the page is left', async () => {
      await visit('/ingresos/i1');
      await answerItem();

      await router().navigateByUrl('/ingresos');
      await settle();

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos');
    });

    it('does not ask on the create page when only the values the form filled in itself are there', async () => {
      await visit('/ingresos/nuevo');
      await answerCreate([], '260005');
      expect(await (await field(/^Invoice number/)).getValue()).toBe('260005');

      await press(button('Cancel'));

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos');
    });

    it('counts a picked contact as a change, though nothing was typed', async () => {
      await visit('/ingresos/nuevo');
      await answerCreate([acme]);
      await (await loader.getHarness(MatAutocompleteHarness)).selectOption({ text: /^Acme GmbH/ });

      await press(button('Cancel'));

      expect(await dialogText()).toContain('Leave without saving?');
      expect(router().url).toBe('/ingresos/nuevo');
    });

    it('lets a successful save through even though the form is changed', async () => {
      await visitChanged();
      await press(button('Save'));
      backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a/incomes/i1' }).flush({ ...stored, client_name: 'Acme Holdings' });
      await settle();

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos?q=acme');
      backend.expectOne('/api/v1/entities/a/incomes').flush([]);
    });
  });

  describe('marking as issued, then leaving', () => {
    it('leaves without asking, and the list asks the backend for what it now holds', async () => {
      await visit('/ingresos/i1');
      await answerItem();

      await press(button('Mark as issued'));
      await pressDialog('Mark as issued');
      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/a/incomes/i1/issue' })
        .flush({ ...stored, issued_at: '2026-07-31T10:00:00Z' });
      await settle();
      await fixture.whenStable();
      expect(text()).toContain('Issued on 31/07/2026');

      await press(button('Cancel'));

      // issuing is saved on the backend, not a pending change
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos');
      backend.expectOne('/api/v1/entities/a/incomes').flush([{ ...stored, issued_at: '2026-07-31T10:00:00Z' }]);
    });
  });

  describe('switching legal entity', () => {
    it('goes to the list of the new entity from an edit page', async () => {
      await visit('/ingresos/i1?q=acme');
      await answerItem();

      TestBed.inject(EntityContext).select('b');
      await settle();

      // replaced, so the back button does not return to a form of the previous entity
      expect(router().url).toBe('/ingresos');
      expect(await hasDialog()).toBe(false);
      backend.expectOne('/api/v1/entities/b/incomes').flush([]);
    });

    it('goes to the list of the new entity from the create page', async () => {
      await visit('/ingresos/nuevo');
      await answerCreate();

      TestBed.inject(EntityContext).select('b');
      await settle();

      expect(router().url).toBe('/ingresos');
      expect(await hasDialog()).toBe(false);
      backend.expectOne('/api/v1/entities/b/incomes').flush([]);
    });

    it('goes without a confirmation, and drops what was typed, because it belongs to the previous entity', async () => {
      await visit('/ingresos/i1');
      await answerItem();
      await (await field(/^Client$/)).setValue('Acme Holdings');

      TestBed.inject(EntityContext).select('b');
      await settle();

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos');
      backend.expectNone((request) => request.method !== 'GET');
      backend.expectOne('/api/v1/entities/b/incomes').flush([]);
    });

    it('does the same on the create page with input typed', async () => {
      await visit('/ingresos/nuevo');
      await answerCreate();
      await (await field(/^Client$/)).setValue('Typed for a');

      TestBed.inject(EntityContext).select('b');
      await settle();

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos');
      backend.expectOne('/api/v1/entities/b/incomes').flush([]);
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));

    it('titles the create page, the edit page and the confirmation in Spanish', async () => {
      await visit('/ingresos/nuevo');
      await answerCreate();
      expect(text()).toContain('Nuevo ingreso');
      expect(text()).toContain('Volver a la lista');
      expect(text()).toContain('Guardar');

      await router().navigateByUrl('/ingresos/i1?x=1');
      await settle();
      await answerItem();
      expect(text()).toContain('Editar ingreso');
      expect(text()).not.toContain('Nuevo ingreso');

      await (await field(/^Cliente$/)).setValue('Acme Holdings');
      await press(button('Cancelar'));
      expect(await dialogText()).toContain('¿Salir sin guardar?');
      await pressDialog('Salir');
      backend.expectOne('/api/v1/entities/a/incomes').flush([]);
    });

    it('says in Spanish that the income was not found or could not be loaded', async () => {
      await visit('/ingresos/nope');
      backend.expectOne('/api/v1/entities/a/incomes/nope').flush({}, { status: 404, statusText: 'Not Found' });
      await settle();
      await fixture.whenStable();
      expect(text()).toContain('No se ha encontrado este registro');

      await router().navigateByUrl('/ingresos/i1');
      await settle();
      backend.expectOne('/api/v1/entities/a/incomes/i1').flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();
      expect(text()).toContain('No se ha podido cargar este registro');
      expect(text()).toContain('Reintentar');
    });
  });
});
