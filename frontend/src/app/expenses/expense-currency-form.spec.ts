import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader, manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatCheckboxHarness } from '@angular/material/checkbox/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { vi } from 'vitest';
import { todayIso } from '../core/dates';
import { LOCALE_KEY } from '../core/storage-keys';
import { ExpenseForm } from './expense-form';
import { Expense } from './expenses-data';

const euro: Expense = {
  id: 'x1', entity_id: 'e1', category: '6297', provider_name: 'Service provider',
  expense_date: '2026-11-16', currency: 'EUR', base_amount: '922.51',
  original_amount: null, exchange_rate: null, exchange_rate_date: null, exchange_rate_source: null,
  iva_rate: '21.00', deductible_percentage: '100.00', operation_type: 'taxable', invoice_type: 'F1',
  iva_amount: '193.73', deductible_base_amount: '922.51', total_amount: '1116.24', asset_id: null,
};
const usd: Expense = {
  ...euro, currency: 'USD', original_amount: '1000.00', exchange_rate: '1.0840',
  exchange_rate_date: '2026-11-13', exchange_rate_source: 'ecb',
};
const RATES = '/api/v1/exchange-rates';

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('ExpenseForm currency snapshots', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<ExpenseForm>;
  let loader: HarnessLoader;
  const saved = vi.fn();
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    localStorage.setItem(LOCALE_KEY, 'en');
    saved.mockClear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
  });
  afterEach(() => backend.verify());

  async function open(options: { expense?: Expense; copyOf?: Expense } = {}, afterInit?: () => Promise<void>): Promise<void> {
    fixture = TestBed.createComponent(ExpenseForm);
    fixture.componentRef.setInput('entityId', 'e1');
    if (options.expense) fixture.componentRef.setInput('expense', options.expense);
    if (options.copyOf) fixture.componentRef.setInput('copyOf', options.copyOf);
    fixture.componentInstance.saved.subscribe(saved);
    loader = TestbedHarnessEnvironment.loader(fixture);
    await settle();
    if (!options.expense) backend.expectOne('/api/v1/entities/e1/contacts').flush([]);
    await afterInit?.();
    if (options.expense?.currency === 'USD' && !afterInit) preview();
    await settle();
  }
  const field = (label: RegExp) => loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
  const input = async (label: RegExp) => await (await field(label)).getControl() as MatInputHarness;
  async function type(label: RegExp, value: string): Promise<void> {
    await manualChangeDetection(async () => {
      const host = await (await input(label)).host();
      await host.setInputValue(value);
      await host.dispatchEvent('input');
    });
    await settle();
  }
  async function choose(label: RegExp, option: string): Promise<void> {
    await manualChangeDetection(async () => {
      const select = await (await field(label)).getControl() as MatSelectHarness;
      await select.open();
      await select.clickOptions({ text: option });
    });
    await settle();
  }
  function lookup(day: string, rate = '1.0840', observed = day): void {
    backend.expectOne((request) => request.url === RATES && request.params.get('date') === day).flush({
      currency: 'USD', requested_date: day, rate_date: observed, rate, source: 'ecb',
    });
  }
  function preview(base = '922.51'): void {
    backend.expectOne((request) => request.url === `${RATES}/convert`).flush({ base_amount: base });
  }
  const previewValue = () => manualChangeDetection(async () => (await input(/^Base amount in euros/)).getValue());
  async function save(): Promise<void> {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }
  async function amortize(): Promise<void> {
    await manualChangeDetection(async () => (await loader.getHarness(MatCheckboxHarness)).check());
    await settle();
  }
  async function newUsd(): Promise<void> {
    await open({ copyOf: euro });
    await choose(/^Currency/, 'US dollar (USD)');
    lookup(todayIso());
    await settle();
    await type(/^Service base before tax \(USD\)/, '1000.00');
    preview();
    await settle();
  }

  it('defaults to EUR and shows no foreign fields', async () => {
    await open();
    expect(await input(/^Base amount/)).toBeDefined();
    expect(await loader.getHarnessOrNull(MatFormFieldHarness.with({ floatingLabelText: /^Exchange rate/ }))).toBeNull();
    backend.expectNone((request) => request.url.startsWith(RATES));
  });

  it('switches a stored USD expense to EUR without changing provider or IVA classification', async () => {
    await open({ expense: {
      ...usd, provider_country: 'IE', provider_tax_id: 'IE9740425P',
      operation_type: 'reverse_charge', deductible_percentage: '50.00',
    } });
    await choose(/^Currency/, 'Euro (EUR)');
    await type(/^Base amount/, '900.00');
    await save();
    const request = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/expenses/x1' });
    expect(request.request.body).toMatchObject({
      currency: 'EUR', base_amount: '900.00', provider_country: 'IE', provider_tax_id: 'IE9740425P',
      iva_rate: '21.00', operation_type: 'reverse_charge', deductible_percentage: '50.00',
    });
    for (const key of ['original_amount', 'exchange_rate', 'exchange_rate_date', 'exchange_rate_source']) {
      expect(request.request.body).not.toHaveProperty(key);
    }
    request.flush({ ...euro, base_amount: '900.00' });
    await settle();
  });

  it('follows new expense dates until the rate date is explicitly changed, and stores the observation date', async () => {
    await newUsd();
    await type(/^Date/, '2026-11-14');
    lookup('2026-11-14', '1.0840', '2026-11-13');
    await settle();
    preview();
    await settle();
    expect(text()).toContain('previous working day, 13/11/2026');
    await save();
    const request = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
    expect(request.request.body).toMatchObject({
      currency: 'USD', original_amount: '1000.00', exchange_rate: '1.0840',
      exchange_rate_date: '2026-11-13', exchange_rate_source: 'ecb',
    });
    expect(request.request.body).not.toHaveProperty('base_amount');
    request.flush(usd);
    await settle();
    await type(/^Rate date/, '2026-11-12');
    lookup('2026-11-12');
    await settle();
    preview();
    await settle();
    await type(/^Date/, '2026-11-20');
    expect(await (await input(/^Rate date/)).getValue()).toBe('2026-11-12');
    backend.expectNone((request) => request.url === RATES);
  });

  it('preserves stored snapshots when only the expense date changes and refreshes only on a rate-date edit', async () => {
    await open({ expense: usd });
    backend.expectNone((request) => request.url === RATES);
    await type(/^Date/, '2026-12-01');
    expect(await (await input(/^Exchange rate/)).getValue()).toBe('1.0840');
    expect(await (await input(/^Rate date/)).getValue()).toBe('2026-11-13');
    backend.expectNone((request) => request.url === RATES);
    await type(/^Rate date/, '2026-11-12');
    lookup('2026-11-12', '1.1');
    await settle();
    preview('909.09');
    await settle();
    expect(await (await input(/^Exchange rate/)).getValue()).toBe('1.1');
  });

  it('never overwrites a manually typed rate with a late lookup', async () => {
    await open({ copyOf: euro });
    await choose(/^Currency/, 'US dollar (USD)');
    const pending = backend.expectOne((request) => request.url === RATES);
    await type(/^Exchange rate/, '1,08475');
    pending.flush({
      currency: 'USD', requested_date: todayIso(), rate_date: '2026-11-13', rate: '1.1', source: 'ecb',
    });
    await settle();
    expect(await (await input(/^Exchange rate/)).getValue()).toBe('1,08475');
    await type(/^Service base before tax \(USD\)/, '1000.00');
    preview('921.87');
    await settle();
    await type(/^Date/, '2026-11-20');
    await save();
    const request = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
    expect(request.request.body.exchange_rate).toBe('1.08475');
    expect(request.request.body.exchange_rate_source).toBe('manual');
    expect(request.request.body.exchange_rate_date).toBe('2026-11-20');
    request.flush(usd);
    await settle();
  });

  it.each(['', '0', '-1', '1.001', 'bad'])('rejects invalid USD base %j', async (value) => {
    await newUsd();
    await type(/^Service base before tax \(USD\)/, value);
    await save();
    backend.expectNone((request) => request.method === 'POST');
    expect(saved).not.toHaveBeenCalled();
  });

  it.each(['', '0', '-1', '1.084000001', 'bad'])('rejects invalid rate %j', async (value) => {
    await newUsd();
    await type(/^Exchange rate/, value);
    await save();
    backend.expectNone((request) => request.method === 'POST');
    expect(saved).not.toHaveBeenCalled();
  });

  it('displays only the current preview, hiding the previous result while a replacement is pending or fails', async () => {
    await newUsd();
    expect(await previewValue()).toBe('€922.51');
    await type(/^Service base before tax \(USD\)/, '2000.00');
    const superseded = backend.expectOne((request) => request.url === `${RATES}/convert`);
    expect(await previewValue()).toBe('');
    expect(text()).toContain('Calculating the EUR base');
    await type(/^Service base before tax \(USD\)/, '3000.00');
    const current = backend.expectOne((request) => request.url === `${RATES}/convert`);
    if (!superseded.cancelled) superseded.flush({ base_amount: '1845.02' });
    await settle();
    expect(await previewValue()).toBe('');
    expect(current.request.params.get('amount')).toBe('3000.00');
    current.flush({ base_amount: '2767.53' });
    await settle();
    expect(await previewValue()).toBe('€2,767.53');
    await type(/^Service base before tax \(USD\)/, '4000.00');
    backend.expectOne((request) => request.url === `${RATES}/convert`).flush(null, { status: 500, statusText: 'Failed' });
    await settle();
    expect(await previewValue()).toBe('');
    expect(text()).toContain('EUR preview is unavailable');
    await type(/^Service base before tax \(USD\)/, '');
    backend.expectNone((request) => request.url === `${RATES}/convert`);
    expect(await previewValue()).toBe('');
  });

  it.each([404, 502])('clears automatic rates after lookup %s and permits a manual snapshot even if preview fails', async (status) => {
    await newUsd();
    await type(/^Rate date/, '2026-11-12');
    expect(await manualChangeDetection(async () => (await input(/^Exchange rate/)).getValue())).toBe('');
    expect(await previewValue()).toBe('');
    backend.expectOne((request) => request.url === RATES).flush(null, { status, statusText: 'Failed' });
    await settle();
    expect(text()).toContain(status === 404 ? 'No rate was found' : 'could not be fetched');
    await type(/^Rate date/, '2026-11-11');
    backend.expectOne((request) => request.url === RATES).flush(null, { status: 502, statusText: 'Failed' });
    await settle();
    await type(/^Exchange rate/, '1.08475');
    backend.expectOne((request) => request.url === `${RATES}/convert`).flush(null, { status: 500, statusText: 'Failed' });
    await settle();
    await save();
    const request = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
    expect(request.request.body).toMatchObject({
      currency: 'USD', exchange_rate: '1.08475', exchange_rate_date: '2026-11-11', exchange_rate_source: 'manual',
    });
    request.flush(usd);
    await settle();
    expect(saved).toHaveBeenCalledOnce();
  });

  it('compares annual EUR amortization to 922.51 EUR, not the 1000 USD original amount', async () => {
    await newUsd();
    await amortize();
    await type(/^Annual amortization \(EUR\)/, '950.00');
    await save();
    backend.expectNone((request) => request.method === 'POST');
    expect(await (await field(/^Annual amortization/)).getTextErrors()).toContain('Annual amortization cannot exceed the acquisition cost');
    await type(/^Annual amortization/, '300.00');
    await save();
    const request = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
    expect(request.request.body.asset.annual_amortization_amount).toBe('300.00');
    expect(request.request.body.original_amount).toBe('1000.00');
    expect(request.request.body).not.toHaveProperty('base_amount');
    request.flush({ ...usd, asset_id: 'a1' });
    await settle();
  });

  it('blocks amortization while the current conversion is pending, superseded or failed', async () => {
    await newUsd();
    await amortize();
    await type(/^Annual amortization/, '300.00');
    await type(/^Service base before tax \(USD\)/, '2000.00');
    const stale = backend.expectOne((request) => request.url === `${RATES}/convert`);
    await save();
    backend.expectNone((request) => request.method === 'POST');
    expect(text()).toContain('A current EUR cost is needed');
    expect(fixture.nativeElement.querySelector('button[type=submit]').disabled).toBe(true);
    await type(/^Service base before tax \(USD\)/, '3000.00');
    if (!stale.cancelled) stale.flush({ base_amount: '1845.02' });
    await save();
    backend.expectNone((request) => request.method === 'POST');
    backend.expectOne((request) => request.url === `${RATES}/convert`).flush(null, { status: 500, statusText: 'Failed' });
    await settle();
    await save();
    backend.expectNone((request) => request.method === 'POST');
    expect(fixture.nativeElement.querySelector('button[type=submit]').disabled).toBe(true);
  });

  it('keeps rate input and the saved record unchanged when the backend rejects a linked-asset cost', async () => {
    await open({ expense: { ...usd, asset_id: 'a1' } });
    await type(/^Exchange rate/, '4.0000');
    preview('250.00');
    await settle();
    await save();
    backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/expenses/x1' })
      .flush({ detail: 'Annual amortization cannot exceed acquisition cost' }, { status: 422, statusText: 'Unprocessable' });
    await settle();
    expect(await (await input(/^Exchange rate/)).getValue()).toBe('4.0000');
    expect(text()).toContain('Annual amortization cannot exceed acquisition cost');
    expect(saved).not.toHaveBeenCalled();
  });

  it.each(['ecb', 'manual'] as const)('copies a %s snapshot with a fresh rate, no euro base or amortization, and its contact link', async (source) => {
    await open({ copyOf: { ...usd, exchange_rate_source: source, contact_id: 'c1', asset_id: 'a1' } }, async () => {
      expect(await previewValue()).toBe('');
      lookup(todayIso(), '1.1');
      await settle();
      preview('909.09');
    });
    expect(await (await input(/^Service base before tax \(USD\)/)).getValue()).toBe('1000.00');
    expect(await previewValue()).toBe('€909.09');
    expect(fixture.componentInstance.hasChanges()).toBe(false);
    expect(await (await loader.getHarness(MatCheckboxHarness)).isChecked()).toBe(false);
    await save();
    const request = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
    expect(request.request.body).toMatchObject({
      currency: 'USD', original_amount: '1000.00', exchange_rate: '1.1',
      exchange_rate_date: todayIso(), exchange_rate_source: 'ecb', contact_id: 'c1', expense_date: todayIso(),
    });
    expect(request.request.body).not.toHaveProperty('base_amount');
    expect(request.request.body).not.toHaveProperty('asset');
    request.flush({ ...usd, id: 'new' });
    await settle();
  });

  it('shows Spanish service scope, decimal-comma input, units and accessible date guidance', async () => {
    localStorage.setItem(LOCALE_KEY, 'es');
    await open({ expense: usd });
    expect(await (await input(/^Base del servicio antes de impuestos \(USD\)/)).getValue()).toBe('1000.00');
    expect(await (await input(/^Base imponible en euros \(EUR\)/)).getValue()).toBe('922,51\u00a0€');
    expect(text()).toContain('criterio ordinario de devengo');
    expect(text()).toContain('No se gestionan impuestos extranjeros');
    expect(text()).toContain('bienes/aduanas');
    expect(text()).toContain('diferencias de cambio del pago');
    expect(await (await field(/^Fecha del tipo/)).getTextHints()).toEqual([
      'Elige la fecha de conversión aplicable. La consulta del ECB guarda la fecha de observación, que puede ser anterior.',
    ]);
    const original = fixture.nativeElement.querySelector('input[aria-describedby~="expense-currency-scope"]');
    expect(original).not.toBeNull();
    await type(/^Tipo de cambio/, '1,08475');
    preview('921.87');
    await settle();
    await save();
    const request = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/expenses/x1' });
    expect(request.request.body.exchange_rate).toBe('1.08475');
    expect(request.request.body.exchange_rate_source).toBe('manual');
    request.flush(usd);
    await settle();
  });
});
