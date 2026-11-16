import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HttpErrorResponse } from '@angular/common/http';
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
  category: '705',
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

  it('stays idle on an item without an id or without an entity', () => {
    const id = signal<string | undefined>(undefined);
    const entityId = signal<string | undefined>('e1');
    const item = TestBed.runInInjectionContext(() => data.item(() => entityId(), () => id()));
    TestBed.tick();
    backend.expectNone(() => true);
    expect(item.status()).toBe('idle');

    id.set('i1');
    entityId.set(undefined);
    TestBed.tick();
    backend.expectNone(() => true);
    expect(item.status()).toBe('idle');
  });

  it('requests an item under its entity and reloads for another entity', async () => {
    const entityId = signal<string | undefined>('e1');
    const item = TestBed.runInInjectionContext(() => data.item(() => entityId(), () => 'i1'));
    TestBed.tick();

    backend.expectOne('/api/v1/entities/e1/incomes/i1').flush(income);
    await new Promise((resolve) => setTimeout(resolve));
    expect(item.value()).toEqual(income);

    entityId.set('e2');
    TestBed.tick();
    backend.expectOne('/api/v1/entities/e2/incomes/i1').flush({ ...income, entity_id: 'e2' });
    await new Promise((resolve) => setTimeout(resolve));
    expect(item.value()?.entity_id).toBe('e2');
  });

  it.each([404, 422])('surfaces a %s on an item as an error', async (status) => {
    const item = TestBed.runInInjectionContext(() => data.item(() => 'e1', () => 'nope'));
    TestBed.tick();
    backend.expectOne('/api/v1/entities/e1/incomes/nope').flush({ detail: 'x' }, { status, statusText: 'Failed' });
    await new Promise((resolve) => setTimeout(resolve));
    expect(item.status()).toBe('error');
    expect(item.error()).toMatchObject({ status });
  });

  it('asks for the suggested invoice number of an issue date and returns just the number', async () => {
    const next = data.nextNumber('e1', '2026-01-01');

    const req = backend.expectOne((r) => r.url === '/api/v1/entities/e1/incomes/next-number');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('issue_date')).toBe('2026-01-01');
    req.flush({ invoice_number: '260005' });
    expect(await next).toBe('260005');
  });

  it('requests the PDF as a blob under the entity and the income', async () => {
    const pdf = data.pdf('e1', 'i1');

    const req = backend.expectOne({ method: 'GET', url: '/api/v1/entities/e1/incomes/i1/pdf' });
    expect(req.request.responseType).toBe('blob');
    const body = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    req.flush(body);
    const received = await pdf;
    expect(received).toBeInstanceOf(Blob);
    expect(received.type).toBe('application/pdf');
  });

  it('issues with a POST under the entity and returns the income with its stamp', async () => {
    const issued = data.issue('e1', 'i1');

    const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes/i1/issue' });
    expect(req.request.body).toBeNull();
    req.flush({ ...income, issued_at: '2026-07-31T10:00:00Z' });
    expect((await issued).issued_at).toBe('2026-07-31T10:00:00Z');
  });

  it('sends the client address and notes, and null to clear them', async () => {
    const created = data.create('e1', {
      invoice_number: 'A-1',
      issue_date: '2026-01-02',
      client_name: 'Acme SL',
      base_amount: '10',
      client_address: 'Street 1\nTown',
      notes: 'A note',
    });
    const post = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' });
    expect(post.request.body.client_address).toBe('Street 1\nTown');
    post.flush(income, { status: 201, statusText: 'Created' });
    await created;

    const updated = data.update('e1', 'i1', { client_address: null, notes: null });
    const patch = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/incomes/i1' });
    expect(patch.request.body).toEqual({ client_address: null, notes: null });
    patch.flush(income);
    await updated;
  });

  it('lets the 409 of a duplicate number reach the caller with its body', async () => {
    const created = data.create('e1', { invoice_number: '260001', issue_date: '2026-01-02', client_name: 'Acme SL', base_amount: '10' });
    backend
      .expectOne({ method: 'POST', url: '/api/v1/entities/e1/incomes' })
      .flush({ detail: 'Invoice number already in use' }, { status: 409, statusText: 'Conflict' });

    const failure = await created.then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(HttpErrorResponse);
    expect((failure as HttpErrorResponse).status).toBe(409);
    expect((failure as HttpErrorResponse).error).toEqual({ detail: 'Invoice number already in use' });
  });
});
