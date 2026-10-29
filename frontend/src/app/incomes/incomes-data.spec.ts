import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Income, IncomeInput, IncomesData } from './incomes-data';

const income: Income = {
  id: 'i1',
  entity_id: 'e1',
  invoice_number: '2026-001',
  issue_date: '2026-03-31',
  client_name: 'Acme SL',
  base_amount: '1000.00',
  iva_rate: '21.00',
  irpf_withholding_rate: '15.00',
  operation_type: 'taxable',
  iva_amount: '210.00',
  irpf_withholding_amount: '150.00',
  total_amount: '1060.00',
};

describe('IncomesData', () => {
  let data: IncomesData;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    data = TestBed.inject(IncomesData);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('posts to the entity route with money and percentages as JSON strings', async () => {
    const input: IncomeInput = {
      invoice_number: '2026-001',
      issue_date: '2026-03-31',
      client_name: 'Acme SL',
      base_amount: '1234.50',
      iva_rate: '10',
      irpf_withholding_rate: '7',
    };
    const created = data.create('e1', input);

    const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
    expect(req.request.body).toEqual(input);
    expect(typeof req.request.body.base_amount).toBe('string');
    expect(typeof req.request.body.iva_rate).toBe('string');
    expect(typeof req.request.body.irpf_withholding_rate).toBe('string');
    // serialised exactly as strings, not numbers
    expect(JSON.stringify(req.request.body)).toContain('"base_amount":"1234.50"');
    expect(JSON.stringify(req.request.body)).toContain('"irpf_withholding_rate":"7"');

    req.flush(income, { status: 201, statusText: 'Created' });
    expect(await created).toEqual(income);
  });

  it('leaves out fields the backend defaults', async () => {
    const created = data.create('e1', { invoice_number: 'A-1', issue_date: '2026-01-02', client_name: 'Acme SL', base_amount: '10' });
    const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
    expect(Object.keys(req.request.body).sort()).toEqual(['base_amount', 'client_name', 'invoice_number', 'issue_date']);
    req.flush(income, { status: 201, statusText: 'Created' });
    await created;
  });

  it('patches the income under its entity, sending cleared optional text as null', async () => {
    const updated = data.update('e1', 'i1', { base_amount: '99.90', irpf_withholding_rate: '7', client_tax_id: null });
    const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
    expect(req.request.body).toEqual({ base_amount: '99.90', irpf_withholding_rate: '7', client_tax_id: null });
    expect(typeof req.request.body.base_amount).toBe('string');
    req.flush({ ...income, base_amount: '99.90' });
    expect((await updated).base_amount).toBe('99.90');
  });

  it('deletes the income under its entity', async () => {
    const removed = data.remove('e1', 'i1');
    backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/e1/incomes/i1' }).flush(null, { status: 204, statusText: 'No Content' });
    await expect(removed).resolves.toBeUndefined();
  });

  it('lists the selected entity and makes no request while there is none', async () => {
    const entityId = signal<string | undefined>(undefined);
    const list = TestBed.runInInjectionContext(() => data.list(() => entityId()));
    TestBed.tick();
    backend.expectNone(() => true);
    expect(list.status()).toBe('idle');

    entityId.set('e1');
    TestBed.tick();
    backend.expectOne('/api/v1/entities/e1/incomes').flush([income]);
    await new Promise((resolve) => setTimeout(resolve));
    expect(list.value()).toEqual([income]);
  });
});
