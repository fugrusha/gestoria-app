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
import { Contact } from '../contacts/contacts-data';
import { todayIso } from '../core/dates';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { unsavedChangesGuard } from '../core/unsaved-changes';
import { ExpenseFormPage } from './expense-form-page';
import { ExpenseList } from './expense-list';
import { Expense } from './expenses-data';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

const stored: Expense = {
  currency: 'EUR',
  original_amount: null,
  exchange_rate: null,
  exchange_rate_date: null,
  exchange_rate_source: null,
  id: 'x1',
  entity_id: 'a',
  category: '621',
  provider_name: 'Landlord SL',
  provider_tax_id: null,
  description: null,
  expense_date: '2026-03-31',
  base_amount: '1234.50',
  iva_rate: '21.00',
  deductible_percentage: '100.00',
  operation_type: 'taxable',
  invoice_type: 'F1',
  iva_amount: '259.25',
  deductible_base_amount: '1234.50',
  total_amount: '1493.75',
  asset_id: null,
};

const telefonica: Contact = { id: 'c1', entity_id: 'a', name: 'Telefónica', tax_id: 'A82018474', country: 'ES', income_count: 0, expense_count: 0 };

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('ExpenseFormPage', () => {
  let backend: HttpTestingController;
  let harness: RouterTestingHarness;
  let fixture: ComponentFixture<unknown>;
  let loader: HarnessLoader;

  const router = () => TestBed.inject(Router);
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'gastos', component: ExpenseList },
          { path: 'gastos/nuevo', component: ExpenseFormPage, canDeactivate: [unsavedChangesGuard] },
          { path: 'gastos/:id', component: ExpenseFormPage, canDeactivate: [unsavedChangesGuard] },
        ]),
        // jsdom never fires animation events, so dialogs would otherwise not report "closed"
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // leaving for the list makes it ask for its rows; none of these specs is about them
    backend.match((request) => request.method === 'GET' && /\/expenses$/.test(request.url)).forEach((request) => request.flush([]));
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

  /** The create page asks for the entity's contacts (the picker). */
  async function answerCreate(contacts: Contact[] = []): Promise<void> {
    backend.expectOne('/api/v1/entities/a/contacts').flush(contacts);
    await settle();
    await fixture.whenStable();
  }

  /** The edit page asks for the gasto itself. */
  async function answerItem(expense: Expense = stored): Promise<void> {
    backend.expectOne('/api/v1/entities/a/expenses/x1').flush(expense);
    await settle();
    await fixture.whenStable();
  }

  /** Leaving for the list creates it, and it asks for its rows; a harness call would wait for that answer. */
  async function answerList(rows: Expense[] = [], entityId = 'a'): Promise<void> {
    backend.expectOne(`/api/v1/entities/${entityId}/expenses`).flush(rows);
    await settle();
    await fixture.whenStable();
  }

  const field = async (label: RegExp) =>
    (await (await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }))).getControl()) as MatInputHarness;
  const button = (name: string) => loader.getHarness(MatButtonHarness.with({ text: name }));
  // The dialogs are read and pressed through the DOM, not a harness: a guard keeps the navigation pending until
  // the user answers, and a harness call waits for pending navigations, so it would never return.
  const dialogText = async () => document.querySelector('mat-dialog-container')?.textContent ?? '';
  const hasDialog = async () => document.querySelector('mat-dialog-container') !== null;
  async function pressDialog(name: string): Promise<void> {
    const target = [...document.querySelectorAll('mat-dialog-container button')].find((candidate) => candidate.textContent?.trim() === name);
    expect(target, `a "${name}" button in the dialog`).toBeDefined();
    (target as HTMLButtonElement).click();
    await settle();
  }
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

  describe('loading a gasto by its id', () => {
    it('shows the stored values when the edit URL is opened directly or reloaded', async () => {
      await visit('/gastos/x1');
      await answerItem();

      expect(text()).toContain('Edit expense');
      expect(await (await field(/^Provider$/)).getValue()).toBe('Landlord SL');
      expect(await (await field(/^Date/)).getValue()).toBe('2026-03-31');
      expect(await (await field(/^Base amount/)).getValue()).toBe('1234.50');
      // an edit page asks for no contacts
      backend.expectNone(() => true);
    });

    it('shows the note of a gasto that has an asset', async () => {
      await visit('/gastos/x1');
      await answerItem({ ...stored, asset_id: 'a1' });

      expect(text()).toContain('through its amortization');
    });

    it('shows a loading state and no form, so nothing can be saved over a row that has not arrived', async () => {
      await visit('/gastos/x1');

      expect(fixture.nativeElement.querySelector('mat-spinner')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(text()).toContain('Edit expense');
      await answerItem();
      expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
      expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
    });

    it.each([404, 422])('shows not-found with a link to the list and no form when the backend answers %s', async (status) => {
      await visit('/gastos/nope');
      backend.expectOne('/api/v1/entities/a/expenses/nope').flush({ detail: 'x' }, { status, statusText: 'Failed' });
      await settle();
      await fixture.whenStable();

      expect(text()).toContain('This record was not found');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
      const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')].map((a) => a.getAttribute('href'));
      expect(links).toContain('/gastos');
    });

    it('shows an error with a retry on any other failure, and the form once the retry succeeds', async () => {
      await visit('/gastos/x1');
      backend.expectOne('/api/v1/entities/a/expenses/x1').flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(text()).toContain('This record could not be loaded');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();

      await press(button('Retry'));
      await answerItem();
      expect(text()).not.toContain('could not be loaded');
      expect(await (await field(/^Provider$/)).getValue()).toBe('Landlord SL');
    });
  });

  describe('the create page', () => {
    it('shows the create form and requests no gasto', async () => {
      await visit('/gastos/nuevo');
      await answerCreate();

      expect(text()).toContain('New expense');
      expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
      expect(await (await field(/^Provider$/)).getValue()).toBe('');
    });

    it('is served for "nuevo" and not mistaken for an id', async () => {
      await visit('/gastos/nuevo');
      await answerCreate();
      backend.expectNone('/api/v1/entities/a/expenses/nuevo');
    });
  });

  describe('saving and cancelling', () => {
    it('returns to the list after saving, keeping the list query, without asking', async () => {
      await visit('/gastos/x1?q=land&sort=provider_name&dir=desc');
      await answerItem();
      await (await field(/^Base amount/)).setValue('2000');

      await press(button('Save'));
      backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a/expenses/x1' }).flush({ ...stored, base_amount: '2000.00' });
      await settle();

      // the list is made afresh and asks the backend for its rows
      await answerList([{ ...stored, base_amount: '2000.00' }]);
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos?q=land&sort=provider_name&dir=desc');
    });

    it('creates and returns to the list', async () => {
      await visit('/gastos/nuevo');
      await answerCreate();
      const category = await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: /^Category/ }));
      const select = (await category.getControl()) as unknown as { open(): Promise<void>; clickOptions(filter: { text: RegExp }): Promise<void> };
      await select.open();
      await select.clickOptions({ text: /^625\./ });
      await (await field(/^Provider$/)).setValue('Mutua');
      await (await field(/^Date/)).setValue('2026-02-01');
      await (await field(/^Base amount/)).setValue('100');

      await press(button('Save'));
      const post = backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/expenses' });
      expect(post.request.body.provider_name).toBe('Mutua');
      post.flush({ ...stored, id: 'new' }, { status: 201, statusText: 'Created' });
      await settle();

      await answerList([{ ...stored, id: 'new' }]);
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos');
    });

    it('cancels without asking and sends nothing when nothing was changed', async () => {
      await visit('/gastos/x1?q=land');
      await answerItem();

      await press(button('Cancel'));

      await answerList();
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos?q=land');
    });

    it('stays on the page with the input intact when the save is refused', async () => {
      await visit('/gastos/x1');
      await answerItem();
      await (await field(/^Provider$/)).setValue('Changed SL');

      await press(button('Save'));
      backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a/expenses/x1' }).flush({ detail: 'Refused for a reason' }, { status: 409, statusText: 'Conflict' });
      await settle();
      await fixture.whenStable();

      expect(router().url).toBe('/gastos/x1');
      expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain('Refused for a reason');
      expect(await (await field(/^Provider$/)).getValue()).toBe('Changed SL');
    });

    it('has a way back to the list that keeps its query', async () => {
      await visit('/gastos/x1?q=land');
      await answerItem();
      const back = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a.back-link')];
      expect(back).toHaveLength(1);
      expect(back[0].getAttribute('href')).toBe('/gastos?q=land');
    });
  });

  describe('leaving with unsaved changes', () => {
    async function visitChanged(): Promise<void> {
      await visit('/gastos/x1?q=land');
      await answerItem();
      await (await field(/^Provider$/)).setValue('Landlord Holdings');
    }

    it('asks first when Cancel is used after a change, and leaves, discarding the input, when confirmed', async () => {
      await visitChanged();

      await press(button('Cancel'));
      expect(await dialogText()).toContain('Leave without saving?');
      expect(router().url).toBe('/gastos/x1?q=land');

      await pressDialog('Leave');

      backend.expectNone((request) => request.method !== 'GET');
      await answerList();
      expect(router().url).toBe('/gastos?q=land');
    });

    it('stays, with the input intact, when the confirmation is declined', async () => {
      await visitChanged();

      await press(button('Cancel'));
      await pressDialog('Cancel');

      expect(router().url).toBe('/gastos/x1?q=land');
      expect(await (await field(/^Provider$/)).getValue()).toBe('Landlord Holdings');
    });

    it('asks as well when another navigation is started, such as the way back link', async () => {
      await visitChanged();

      void router().navigateByUrl('/gastos');
      await settle();

      expect(await dialogText()).toContain('Leave without saving?');
      await pressDialog('Cancel');
      expect(router().url).toBe('/gastos/x1?q=land');
    });

    it('asks as well for the back button, and stays when declined', async () => {
      // history: list, then the form
      await visit('/gastos');
      // the app starts this at bootstrap (initial navigation); the harness navigates by hand and never does
      router().setUpLocationChangeListener();
      await answerList([stored]);
      await router().navigateByUrl('/gastos/x1');
      await settle();
      await answerItem();
      await (await field(/^Provider$/)).setValue('Landlord Holdings');

      TestBed.inject(Location).back();
      await new Promise((resolve) => setTimeout(resolve, 50));
      TestBed.tick();

      expect(await dialogText()).toContain('Leave without saving?');
      await pressDialog('Cancel');
      expect(router().url).toBe('/gastos/x1');
      expect(await (await field(/^Provider$/)).getValue()).toBe('Landlord Holdings');
    });

    it('does not ask when nothing was changed, whichever way the page is left', async () => {
      await visit('/gastos/x1');
      await answerItem();

      await router().navigateByUrl('/gastos');
      await settle();

      await answerList();
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos');
    });

    it('does not ask on the create page when nothing was typed', async () => {
      await visit('/gastos/nuevo');
      await answerCreate();

      await press(button('Cancel'));

      await answerList();
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos');
    });

    it('counts a picked contact as a change, though nothing was typed', async () => {
      await visit('/gastos/nuevo');
      await answerCreate([telefonica]);
      await (await loader.getHarness(MatAutocompleteHarness)).selectOption({ text: /^Telefónica/ });

      await press(button('Cancel'));

      expect(await dialogText()).toContain('Leave without saving?');
      expect(router().url).toBe('/gastos/nuevo');
    });

    it('lets a successful save through even though the form is changed', async () => {
      await visitChanged();
      await press(button('Save'));
      backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a/expenses/x1' }).flush({ ...stored, provider_name: 'Landlord Holdings' });
      await settle();

      await answerList();
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos?q=land');
    });
  });

  describe('copying a gasto', () => {
    /**
     * The source of a copy, answered like an edit page's row. Not `answerItem`: that waits for pending requests,
     * and the form this answer makes asks for the contacts straight away.
     */
    async function answerSource(expense: Expense = stored): Promise<void> {
      backend.expectOne('/api/v1/entities/a/expenses/x1').flush(expense);
      await settle();
    }
    /** The copy page loads the source like an edit page does, and only then makes its form. */
    async function openCopy(query = '', source: Expense = stored): Promise<void> {
      await visit(`/gastos/nuevo?copy=x1${query}`);
      await answerSource(source);
      if (source.currency === 'USD') {
        backend.expectOne((request) => request.url === '/api/v1/exchange-rates').flush({
          currency: 'USD', requested_date: todayIso(), rate_date: todayIso(), rate: '1.1', source: 'ecb',
        });
        await settle();
        backend.expectOne((request) => request.url === '/api/v1/exchange-rates/convert').flush({ base_amount: '909.09' });
        await settle();
      }
      await answerCreate();
    }
    const usdSource: Expense = {
      ...stored, currency: 'USD', original_amount: '1000.00', exchange_rate: '1.0840',
      exchange_rate_date: '2026-03-30', exchange_rate_source: 'ecb', contact_id: 'c1', asset_id: 'asset1',
    };
    const links = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')].map((a) => a.getAttribute('href'));
    const copyButton = () => loader.getHarness(MatButtonHarness.with({ text: /Copy$/ }));

    it('loads the source by its id, so a link or a reload shows the prefilled form without the list', async () => {
      await openCopy();

      expect(text()).toContain('Copy expense');
      expect(text()).not.toContain('New expense');
      expect(await (await field(/^Provider$/)).getValue()).toBe('Landlord SL');
      expect(await (await field(/^Base amount/)).getValue()).toBe('1234.50');
      // a copy is a new gasto: today's date, not the source's
      expect(await (await field(/^Date/)).getValue()).toBe(todayIso());
    });

    it.each(['ecb', 'manual'] as const)('copies a USD %s source with a fresh snapshot and returns without copy, preserving list state', async (source) => {
      await openCopy('&q=land&sort=provider_name&dir=asc', { ...usdSource, exchange_rate_source: source });
      expect(text()).toContain('Copy expense');
      expect(await (await field(/^Service base before tax \(USD\)/)).getValue()).toBe('1000.00');
      expect(await (await field(/^Exchange rate/)).getValue()).toBe('1.1');
      await press(button('Save'));
      const request = backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/expenses' });
      expect(request.request.body).toMatchObject({
        currency: 'USD', exchange_rate: '1.1', exchange_rate_source: 'ecb',
        exchange_rate_date: todayIso(), contact_id: 'c1',
      });
      expect(request.request.body).not.toHaveProperty('asset');
      expect(request.request.body).not.toHaveProperty('base_amount');
      request.flush({ ...usdSource, id: 'new', base_amount: '909.09' });
      await settle();
      await answerList();
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos?q=land&sort=provider_name&dir=asc');
    });

    it('does not ask before leaving an untouched USD copy after automatic lookup and preview', async () => {
      await openCopy('&q=land&sort=provider_name&dir=asc', usdSource);
      await press(button('Cancel'));
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos?q=land&sort=provider_name&dir=asc');
      await answerList();
    });

    it.each(['currency', 'amount', 'rate', 'rateDate'] as const)('asks before leaving a user edit to USD %s', async (change) => {
      await openCopy('&q=land', usdSource);
      await manualChangeDetection(async () => {
        if (change === 'currency') {
          // Several selects share the page; resolve the currency control by its labelled field.
          const field = await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: /^Currency/ }));
          const control = await field.getControl() as MatSelectHarness;
          await control.open();
          await control.clickOptions({ text: 'Euro (EUR)' });
        } else {
          const label = change === 'amount' ? /^Service base before tax/ : change === 'rate' ? /^Exchange rate/ : /^Rate date/;
          const host = await (await field(label)).host();
          await host.setInputValue(change === 'rateDate' ? '2026-03-28' : change === 'rate' ? '1.2' : '2000.00');
          await host.dispatchEvent('input');
        }
      });
      await settle();
      if (change === 'rateDate') {
        backend.expectOne((request) => request.url === '/api/v1/exchange-rates').flush({
          currency: 'USD', requested_date: '2026-03-28', rate_date: '2026-03-27', rate: '1.2', source: 'ecb',
        });
        await settle();
      }
      if (change !== 'currency') {
        backend.expectOne((request) => request.url === '/api/v1/exchange-rates/convert').flush({ base_amount: '833.33' });
        await settle();
      }
      await press(button('Cancel'));
      expect(await hasDialog()).toBe(true);
      expect(router().url).toBe('/gastos/nuevo?copy=x1&q=land');
      await pressDialog('Leave');
      await answerList();
      expect(router().url).toBe('/gastos?q=land');
    });

    it('drops a changed USD copy and its pending preview on entity switch without confirmation', async () => {
      await openCopy('&q=land', usdSource);
      await manualChangeDetection(async () => {
        const host = await (await field(/^Service base before tax/)).host();
        await host.setInputValue('2000.00');
        await host.dispatchEvent('input');
      });
      await settle();
      const pending = backend.expectOne((request) => request.url === '/api/v1/exchange-rates/convert');
      TestBed.inject(EntityContext).select('b');
      await settle();
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos');
      await answerList([], 'b');
      expect(pending.cancelled).toBe(true);
    });

    it('shows a loading state and neither a form nor a request for contacts until the source arrives', async () => {
      await visit('/gastos/nuevo?copy=x1');

      expect(fixture.nativeElement.querySelector('mat-spinner')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(text()).toContain('Copy expense');
      backend.expectNone('/api/v1/entities/a/contacts');
      await answerSource();
      await answerCreate();
      expect(fixture.nativeElement.querySelector('mat-spinner')).toBeNull();
      expect(fixture.nativeElement.querySelector('form')).not.toBeNull();
    });

    it.each([
      [404, 'a source of another entity'],
      [422, 'a malformed id'],
    ])('shows not-found and no form when the source answers %s (%s), with a way back that drops copy', async (status) => {
      await visit('/gastos/nuevo?copy=nope&q=land');
      backend.expectOne('/api/v1/entities/a/expenses/nope').flush({ detail: 'x' }, { status, statusText: 'Failed' });
      await settle();
      await fixture.whenStable();

      expect(text()).toContain('This record was not found');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(links()).toContain('/gastos?q=land');
      expect(links().some((href) => href?.includes('copy'))).toBe(false);
    });

    it('shows an error with a retry on any other failure, and the prefilled form once the retry succeeds', async () => {
      await visit('/gastos/nuevo?copy=x1');
      backend.expectOne('/api/v1/entities/a/expenses/x1').flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(text()).toContain('This record could not be loaded');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();

      await press(button('Retry'));
      await answerSource();
      await answerCreate();
      expect(await (await field(/^Provider$/)).getValue()).toBe('Landlord SL');
    });

    it('reads an empty copy as no copy: an empty create form that asks for no gasto', async () => {
      await visit('/gastos/nuevo?copy=');
      await answerCreate();

      expect(text()).toContain('New expense');
      expect(await (await field(/^Provider$/)).getValue()).toBe('');
    });

    it('ignores copy on an edit page, which shows the stored gasto for editing', async () => {
      await visit('/gastos/x1?copy=other');
      await answerItem();

      expect(text()).toContain('Edit expense');
      expect(await (await field(/^Date/)).getValue()).toBe('2026-03-31');
    });

    it('has a way back to the list that keeps its query and drops copy', async () => {
      await openCopy('&q=land');

      const back = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a.back-link')];
      expect(back).toHaveLength(1);
      expect(back[0].getAttribute('href')).toBe('/gastos?q=land');
    });

    it('copies a gasto that has an asset without the asset: no note about one and the amortized choice off', async () => {
      await openCopy('', { ...stored, asset_id: 'a1' });

      expect(text()).toContain('Copy expense');
      expect(text()).not.toContain('through its amortization');
      expect(text()).toContain('This purchase is amortized');
      expect(await loader.getAllHarnesses(MatFormFieldHarness.with({ floatingLabelText: /^Annual amortization/ }))).toHaveLength(0);
    });

    it('saves a new gasto, returns to the list with its filter and without copy, and the list shows both', async () => {
      await openCopy('&q=land');

      await press(button('Save'));
      const post = backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/expenses' });
      expect(post.request.body).toMatchObject({ provider_name: 'Landlord SL', expense_date: todayIso(), base_amount: '1234.50' });
      const added = { ...stored, id: 'x2', provider_name: 'Landlord SL (new)', expense_date: todayIso() };
      post.flush(added, { status: 201, statusText: 'Created' });
      await settle();

      await answerList([stored, added]);
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos?q=land');
      expect(text()).toContain('Landlord SL (new)');
    });

    it('leaves nothing of the copy in the list, so its Add opens an empty form', async () => {
      await openCopy();
      await press(button('Save'));
      const added = { ...stored, id: 'x2' };
      backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/expenses' }).flush(added, { status: 201, statusText: 'Created' });
      await settle();
      await answerList([stored, added]);
      expect(router().url).toBe('/gastos');

      await press(loader.getHarness(MatButtonHarness.with({ text: /Add expense$/ })));

      expect(router().url).toBe('/gastos/nuevo');
      await answerCreate();
      expect(text()).toContain('New expense');
      expect(await (await field(/^Provider$/)).getValue()).toBe('');
    });

    it('cancels without asking when nothing was typed, and sends no request that creates or changes', async () => {
      await openCopy('&q=land');

      await press(button('Cancel'));

      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos?q=land');
      backend.expectNone((request) => request.method !== 'GET');
      await answerList();
    });

    it('asks first when Cancel is used after typing, and leaves without copy when confirmed', async () => {
      await openCopy('&q=land');
      await (await field(/^Base amount/)).setValue('99.00');

      await press(button('Cancel'));
      expect(await dialogText()).toContain('Leave without saving?');
      expect(router().url).toBe('/gastos/nuevo?copy=x1&q=land');

      await pressDialog('Leave');
      expect(router().url).toBe('/gastos?q=land');
      backend.expectNone((request) => request.method !== 'GET');
      await answerList();
    });

    it('goes to the list of the new entity, without copy and without asking, when the entity is switched', async () => {
      await openCopy('&q=land');
      await (await field(/^Base amount/)).setValue('99.00');

      TestBed.inject(EntityContext).select('b');
      await settle();

      expect(router().url).toBe('/gastos');
      expect(await hasDialog()).toBe(false);
      await answerList([], 'b');
    });

    describe('from the edit page', () => {
      it('opens the copy of the stored gasto, keeping the list query', async () => {
        await visit('/gastos/x1?q=land');
        await answerItem();

        await press(copyButton());

        expect(await hasDialog()).toBe(false);
        expect(router().url).toBe('/gastos/nuevo?q=land&copy=x1');
        await answerSource();
        await answerCreate();
        expect(text()).toContain('Copy expense');
        expect(await (await field(/^Provider$/)).getValue()).toBe('Landlord SL');
      });

      it('asks before leaving when changes were typed, and then copies what is stored, not what was typed', async () => {
        await visit('/gastos/x1');
        await answerItem();
        await (await field(/^Provider$/)).setValue('Changed SL');

        await press(copyButton());
        expect(await dialogText()).toContain('Leave without saving?');
        expect(router().url).toBe('/gastos/x1');

        await pressDialog('Leave');
        await answerSource();
        await answerCreate();
        expect(router().url).toBe('/gastos/nuevo?copy=x1');
        expect(await (await field(/^Provider$/)).getValue()).toBe('Landlord SL');
      });

      it('stays on the edit page with the input intact when that confirmation is declined', async () => {
        await visit('/gastos/x1');
        await answerItem();
        await (await field(/^Provider$/)).setValue('Changed SL');

        await press(copyButton());
        await pressDialog('Cancel');

        expect(router().url).toBe('/gastos/x1');
        expect(await (await field(/^Provider$/)).getValue()).toBe('Changed SL');
      });
    });
  });

  describe('switching legal entity', () => {
    it('goes to the list of the new entity from an edit page, without loading the row under the new entity', async () => {
      await visit('/gastos/x1?q=land');
      await answerItem();

      TestBed.inject(EntityContext).select('b');
      await settle();

      // replaced, so the back button does not return to a form of the previous entity
      backend.expectNone('/api/v1/entities/b/expenses/x1');
      await answerList([], 'b');
      expect(router().url).toBe('/gastos');
      expect(await hasDialog()).toBe(false);
    });

    it('goes to the list of the new entity from the create page', async () => {
      await visit('/gastos/nuevo');
      await answerCreate();

      TestBed.inject(EntityContext).select('b');
      await settle();

      await answerList([], 'b');
      expect(router().url).toBe('/gastos');
      expect(await hasDialog()).toBe(false);
    });

    it('goes without a confirmation, and drops what was typed, because it belongs to the previous entity', async () => {
      await visit('/gastos/x1');
      await answerItem();
      await (await field(/^Provider$/)).setValue('Landlord Holdings');

      TestBed.inject(EntityContext).select('b');
      await settle();

      backend.expectNone((request) => request.method !== 'GET');
      await answerList([], 'b');
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos');
    });

    it('does the same on the create page with input typed', async () => {
      await visit('/gastos/nuevo');
      await answerCreate();
      await (await field(/^Provider$/)).setValue('Typed for a');

      TestBed.inject(EntityContext).select('b');
      await settle();

      await answerList([], 'b');
      expect(await hasDialog()).toBe(false);
      expect(router().url).toBe('/gastos');
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));

    it('titles a copy page in Spanish', async () => {
      await visit('/gastos/nuevo?copy=x1');
      backend.expectOne('/api/v1/entities/a/expenses/x1').flush(stored);
      await settle();
      await answerCreate();

      expect(text()).toContain('Copiar gasto');
      expect(text()).not.toContain('Nuevo gasto');
    });

    it('titles the create page, the edit page and the confirmation in Spanish', async () => {
      await visit('/gastos/nuevo');
      await answerCreate();
      expect(text()).toContain('Nuevo gasto');
      expect(text()).toContain('Volver a la lista');
      expect(text()).toContain('Guardar');

      await router().navigateByUrl('/gastos/x1?x=1');
      await settle();
      await answerItem();
      expect(text()).toContain('Editar gasto');
      expect(text()).not.toContain('Nuevo gasto');

      await (await field(/^Proveedor$/)).setValue('Landlord Holdings');
      await press(button('Cancelar'));
      expect(await dialogText()).toContain('¿Salir sin guardar?');
      await pressDialog('Salir');
      await answerList();
    });

    it('says in Spanish that the gasto was not found or could not be loaded', async () => {
      await visit('/gastos/nope');
      backend.expectOne('/api/v1/entities/a/expenses/nope').flush({}, { status: 404, statusText: 'Not Found' });
      await settle();
      await fixture.whenStable();
      expect(text()).toContain('No se ha encontrado este registro');

      await router().navigateByUrl('/gastos/x1');
      await settle();
      backend.expectOne('/api/v1/entities/a/expenses/x1').flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();
      expect(text()).toContain('No se ha podido cargar este registro');
      expect(text()).toContain('Reintentar');
    });
  });
});
