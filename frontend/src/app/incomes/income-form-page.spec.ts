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
import { MatSelectHarness } from '@angular/material/select/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BankAccount } from '../bank-accounts/bank-accounts-data';
import { Contact } from '../contacts/contacts-data';
import { todayIso } from '../core/dates';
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

  /** The create page asks for the entity's contacts (the picker), the suggested number and the bank accounts. */
  async function answerCreate(contacts: Contact[] = [], suggestion = '260005', accounts: BankAccount[] = []): Promise<void> {
    backend.expectOne('/api/v1/entities/a/contacts').flush(contacts);
    backend.expectOne(NEXT_NUMBER).flush({ invoice_number: suggestion });
    backend.expectOne('/api/v1/entities/a/bank-accounts').flush(accounts);
    await settle();
    await fixture.whenStable();
  }

  /** The edit page asks for the income itself, and once its form is made, for the bank accounts. */
  async function answerItem(income: Income = stored, accounts: BankAccount[] = []): Promise<void> {
    backend.expectOne('/api/v1/entities/a/incomes/i1').flush(income);
    await settle();
    backend.expectOne('/api/v1/entities/a/bank-accounts').flush(accounts);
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

  describe('the payment account', () => {
    const principal: BankAccount = { id: 'b1', entity_id: 'a', iban: 'ES9121000418450200051332', label: 'Principal' };
    const alemania: BankAccount = { id: 'b2', entity_id: 'a', iban: 'DE89370400440532013000', label: 'Alemania' };
    const paymentField = async () =>
      (await (await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: /^Payment account/ }))).getControl()) as MatSelectHarness;

    it('is preselected on a new income with a single account, and leaving without typing asks nothing', async () => {
      await visit('/ingresos/nuevo');
      await answerCreate([], '260005', [principal]);
      expect(await (await paymentField()).getValueText()).toBe('Principal · ES91 2100 0418 4502 0005 1332');

      await press(button('Cancel'));

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos');
      backend.expectOne('/api/v1/entities/a/incomes').flush([]);
    });

    it('counts as an unsaved change once the user picks an account, so leaving asks first', async () => {
      await visit('/ingresos/nuevo');
      await answerCreate([], '260005', [principal, alemania]);
      const payment = await paymentField();
      await payment.open();
      await payment.clickOptions({ text: 'Alemania · DE89 3704 0044 0532 0130 00' });

      await press(button('Cancel'));

      expect(await dialogText()).toContain('Leave without saving?');
      await pressDialog('Cancel');
      expect(router().url).toBe('/ingresos/nuevo');
    });

    it('shows the stored account on the edit page and keeps it when saved', async () => {
      await visit('/ingresos/i1');
      await answerItem({ ...stored, payment_iban: 'DE89370400440532013000' }, [principal, alemania]);
      expect(await (await paymentField()).getValueText()).toBe('Alemania · DE89 3704 0044 0532 0130 00');

      await press(button('Save'));
      const patch = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a/incomes/i1' });
      expect(patch.request.body.payment_iban).toBe('DE89370400440532013000');
      patch.flush({ ...stored, payment_iban: 'DE89370400440532013000' });
      await settle();
      backend.expectOne('/api/v1/entities/a/incomes').flush([]);
    });
  });

  describe('copying an income', () => {
    /**
     * The source of a copy, answered like an edit page's row. Not `answerItem`: that waits for pending requests,
     * and the form this answer makes asks for the contacts and the number suggestion straight away.
     */
    async function answerSource(income: Income = stored): Promise<void> {
      backend.expectOne('/api/v1/entities/a/incomes/i1').flush(income);
      await settle();
    }

    /** The copy page loads the source like an edit page does, and only then makes its form. */
    async function openCopy(query = '', contacts: Contact[] = [], suggestion = '260005'): Promise<void> {
      await visit(`/ingresos/nuevo?copy=i1${query}`);
      await answerSource();
      await answerCreate(contacts, suggestion);
    }
    const links = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')].map((a) => a.getAttribute('href'));
    const copyButton = () => loader.getHarness(MatButtonHarness.with({ text: /Copy$/ }));

    it('loads the source by its id, so a link or a reload shows the prefilled form without the list', async () => {
      await openCopy();

      expect(text()).toContain('Copy income');
      expect(text()).not.toContain('New income');
      expect(await (await field(/^Client$/)).getValue()).toBe('Acme SL');
      expect(await (await field(/^Base amount/)).getValue()).toBe('1000.00');
      // a copy is a new income: today's date and the suggested number, not the source's
      expect(await (await field(/^Date/)).getValue()).toBe(todayIso());
      expect(await (await field(/^Invoice number/)).getValue()).toBe('260005');
    });

    it('shows a loading state and neither a form nor a request for contacts or accounts until the source arrives', async () => {
      await visit('/ingresos/nuevo?copy=i1');

      expect(fixture.nativeElement.querySelector('mat-spinner')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(text()).toContain('Copy income');
      backend.expectNone('/api/v1/entities/a/contacts');
      backend.expectNone('/api/v1/entities/a/bank-accounts');
      await answerSource();
      await answerCreate();
      expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
      expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
    });

    it.each([404, 422])('shows not-found and no form when the source answers %s, with a way back that drops copy', async (status) => {
      await visit('/ingresos/nuevo?copy=nope&q=acme');
      backend.expectOne('/api/v1/entities/a/incomes/nope').flush({ detail: 'x' }, { status, statusText: 'Failed' });
      await settle();
      await fixture.whenStable();

      expect(text()).toContain('This record was not found');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(links()).toContain('/ingresos?q=acme');
      expect(links().some((href) => href?.includes('copy'))).toBe(false);
    });

    it('shows an error with a retry on any other failure, and the prefilled form once the retry succeeds', async () => {
      await visit('/ingresos/nuevo?copy=i1');
      backend.expectOne('/api/v1/entities/a/incomes/i1').flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(text()).toContain('This record could not be loaded');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();

      await press(button('Retry'));
      await answerSource();
      await answerCreate();
      expect(await (await field(/^Client$/)).getValue()).toBe('Acme SL');
    });

    it('reads an empty copy as no copy: an empty create form that asks for no income', async () => {
      await visit('/ingresos/nuevo?copy=');
      await answerCreate();

      expect(text()).toContain('New income');
      expect(await (await field(/^Client$/)).getValue()).toBe('');
    });

    it('ignores copy on an edit page, which shows the stored income for editing', async () => {
      await visit('/ingresos/i1?copy=other');
      await answerItem();

      expect(text()).toContain('Edit income');
      expect(await (await field(/^Invoice number/)).getValue()).toBe('2026-001');
    });

    it('keeps the source\'s payment IBAN, and sends it with the new income', async () => {
      await visit('/ingresos/nuevo?copy=i1');
      await answerSource({ ...stored, payment_iban: 'DE89370400440532013000' });
      await answerCreate(
        [],
        '260005',
        [
          { id: 'b1', entity_id: 'a', iban: 'ES9121000418450200051332', label: 'Principal' },
          { id: 'b2', entity_id: 'a', iban: 'DE89370400440532013000', label: 'Alemania' },
        ],
      );
      const payment = (await (await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: /^Payment account/ }))).getControl()) as MatSelectHarness;
      expect(await payment.getValueText()).toBe('Alemania · DE89 3704 0044 0532 0130 00');

      await press(button('Save'));
      const post = backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/incomes' });
      expect(post.request.body.payment_iban).toBe('DE89370400440532013000');
      post.flush({ ...stored, id: 'i2' }, { status: 201, statusText: 'Created' });
      await settle();
      await answerList([stored]);
    });

    it('has a way back to the list that keeps its query and drops copy', async () => {
      await openCopy('&q=acme');

      const back = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a.back-link')];
      expect(back).toHaveLength(1);
      expect(back[0].getAttribute('href')).toBe('/ingresos?q=acme');
    });

    it('saves a new income, returns to the list with its filter and without copy, and the list shows both', async () => {
      await openCopy('&q=acme', [], '260009');

      await press(button('Save'));
      const post = backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/incomes' });
      expect(post.request.body).toMatchObject({ invoice_number: '260009', issue_date: todayIso(), client_name: 'Acme SL' });
      const added = { ...stored, id: 'i2', invoice_number: '260009', issue_date: todayIso() };
      post.flush(added, { status: 201, statusText: 'Created' });
      await settle();

      await answerList([stored, added]);
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos?q=acme');
      expect(text()).toContain('2026-001');
      expect(text()).toContain('260009');
    });

    it('leaves nothing of the copy in the list, so its Add opens an empty form', async () => {
      await openCopy('', [], '260009');
      await press(button('Save'));
      const added = { ...stored, id: 'i2', invoice_number: '260009' };
      backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/incomes' }).flush(added, { status: 201, statusText: 'Created' });
      await settle();
      await answerList([stored, added]);
      expect(router().url).toBe('/ingresos');

      await press(loader.getHarness(MatButtonHarness.with({ text: /Add income record$/ })));

      expect(router().url).toBe('/ingresos/nuevo');
      await answerCreate();
      expect(text()).toContain('New income');
      expect(await (await field(/^Client$/)).getValue()).toBe('');
    });

    it('cancels without asking when nothing was typed, and sends no request that creates or changes', async () => {
      await openCopy('&q=acme');

      await press(button('Cancel'));

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos?q=acme');
      backend.expectNone((request) => request.method !== 'GET');
      backend.expectOne('/api/v1/entities/a/incomes').flush([]);
    });

    it('asks first when Cancel is used after typing, and leaves without copy when confirmed', async () => {
      await openCopy('&q=acme');
      await (await field(/^Base amount/)).setValue('1300.00');

      await press(button('Cancel'));
      expect(await dialogText()).toContain('Leave without saving?');
      expect(router().url).toBe('/ingresos/nuevo?copy=i1&q=acme');

      await pressDialog('Leave');
      expect(router().url).toBe('/ingresos?q=acme');
      backend.expectNone((request) => request.method !== 'GET');
      backend.expectOne('/api/v1/entities/a/incomes').flush([]);
    });

    it('goes to the list of the new entity, without copy and without asking, when the entity is switched', async () => {
      await openCopy('&q=acme');
      await (await field(/^Base amount/)).setValue('1300.00');

      TestBed.inject(EntityContext).select('b');
      await settle();

      expect(router().url).toBe('/ingresos');
      expect(await hasDialog()).toBe(false);
      backend.expectOne('/api/v1/entities/b/incomes').flush([]);
    });

    describe('from the edit page', () => {
      it('opens the copy of the stored income, keeping the list query', async () => {
        await visit('/ingresos/i1?q=acme');
        await answerItem();

        await press(copyButton());

        expect(await hasDialog()).toBe(false);
        expect(router().url).toBe('/ingresos/nuevo?q=acme&copy=i1');
        await answerSource();
        await answerCreate();
        expect(text()).toContain('Copy income');
        expect(await (await field(/^Client$/)).getValue()).toBe('Acme SL');
      });

      it('asks before leaving when changes were typed, and then copies what is stored, not what was typed', async () => {
        await visit('/ingresos/i1');
        await answerItem();
        await (await field(/^Client$/)).setValue('Acme Holdings');

        await press(copyButton());
        expect(await dialogText()).toContain('Leave without saving?');
        expect(router().url).toBe('/ingresos/i1');

        await pressDialog('Leave');
        await answerSource();
        await answerCreate();
        expect(router().url).toBe('/ingresos/nuevo?copy=i1');
        expect(await (await field(/^Client$/)).getValue()).toBe('Acme SL');
      });

      it('stays on the edit page with the input intact when that confirmation is declined', async () => {
        await visit('/ingresos/i1');
        await answerItem();
        await (await field(/^Client$/)).setValue('Acme Holdings');

        await press(copyButton());
        await pressDialog('Cancel');

        expect(router().url).toBe('/ingresos/i1');
        expect(await (await field(/^Client$/)).getValue()).toBe('Acme Holdings');
      });
    });
  });

  describe('a foreign-currency income', () => {
    const RATES = '/api/v1/exchange-rates';
    const usd: Income = {
      ...stored,
      currency: 'USD',
      original_amount: '1000.00',
      exchange_rate: '1.0840',
      exchange_rate_date: '2026-03-31',
      exchange_rate_source: 'ecb',
      base_amount: '922.51',
      iva_amount: '193.73',
      irpf_withholding_amount: '138.38',
      total_amount: '977.86',
    };

    async function answerConvert(amount: string, rate: string, base: string): Promise<void> {
      backend
        .expectOne((r) => r.url === `${RATES}/convert` && r.params.get('amount') === amount && r.params.get('rate') === rate)
        .flush({ base_amount: base });
      await settle();
    }

    /** The edit page of a USD income asks for the row, the accounts and the euro conversion of its stored values. */
    async function openEdit(): Promise<void> {
      await visit('/ingresos/i1');
      backend.expectOne('/api/v1/entities/a/incomes/i1').flush(usd);
      await settle();
      backend.expectOne('/api/v1/entities/a/bank-accounts').flush([]);
      await settle();
      await answerConvert('1000.00', '1.0840', '922.51');
      await fixture.whenStable();
    }

    it('shows the stored values on the edit page, looks no rate up and leaves without asking when nothing changed', async () => {
      await openEdit();

      expect(await (await field(/^Base amount \(USD\)/)).getValue()).toBe('1000.00');
      expect(await (await field(/^Exchange rate/)).getValue()).toBe('1.0840');
      expect(await (await field(/^Base amount in euros/)).getValue()).toBe('€922.51');
      backend.expectNone((r) => r.url === RATES);

      await press(button('Cancel'));

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos');
    });

    it('asks "Leave without saving?" once the original amount is typed', async () => {
      await openEdit();
      const amount = await field(/^Base amount \(USD\)/);
      await manualChangeDetection(async () => {
        const host = await amount.host();
        await host.setInputValue('2000.00');
        await host.dispatchEvent('input');
      });
      await settle();
      await answerConvert('2000.00', '1.0840', '1845.02');

      await press(button('Cancel'));

      expect(await dialogText()).toContain('Leave without saving?');
      expect(router().url).toBe('/ingresos/i1');
    });

    it('opens a copy with the rate of today, and leaves it without asking while it is untouched', async () => {
      await visit('/ingresos/nuevo?copy=i1');
      backend.expectOne('/api/v1/entities/a/incomes/i1').flush(usd);
      await settle();
      backend.expectOne('/api/v1/entities/a/contacts').flush([]);
      backend.expectOne(NEXT_NUMBER).flush({ invoice_number: '260005' });
      backend.expectOne('/api/v1/entities/a/bank-accounts').flush([]);
      backend
        .expectOne((r) => r.url === RATES && r.params.get('currency') === 'USD' && r.params.get('date') === todayIso())
        .flush({ currency: 'USD', requested_date: todayIso(), rate_date: todayIso(), rate: '1.1200', source: 'ecb' });
      await settle();
      await answerConvert('1000.00', '1.1200', '892.86');
      await fixture.whenStable();

      expect(text()).toContain('Copy income');
      expect(await (await field(/^Base amount \(USD\)/)).getValue()).toBe('1000.00');
      expect(await (await field(/^Exchange rate/)).getValue()).toBe('1.1200');
      expect(await (await field(/^Rate date/)).getValue()).toBe(todayIso());

      await press(button('Cancel'));

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/ingresos');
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

    it('titles a copy page in Spanish', async () => {
      await visit('/ingresos/nuevo?copy=i1');
      backend.expectOne('/api/v1/entities/a/incomes/i1').flush(stored);
      await settle();
      await answerCreate();

      expect(text()).toContain('Copiar ingreso');
      expect(text()).not.toContain('Nuevo ingreso');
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
