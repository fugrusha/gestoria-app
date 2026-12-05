import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader, manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { draftWarningCodeValues, expensePdfErrorCodeValues } from '../api/schema';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { ES } from '../core/i18n-es';
import { EN } from '../core/i18n-en';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { unsavedChangesGuard } from '../core/unsaved-changes';
import { DRAFT_FIELDS, DraftField } from './expense-draft';
import { ExpenseForm } from './expense-form';
import { ExpenseFormPage } from './expense-form-page';
import { ExpenseList } from './expense-list';
import { Expense, ExpenseDraft } from './expenses-data';

const IMPORT = '/api/v1/entities/a/expenses/import-pdf';

const entity = (id: string): LegalEntity => ({
  id, name: id, nif: 'X', owner_id: 'u', iva_regime: 'general', irpf_regime: 'estimacion_directa_simplificada',
});

const stored: Expense = {
  currency: 'EUR', original_amount: null, exchange_rate: null, exchange_rate_date: null, exchange_rate_source: null,
  id: 'x1', entity_id: 'a', category: '621', provider_name: 'Landlord SL', provider_tax_id: null, description: null,
  expense_date: '2026-03-31', base_amount: '1234.50', iva_rate: '21.00', deductible_percentage: '100.00',
  operation_type: 'taxable', invoice_type: 'F1', iva_amount: '259.25', deductible_base_amount: '1234.50',
  total_amount: '1493.75', asset_id: null,
};

function draft(values: ExpenseDraft['values'], extra: Partial<ExpenseDraft> = {}): ExpenseDraft {
  const fields = Object.fromEntries(
    [...Object.keys(DRAFT_FIELDS), 'contact_id'].map((name) => [
      name,
      { state: (values as Record<string, unknown>)[name as DraftField] == null ? 'missing' : 'found' },
    ]),
  ) as ExpenseDraft['fields'];
  return { recognized: 'digi', document_kind: 'invoice', values, fields, warnings: [], ...extra };
}

const digi = draft({
  category: '6297', provider_name: 'Digi Spain Telecom', expense_date: '2026-10-22', base_amount: '13.23', iva_rate: '21.00',
});

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('Importing a gasto from a PDF (page)', () => {
  let backend: HttpTestingController;
  let harness: RouterTestingHarness;
  let fixture: ComponentFixture<unknown>;
  let loader: HarnessLoader;

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const picker = () => (fixture.nativeElement as HTMLElement).querySelector('input[type=file]') as HTMLInputElement | null;
  const importButton = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
    .find((button) => /Import from PDF|Importar desde PDF/.test(button.textContent ?? ''));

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
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.match((request) => request.method === 'GET' && /\/expenses$/.test(request.url)).forEach((request) => request.flush([]));
    backend.verify();
  });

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
  async function openCreate(): Promise<void> {
    await visit('/gastos/nuevo');
    backend.expectOne('/api/v1/entities/a/contacts').flush([]);
    await settle();
    await fixture.whenStable();
  }

  /** What the browser does when a file is chosen: the input reports it and the page sends it. */
  async function choose(file = new File(['%PDF-1.4'], 'invoice.pdf', { type: 'application/pdf' })): Promise<void> {
    const input = picker() as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle();
  }
  const request = () => backend.expectOne({ method: 'POST', url: IMPORT });
  async function answer(pending: TestRequest, body: object, status = 200): Promise<void> {
    pending.flush(body, { status, statusText: status === 200 ? 'OK' : 'Error' });
    await settle();
    await fixture.whenStable();
  }
  const field = async (label: RegExp) =>
    (await (await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }))).getControl()) as MatInputHarness;
  const value = async (label: RegExp) => (await field(label)).getValue();
  const button = (name: string) => loader.getHarness(MatButtonHarness.with({ text: name }));
  async function press(target: Promise<MatButtonHarness>): Promise<void> {
    const found = await target;
    await manualChangeDetection(async () => found.click());
    await settle();
  }
  const dialog = () => document.querySelector('mat-dialog-container');
  async function pressDialog(name: string): Promise<void> {
    const target = [...document.querySelectorAll('mat-dialog-container button')].find((b) => b.textContent?.trim() === name);
    expect(target, `a "${name}" button in the dialog`).toBeDefined();
    (target as HTMLButtonElement).click();
    await settle();
  }

  describe('the button', () => {
    it('is offered on the create page: a hidden PDF input behind a button, with a live region', async () => {
      await openCreate();

      const input = picker() as HTMLInputElement;
      expect(input.accept).toBe('application/pdf,.pdf');
      expect(input.classList).toContain('visually-hidden');
      expect(importButton()).toBeDefined();
      expect(fixture.nativeElement.querySelector('[role=status][aria-live=polite]')).not.toBeNull();
    });

    it('is not offered on the edit page', async () => {
      await visit('/gastos/x1');
      backend.expectOne('/api/v1/entities/a/expenses/x1').flush(stored);
      await settle();
      await fixture.whenStable();

      expect(picker()).toBeNull();
      expect(importButton()).toBeUndefined();
    });

    it('is offered on a copy, which is still a create form', async () => {
      await visit('/gastos/nuevo?copy=x1');
      backend.expectOne('/api/v1/entities/a/expenses/x1').flush(stored);
      await settle();
      backend.expectOne('/api/v1/entities/a/contacts').flush([]);
      await settle();
      await fixture.whenStable();

      expect(picker()).not.toBeNull();
    });

    it('is disabled while the request runs and shows a loading state', async () => {
      await openCreate();
      await choose();

      expect(importButton()?.disabled).toBe(true);
      expect(text()).toContain('Reading the PDF');
      await answer(request(), digi);
      expect(importButton()?.disabled).toBe(false);
      expect(text()).not.toContain('Reading the PDF');
    });

    it('resets the input after each pick, so the same file can be chosen again', async () => {
      await openCreate();
      const input = picker() as HTMLInputElement;
      input.value = '';
      const reset = vi.fn();
      Object.defineProperty(input, 'value', { set: reset, get: () => '', configurable: true });
      const file = new File(['%PDF-1.4'], 'invoice.pdf', { type: 'application/pdf' });

      await choose(file);
      await answer(request(), draft({}));
      await choose(file);
      await answer(request(), draft({}));

      expect(reset).toHaveBeenCalledTimes(2);
    });
  });

  describe('a draft', () => {
    it('fills the form, names the layout, changes nothing in the backend and sends the file as the "file" part', async () => {
      await openCreate();
      await choose(new File(['%PDF-1.4'], 'factura.pdf', { type: 'application/pdf' }));

      const pending = request();
      const body = pending.request.body as FormData;
      expect((body.get('file') as File).name).toBe('factura.pdf');
      await answer(pending, digi);

      expect(await value(/^Provider$/)).toBe('Digi Spain Telecom');
      expect(await value(/^Date/)).toBe('2026-10-22');
      expect(await value(/^Base amount/)).toBe('13.23');
      expect(text()).toContain('Read with the Digi layout');
      expect(text()).toContain('nothing has been saved yet');
      backend.expectNone((r) => r.method !== 'GET');
    });

    it.each([[null], ['generic']])('says only the unambiguous fields were filled for the recognizer %s', async (id) => {
      await openCreate();
      await choose();
      await answer(request(), draft({ provider_name: 'Somebody' }, { recognized: id }));

      expect(text()).toContain('only the fields that leave no doubt were filled in');
    });

    it('says "a recognized layout" for a recognizer it has no name for', async () => {
      await openCreate();
      await choose();
      await answer(request(), draft({ provider_name: 'Somebody' }, { recognized: 'brand_new' }));

      expect(text()).toContain('Read with a recognized layout');
    });

    it('lists the warnings above the form, translated by code and not as the backend wrote them', async () => {
      await openCreate();
      await choose();
      await answer(request(), draft({ base_amount: '10.00' }, {
        warnings: [{ code: 'amounts_do_not_add_up', message: 'Backend wording', fields: ['base_amount'] }],
      }));

      const notice = fixture.nativeElement.querySelector('.notice.warning') as HTMLElement;
      expect(notice.textContent).toContain("The base and the IVA do not add up to the document's total");
      expect(notice.textContent).not.toContain('Backend wording');
      // announced by screen readers together with "data loaded"
      expect(notice.closest('[role=status][aria-live=polite]')).not.toBeNull();
      // above the form
      expect(notice.compareDocumentPosition(fixture.nativeElement.querySelector('form')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    describe('the total a warning carries', () => {
      const notice = () => (fixture.nativeElement.querySelector('.notice.warning') as HTMLElement).textContent ?? '';

      it('states a notice total in the warning list, never through Number', async () => {
        const number = vi.spyOn(globalThis, 'Number');
        await openCreate();
        await choose();
        await answer(request(), draft({}, {
          warnings: [
            { code: 'total_only', message: 'Backend', total: '1234.56', currency: 'EUR' },
            { code: 'not_an_invoice', message: 'Backend', total: '88.56', currency: 'EUR' },
          ],
        }));

        expect(notice()).toContain('only states the total (€1,234.56)');
        expect(notice()).toContain('its total is €88.56');
        expect(notice()).not.toContain('Backend');
        expect(number.mock.calls.filter(([value]) => typeof value === 'string' && value.includes('88.56'))).toEqual([]);
        number.mockRestore();
      });

      it('keeps the old wording for a warning without a total', async () => {
        await openCreate();
        await choose();
        await answer(request(), draft({}, {
          warnings: [{ code: 'total_only', message: 'Backend', total: null }, { code: 'not_an_invoice', message: 'Backend' }],
        }));

        expect(notice()).toContain('The document only states the total, with no base amount.');
        expect(notice()).toContain('The document is not an invoice (a payment notice or a bank debit). Check');
      });

      it('names the currency of a USD total', async () => {
        await openCreate();
        await choose();
        await answer(request(), draft({}, {
          warnings: [{ code: 'total_only', message: 'Backend', total: '88.56', currency: 'USD' }],
        }));

        expect(notice()).toContain('(88.56 USD)');
        expect(notice()).not.toContain('€');
      });

      it('states the total of amounts that do not add up', async () => {
        await openCreate();
        await choose();
        await answer(request(), draft({ base_amount: '10.00' }, {
          warnings: [{ code: 'amounts_do_not_add_up', message: 'Backend', fields: ['base_amount'], total: '88.56', currency: 'EUR' }],
        }));

        expect(notice()).toContain("document's total (€88.56)");
      });

      it('states it next to the field too', async () => {
        await openCreate();
        await choose();
        const base = draft({}, { warnings: [{ code: 'total_only', message: 'Backend', total: '88.56', currency: 'EUR' }] });
        await answer(request(), { ...base, fields: { ...base.fields, base_amount: { state: 'warning', code: 'total_only' } } });

        const reasons = [...fixture.nativeElement.querySelectorAll('app-draft-mark .reason')] as HTMLElement[];
        expect(reasons.some((reason) => reason.textContent?.includes('(€88.56)'))).toBe(true);
      });
    });

    it('asks first when something was typed; declining leaves the form and shows no notice', async () => {
      await openCreate();
      await (await field(/^Description/)).setValue('Typed by hand');
      await choose();
      request().flush(digi);
      await settle();

      expect(dialog()?.textContent).toContain('Replace what you typed?');
      await pressDialog('Cancel');
      await fixture.whenStable();

      expect(await value(/^Provider$/)).toBe('');
      expect(await value(/^Description/)).toBe('Typed by hand');
      expect(text()).not.toContain('Read with');
    });

    it('saves what a typed gasto would, with the corrected value', async () => {
      await openCreate();
      await choose();
      await answer(request(), digi);
      await (await field(/^Base amount/)).setValue('13.24');

      await press(button('Save'));
      const post = backend.expectOne({ method: 'POST', url: '/api/v1/entities/a/expenses' });
      expect(post.request.body).toEqual({
        category: '6297', provider_name: 'Digi Spain Telecom', expense_date: '2026-10-22',
        base_amount: '13.24', invoice_type: 'F1', iva_rate: '21.00',
      });
      post.flush({ ...stored, id: 'new' }, { status: 201, statusText: 'Created' });
      await settle();
      backend.expectOne('/api/v1/entities/a/expenses').flush([]);
      await settle();
    });

    it('asks "Leave without saving?" when leaving after an import', async () => {
      await openCreate();
      await choose();
      await answer(request(), digi);

      await press(button('Cancel'));

      expect(dialog()?.textContent).toContain('Leave without saving?');
      await pressDialog('Cancel');
    });
  });

  describe('a refused file leaves the form as it was', () => {
    async function typedThenRefused(status: number, body: object): Promise<void> {
      await openCreate();
      await (await field(/^Provider$/)).setValue('Typed provider');
      await choose();
      await answer(request(), body, status);
      expect(await value(/^Provider$/)).toBe('Typed provider');
      expect(await value(/^Base amount/)).toBe('');
      expect(dialog()).toBeNull();
    }

    it('says the file is too large for a 413', async () => {
      await typedThenRefused(413, { detail: { code: 'too_large', message: 'x' } });
      expect(text()).toContain('The file is too large');
      expect(fixture.nativeElement.querySelector('.notice.error[role=alert]')).not.toBeNull();
    });

    it.each([
      ['an HTML page from a proxy', '<html><body>413 Request Entity Too Large</body></html>'],
      ['an empty body', null],
      ['a detail that is a plain string', { detail: 'Payload too large' }],
    ])('says the file is too large for any 413, with no retry: %s', async (_name, body) => {
      await openCreate();
      await choose();
      await answer(request(), body as object, 413);

      expect(text()).toContain('The file is too large');
      expect(text()).not.toContain('Retry');
      expect(fixture.nativeElement.querySelector('.notice.error[role=alert]')).not.toBeNull();
    });

    it.each([
      ['not_a_pdf', 'The file is not a PDF'],
      ['too_many_pages', 'too many pages'],
      ['no_text', 'no readable text'],
      ['unreadable', 'could not be read'],
    ])('shows its own reason for the 422 %s', async (code, wording) => {
      await typedThenRefused(422, { detail: { code, message: 'English fallback' } });
      expect(text()).toContain(wording);
      expect(text()).not.toContain('English fallback');
    });

    it('shows the backend message for a code it does not know', async () => {
      await typedThenRefused(422, { detail: { code: 'brand_new', message: 'A new reason' } });
      expect(text()).toContain('A new reason');
    });

    it('treats a 422 that is not the typed shape (the missing-file one) as a failure with a retry', async () => {
      await typedThenRefused(422, { detail: [{ loc: ['body', 'file'], msg: 'Field required' }] });
      expect(text()).toContain('could not be imported');
      expect(text()).toContain('Retry');
    });

    it('warns about an issued invoice and fills no field', async () => {
      await openCreate();
      await (await field(/^Description/)).setValue('Typed by hand');
      await choose();
      await answer(request(), draft({ provider_name: 'My own entity' }, {
        recognized: 'issued_invoice_own_layout', document_kind: 'issued_invoice',
        warnings: [{ code: 'issued_invoice', message: 'issued' }],
      }));

      expect(text()).toContain('looks like an invoice issued by this entity');
      expect(text()).not.toContain('Read with');
      expect(await value(/^Provider$/)).toBe('');
      expect(await value(/^Description/)).toBe('Typed by hand');
      expect(dialog()).toBeNull();
    });
  });

  describe('a failed request', () => {
    it('shows an error with a retry that sends the same file again, then applies the draft', async () => {
      await openCreate();
      await (await field(/^Provider$/)).setValue('Typed provider');
      const file = new File(['%PDF-1.4'], 'again.pdf', { type: 'application/pdf' });
      await choose(file);
      await answer(request(), { detail: 'boom' }, 500);

      expect(text()).toContain('could not be imported');
      expect(await value(/^Provider$/)).toBe('Typed provider');

      await press(button('Retry'));
      const again = request();
      expect((again.request.body as FormData).get('file')).toBeInstanceOf(File);
      expect(((again.request.body as FormData).get('file') as File).name).toBe('again.pdf');
      pendingAnswer(again);
      await settle();
      expect(dialog()).not.toBeNull();
      await pressDialog('Replace');
      await fixture.whenStable();

      expect(await value(/^Provider$/)).toBe('Digi Spain Telecom');
      expect(text()).not.toContain('could not be imported');
    });

    it('also treats a lost connection as a failure with a retry', async () => {
      await openCreate();
      await choose();
      request().error(new ProgressEvent('error'));
      await settle();
      await fixture.whenStable();

      expect(text()).toContain('Retry');
    });

    function pendingAnswer(pending: TestRequest): void {
      pending.flush(digi);
    }
  });

  describe('when the entity changes during the request', () => {
    it('does not apply the draft that arrives afterwards', async () => {
      await openCreate();
      const apply = vi.spyOn(ExpenseForm.prototype, 'applyDraft');
      await choose();
      const pending = request();

      TestBed.inject(EntityContext).select('b');
      await settle();
      backend.expectOne('/api/v1/entities/b/expenses').flush([]);
      await settle();
      pending.flush(digi);
      await settle();
      await fixture.whenStable();

      expect(apply).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).url).toBe('/gastos');
      expect(dialog()).toBeNull();
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));

    it('shows the button, the notice, the marks and a warning in Spanish', async () => {
      await openCreate();
      expect(text()).toContain('Importar desde PDF');
      await choose();
      await answer(request(), draft({ provider_name: 'Digi Spain Telecom', base_amount: '13.23' }, {
        warnings: [{ code: 'amounts_do_not_add_up', message: 'Backend wording' }],
      }));

      expect(text()).toContain('Se ha leído con el formato de Digi');
      expect(text()).toContain('La base y el IVA no suman el total del documento');
      expect(text()).toContain('Leído del PDF');
      expect(text()).toContain('Por rellenar');
      expect(text()).not.toContain('Backend wording');
    });

    it('states the total of a notice in Spanish format', async () => {
      await openCreate();
      await choose();
      await answer(request(), draft({}, {
        warnings: [
          { code: 'total_only', message: 'Backend', total: '88.56', currency: 'EUR' },
          { code: 'not_an_invoice', message: 'Backend', total: '1234.56', currency: 'USD' },
        ],
      }));

      const notice = (fixture.nativeElement.querySelector('.notice.warning') as HTMLElement).textContent ?? '';
      expect(notice).toContain('solo indica el total (88,56 €)');
      expect(notice).toContain('su total es 1.234,56 USD');
    });

    it('shows a refusal in Spanish', async () => {
      await openCreate();
      await choose();
      await answer(request(), { detail: { code: 'no_text', message: 'x' } }, 422);

      expect(text()).toContain('no tiene texto que se pueda leer');
    });
  });

  describe('wording', () => {
    it('has a sentence in both languages for every warning and error code of the backend', () => {
      for (const code of draftWarningCodeValues) {
        expect(`import.warning.${code}` in ES, `ES ${code}`).toBe(true);
        expect(`import.warning.${code}` in EN, `EN ${code}`).toBe(true);
      }
      for (const code of expensePdfErrorCodeValues) {
        expect(`import.error.${code}` in ES, `ES ${code}`).toBe(true);
        expect(`import.error.${code}` in EN, `EN ${code}`).toBe(true);
      }
    });
  });
});
