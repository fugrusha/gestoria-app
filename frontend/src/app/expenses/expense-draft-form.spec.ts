import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader, manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { LOCALE_KEY } from '../core/storage-keys';
import { DRAFT_FIELDS, DraftField, DraftFieldMark } from './expense-draft';
import { ExpenseForm } from './expense-form';
import { Expense, ExpenseDraft } from './expenses-data';
import { MatAutocompleteHarness } from '@angular/material/autocomplete/testing';
const RATES = '/api/v1/exchange-rates';
const POST = { method: 'POST', url: '/api/v1/entities/e1/expenses' };

/** A draft with every field `missing` (as the backend sends it), with the given values and marks laid over it. */
function draft(
  values: ExpenseDraft['values'],
  marks: Partial<Record<DraftField, DraftFieldMark>> = {},
  extra: Partial<ExpenseDraft> = {},
): ExpenseDraft {
  const fields = Object.fromEntries(
    [...Object.keys(DRAFT_FIELDS), 'contact_id'].map((name) => {
      const given = marks[name as DraftField];
      const state = given ?? { state: (values as Record<string, unknown>)[name] == null ? 'missing' : 'found' };
      return [name, state];
    }),
  ) as ExpenseDraft['fields'];
  return { recognized: 'digi', document_kind: 'invoice', values, fields, warnings: [], ...extra };
}

const invoice = draft({
  provider_name: 'Digi Spain Telecom',
  expense_date: '2026-10-22',
  invoice_number: 'F-1',
  base_amount: '13.23',
  iva_rate: '21.00',
});

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('ExpenseForm.applyDraft', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<ExpenseForm>;
  let loader: HarnessLoader;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const form = () => fixture.componentInstance;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });
  afterEach(() => backend.verify());

  async function open(contacts: unknown[] = [], copyOf?: Expense): Promise<void> {
    fixture = TestBed.createComponent(ExpenseForm);
    fixture.componentRef.setInput('entityId', 'e1');
    if (copyOf) {
      fixture.componentRef.setInput('copyOf', copyOf);
    }
    loader = TestbedHarnessEnvironment.loader(fixture);
    await settle();
    backend.expectOne('/api/v1/entities/e1/contacts').flush(contacts);
    await fixture.whenStable();
  }

  const field = (label: RegExp) => loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
  const input = async (label: RegExp) => (await (await field(label)).getControl()) as MatInputHarness;
  const value = async (label: RegExp) => (await input(label)).getValue();
  /** One input event, with no change detection in between: a request per character otherwise. */
  async function type(label: RegExp, typed: string): Promise<void> {
    await manualChangeDetection(async () => {
      const host = await (await input(label)).host();
      await host.setInputValue(typed);
      await host.dispatchEvent('input');
    });
    await settle();
  }
  const dialog = () => document.querySelector('mat-dialog-container');
  async function pressDialog(name: string): Promise<void> {
    const target = [...document.querySelectorAll('mat-dialog-container button')].find((button) => button.textContent?.trim() === name);
    expect(target, `a "${name}" button in the dialog`).toBeDefined();
    (target as HTMLButtonElement).click();
    await settle();
  }
  async function save(): Promise<void> {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }
  const marksOf = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll('app-draft-mark')];

  it('fills an untouched form without a question, shows the values as text and creates nothing', async () => {
    await open();

    const applied = await form().applyDraft(invoice);
    await settle();

    expect(applied).toBe(true);
    expect(dialog()).toBeNull();
    expect(await value(/^Provider$/)).toBe('Digi Spain Telecom');
    expect(await value(/^Date/)).toBe('2026-10-22');
    expect(await value(/^Provider invoice number|^Invoice number/)).toBe('F-1');
    expect(await value(/^Base amount/)).toBe('13.23');
    expect(await value(/^IVA rate/)).toBe('21.00');
    backend.expectNone(() => true);
  });

  it('leaves unsaved changes behind: hasChanges is true afterwards, and not before', async () => {
    await open();
    expect(form().hasChanges()).toBe(false);

    await form().applyDraft(invoice);

    expect(form().hasChanges()).toBe(true);
  });

  it('keeps a typed description the draft has none of, once the replacement is confirmed', async () => {
    await open();
    await (await input(/^Description/)).setValue('Typed by hand');
    await (await input(/^Provider$/)).setValue('Typed provider');

    const pending = form().applyDraft(invoice);
    await settle();
    expect(dialog()?.textContent).toContain('Replace what you typed?');
    await pressDialog('Replace');

    expect(await pending).toBe(true);
    await settle();
    expect(await value(/^Provider$/)).toBe('Digi Spain Telecom');
    expect(await value(/^Description/)).toBe('Typed by hand');
  });

  it('changes nothing when the replacement is declined', async () => {
    await open();
    await (await input(/^Description/)).setValue('Typed by hand');
    await (await input(/^Provider$/)).setValue('Typed provider');

    const pending = form().applyDraft(invoice);
    await settle();
    await pressDialog('Cancel');

    expect(await pending).toBe(false);
    await settle();
    expect(await value(/^Provider$/)).toBe('Typed provider');
    expect(await value(/^Description/)).toBe('Typed by hand');
    expect(await value(/^Date/)).toBe('');
    expect(await value(/^Base amount/)).toBe('');
    expect(marksOf()).toHaveLength(0);
  });

  it('asks as well when a previous import was applied, since the form then differs from its start', async () => {
    await open();
    await form().applyDraft(invoice);

    const pending = form().applyDraft(draft({ provider_name: 'Other SL' }));
    await settle();
    expect(dialog()).not.toBeNull();
    await pressDialog('Cancel');
    expect(await pending).toBe(false);
  });

  it('fills nothing for the draft of an issued invoice', async () => {
    await open();

    const applied = await form().applyDraft(draft({ provider_name: 'X' }, {}, { document_kind: 'issued_invoice' }));

    expect(applied).toBe(false);
    expect(await value(/^Provider$/)).toBe('');
    expect(form().hasChanges()).toBe(false);
  });

  describe('marks', () => {
    const marked = draft(
      { provider_name: 'Digi Spain Telecom', base_amount: '13.23', iva_rate: '0.00', operation_type: 'taxable' },
      {
        iva_rate: { state: 'suggested' },
        base_amount: { state: 'warning', code: 'amounts_do_not_add_up' },
        category: { state: 'missing' },
      },
      { warnings: [{ code: 'amounts_do_not_add_up', message: 'Backend wording', fields: ['base_amount'] }] },
    );

    it('says in words how each field was obtained, with the reason of a warning next to its field', async () => {
      await open();
      await form().applyDraft(marked);
      await settle();

      const hints = marksOf().map((mark) => mark.textContent?.replace(/\s+/g, ' ').trim());
      expect(hints.some((hint) => hint?.includes('Read from the PDF'))).toBe(true);
      expect(hints.some((hint) => hint?.includes('Suggested'))).toBe(true);
      expect(hints.some((hint) => hint?.includes('To fill in'))).toBe(true);
      expect(hints.some((hint) => hint?.includes('Check') && hint.includes('do not add up'))).toBe(true);
      // an icon that is not the only sign
      for (const mark of marksOf()) {
        expect(mark.querySelector('mat-icon')?.getAttribute('aria-hidden')).toBe('true');
        expect(mark.textContent?.trim().length).toBeGreaterThan(3);
      }
    });

    it('clears the mark of a field the user edits, and only that one', async () => {
      await open();
      await form().applyDraft(marked);
      await settle();
      const before = marksOf().length;
      expect(text()).toContain('Suggested');

      await type(/^IVA rate/, '10');

      expect(text()).not.toContain('Suggested');
      expect(marksOf()).toHaveLength(before - 1);
      expect(text()).toContain('Check');
    });

    it('shows a reason in Spanish when the language is Spanish', async () => {
      localStorage.removeItem(LOCALE_KEY);
      await open();
      await form().applyDraft(marked);
      await settle();

      expect(text()).toContain('La base y el IVA no suman el total');
      expect(text()).toContain('Revisar');
      expect(text()).not.toContain('Backend wording');
    });

    it('falls back to the backend message for a code it has no wording for', async () => {
      await open();
      await form().applyDraft(draft(
        { base_amount: '1.00' },
        { base_amount: { state: 'warning', code: 'new_code' as never } },
        { warnings: [{ code: 'new_code' as never, message: 'Backend wording' }] },
      ));
      await settle();

      expect(text()).toContain('Backend wording');
    });

    it('does not call a field to fill in when the user already has a value there', async () => {
      await open();
      await (await input(/^Description/)).setValue('Typed by hand');
      const pending = form().applyDraft(invoice);
      await settle();
      await pressDialog('Replace');
      await pending;
      await settle();

      // the description is `missing` in the draft but filled in: no mark on it
      const description = await field(/^Description/);
      expect(await (await description.host()).text()).not.toContain('To fill in');
    });
  });

  describe('saving what was imported', () => {
    it('posts what a typed gasto would, with the corrected value and the contact link', async () => {
      await open();
      await form().applyDraft(
        draft({
          contact_id: 'c1', category: '6297', provider_name: 'Digi Spain Telecom', provider_country: 'ES',
          expense_date: '2026-10-22', base_amount: '13.23', iva_rate: '21.00', deductible_percentage: '50.00',
          operation_type: 'taxable', invoice_type: 'F1', invoice_number: 'F-1', description: 'Phone',
        }),
      );
      await settle();
      await type(/^Base amount/, '13,24');
      await save();

      const post = backend.expectOne(POST);
      expect(post.request.body).toEqual({
        contact_id: 'c1', category: '6297', provider_name: 'Digi Spain Telecom', provider_country: 'ES',
        expense_date: '2026-10-22', base_amount: '13.24', invoice_type: 'F1', invoice_number: 'F-1',
        description: 'Phone', iva_rate: '21.00', deductible_percentage: '50.00', operation_type: 'taxable',
      });
      expect(typeof post.request.body.base_amount).toBe('string');
      post.flush({}, { status: 500, statusText: 'x' });
      await settle();
    });
  });

  describe('a field the draft could not fill', () => {
    const noCategory = draft({ provider_name: 'Digi Spain Telecom', expense_date: '2026-10-22', base_amount: '13.23', iva_rate: '21.00' });

    it('is marked "to fill in", blocks the submit and is invalid until it is chosen, then posts', async () => {
      await open();
      await form().applyDraft(noCategory);
      await settle();

      const category = await field(/^Category/);
      expect(await (await category.host()).text()).toContain('To fill in');

      await save();
      backend.expectNone(POST);
      expect(await (await field(/^Category/)).isControlValid()).toBe(false);

      const select = (await (await field(/^Category/)).getControl()) as MatSelectHarness;
      await select.open();
      await select.clickOptions({ text: /^621\./ });
      await settle();
      await save();

      const post = backend.expectOne(POST);
      expect(post.request.body).toMatchObject({ category: '621', provider_name: 'Digi Spain Telecom' });
      post.flush({}, { status: 500, statusText: 'x' });
      await settle();
    });
  });

  describe('the contacto link', () => {
    const source = {
      id: 'x9', entity_id: 'e1', category: '629', provider_name: 'Telefónica', provider_tax_id: 'A82018474', provider_country: 'ES',
      invoice_number: null, invoice_type: 'F1', description: null, expense_date: '2026-02-10', base_amount: '60.00', iva_rate: '21.00',
      deductible_percentage: '100.00', operation_type: 'taxable', asset_id: null, contact_id: 'c1', currency: 'EUR',
      original_amount: null, exchange_rate: null, exchange_rate_date: null, exchange_rate_source: null,
    } as unknown as Expense;
    const provider: ExpenseDraft['values'] = { provider_name: 'Digi Spain Telecom', category: '6297' };

    async function posted(): Promise<Record<string, unknown>> {
      await save();
      const post = backend.expectOne(POST);
      const body = post.request.body as Record<string, unknown>;
      post.flush({}, { status: 500, statusText: 'x' });
      await settle();
      return body;
    }

    it('is cleared by a draft of another provider that has no contacto, on a copy', async () => {
      await open([], source);
      await form().applyDraft(draft(provider));
      await settle();

      const body = await posted();
      expect(body['provider_name']).toBe('Digi Spain Telecom');
      expect(body['contact_id'] ?? null).toBeNull();
    });

    it("is replaced by the draft's contact_id", async () => {
      await open([], source);
      await form().applyDraft(draft({ ...provider, contact_id: 'c7' }));
      await settle();

      expect((await posted())['contact_id']).toBe('c7');
    });

    it('stays when the draft writes no provider field', async () => {
      await open([], source);
      await form().applyDraft(draft({ description: 'Only a description', base_amount: '9.00' }));
      await settle();

      const body = await posted();
      expect(body['contact_id']).toBe('c1');
      expect(body['provider_name']).toBe('Telefónica');
    });

    it('is dropped for a contacto picked by hand once the replacement is confirmed and the draft has none', async () => {
      await open([{ id: 'c1', entity_id: 'e1', name: 'Telefónica', tax_id: null, country: null, income_count: 0, expense_count: 0 }]);
      await (await loader.getHarness(MatAutocompleteHarness)).selectOption({ text: /^Telefónica/ });

      const pending = form().applyDraft(draft({ ...provider, expense_date: '2026-10-22', base_amount: '13.23' }));
      await settle();
      await pressDialog('Replace');
      await pending;
      await settle();

      const body = await posted();
      expect(body['provider_name']).toBe('Digi Spain Telecom');
      expect(body['contact_id'] ?? null).toBeNull();
    });
  });

  describe('a USD draft', () => {
    const usd = draft({ category: '6297', provider_name: 'Anthropic', expense_date: '2026-11-04', currency: 'USD', original_amount: '20.00', iva_rate: '0.00' });

    function answerRate(day: string): void {
      backend.expectOne((request) => request.url === RATES && request.params.get('date') === day).flush({
        currency: 'USD', requested_date: day, rate_date: day, rate: '1.1600', source: 'ecb',
      });
    }
    const euro = () => manualChangeDetection(async () => (await input(/^Base amount in euros/)).getValue());

    it('selects USD with the original amount, asks for the rate of the draft date and shows the backend euro amount', async () => {
      await open();
      await form().applyDraft(usd);
      await settle();
      answerRate('2026-11-04');
      await settle();
      backend.expectOne((request) => request.url === `${RATES}/convert`).flush({ base_amount: '17.24' });
      await settle();
      await fixture.whenStable();

      expect(await value(/^Service base before tax \(USD\)/)).toBe('20.00');
      expect(await value(/^Exchange rate/)).toBe('1.1600');
      expect(await euro()).toContain('17.24');
      // no euro base field to type into: the amount is the backend's conversion
      expect(await (await loader.getHarnessOrNull(MatFormFieldHarness.with({ floatingLabelText: /^Base amount$/ })))).toBeNull();
    });

    it('never writes a euro base from the document, and saves with the original amount, the rate and no base', async () => {
      await open();
      await form().applyDraft({ ...usd, values: { ...usd.values, base_amount: '20.00' } });
      await settle();
      answerRate('2026-11-04');
      await settle();
      backend.expectOne((request) => request.url === `${RATES}/convert`).flush({ base_amount: '17.24' });
      await settle();
      await fixture.whenStable();

      await save();
      const post = backend.expectOne(POST);
      expect(post.request.body).toMatchObject({
        currency: 'USD', original_amount: '20.00', exchange_rate: '1.1600', exchange_rate_date: '2026-11-04', exchange_rate_source: 'ecb',
      });
      expect(post.request.body).not.toHaveProperty('base_amount');
      post.flush({}, { status: 500, statusText: 'x' });
      await settle();
    });

    it('behaves as a typed USD gasto when no rate is available: message, no euro base, a rate to type', async () => {
      await open();
      await form().applyDraft(usd);
      await settle();
      backend.expectOne((request) => request.url === RATES && request.params.get('date') === '2026-11-04')
        .flush(null, { status: 404, statusText: 'Not Found' });
      await settle();
      await fixture.whenStable();

      expect(text()).toContain('No rate was found');
      expect(await value(/^Service base before tax \(USD\)/)).toBe('20.00');
      expect(await euro()).toBe('');
      const rate = await input(/^Exchange rate/);
      expect(await rate.getValue()).toBe('');
      expect(await rate.isDisabled()).toBe(false);
      expect(await rate.isReadonly()).toBe(false);
      backend.expectNone((request) => request.url.startsWith(RATES));
    });

    it('behaves as a USD gasto typed by hand when the draft has no date: no lookup until a date is given', async () => {
      await open();
      await form().applyDraft(draft({ currency: 'USD', original_amount: '20.00' }));
      await settle();

      expect(await value(/^Service base before tax \(USD\)/)).toBe('20.00');
      backend.expectNone((request) => request.url.startsWith(RATES));
      const select = (await (await field(/^Currency/)).getControl()) as MatSelectHarness;
      expect(await select.getValueText()).toContain('USD');
    });
  });
});
