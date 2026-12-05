import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Expense, ExpenseInput, ExpensesData } from './expenses-data';

const expense: Expense = {
  currency: 'EUR',
  original_amount: null,
  exchange_rate: null,
  exchange_rate_date: null,
  exchange_rate_source: null,
  id: 'x1',
  entity_id: 'e1',
  category: '621',
  provider_name: 'Landlord SL',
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

describe('ExpensesData', () => {
  let data: ExpensesData;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    data = TestBed.inject(ExpensesData);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  describe('create', () => {
    it('sends a complete USD snapshot as strings without a euro base', async () => {
      const input: ExpenseInput = {
        category: '6297', provider_name: 'USD service', expense_date: '2026-11-16',
        currency: 'USD', original_amount: '1000.00', exchange_rate: '1.08475',
        exchange_rate_date: '2026-11-13', exchange_rate_source: 'manual',
      };
      // Compile-time contract: generated number|string inputs are narrowed to strings.
      // @ts-expect-error numeric money is not accepted by the app wrapper
      const numericAmount: ExpenseInput = { ...input, original_amount: 1000 };
      // @ts-expect-error numeric rates are not accepted by the app wrapper
      const numericRate: ExpenseInput = { ...input, exchange_rate: 1.08475 };
      expect(numericAmount).toBeDefined();
      expect(numericRate).toBeDefined();
      const created = data.create('e1', input);
      const request = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
      expect(request.request.body).toEqual(input);
      expect(request.request.body).not.toHaveProperty('base_amount');
      request.flush({ ...expense, ...input, base_amount: '921.87' }, { status: 201, statusText: 'Created' });
      expect((await created).exchange_rate).toBe('1.08475');
    });
    it('posts to the entity route with money and percentages as JSON strings', async () => {
      const input: ExpenseInput = {
        category: '621',
        provider_name: 'Landlord SL',
        expense_date: '2026-03-31',
        base_amount: '1234.50',
        iva_rate: '10',
        deductible_percentage: '50',
      };
      const created = data.create('e1', input);

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
      expect(req.request.body).toEqual(input);
      expect(typeof req.request.body.base_amount).toBe('string');
      expect(typeof req.request.body.iva_rate).toBe('string');
      expect(typeof req.request.body.deductible_percentage).toBe('string');
      // serialised exactly as strings, not numbers
      expect(JSON.stringify(req.request.body)).toContain('"base_amount":"1234.50"');

      req.flush(expense, { status: 201, statusText: 'Created' });
      expect(await created).toEqual(expense);
    });

    it('sends the asset details with the gasto in one request, money as strings', async () => {
      const input: ExpenseInput = {
        category: '6293',
        provider_name: 'PCComponentes',
        expense_date: '2026-03-10',
        base_amount: '1500.00',
        asset: { annual_amortization_amount: '300.00', amortization_method: 'monthly', acquisition_date: '2026-03-12' },
      };
      const created = data.create('e1', input);

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
      expect(req.request.body).toEqual(input);
      expect(typeof req.request.body.asset.annual_amortization_amount).toBe('string');
      expect(JSON.stringify(req.request.body)).toContain('"annual_amortization_amount":"300.00"');

      req.flush({ ...expense, asset_id: 'a1' }, { status: 201, statusText: 'Created' });
      expect((await created).asset_id).toBe('a1');
    });

    it('leaves out fields the backend defaults', async () => {
      const created = data.create('e1', {
        category: '625',
        provider_name: 'Mutua',
        expense_date: '2026-01-02',
        base_amount: '10',
      });
      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/expenses' });
      expect(Object.keys(req.request.body).sort()).toEqual(['base_amount', 'category', 'expense_date', 'provider_name']);
      req.flush(expense, { status: 201, statusText: 'Created' });
      await created;
    });

    it('rejects with the backend error', async () => {
      const created = data.create('e1', { category: '621', provider_name: 'x', expense_date: '2026-01-01', base_amount: '1' });
      backend.expectOne('/api/v1/entities/e1/expenses').flush({ detail: [] }, { status: 422, statusText: 'Unprocessable' });
      await expect(created).rejects.toMatchObject({ status: 422 });
    });
  });

  describe('update', () => {
    it('patches the expense under its entity with money as a string', async () => {
      const updated = data.update('e1', 'x1', { base_amount: '99.90' });
      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/expenses/x1' });
      expect(req.request.body).toEqual({ base_amount: '99.90' });
      expect(typeof req.request.body.base_amount).toBe('string');
      req.flush({ ...expense, base_amount: '99.90' });
      expect((await updated).base_amount).toBe('99.90');
    });
  });

  describe('remove', () => {
    it('deletes the expense under its entity', async () => {
      const removed = data.remove('e1', 'x1');
      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/e1/expenses/x1' }).flush(null, { status: 204, statusText: 'No Content' });
      await expect(removed).resolves.toBeUndefined();
    });
  });

  describe('item', () => {
    it('stays idle without an id or without an entity', () => {
      const id = signal<string | undefined>(undefined);
      const entityId = signal<string | undefined>('e1');
      const item = TestBed.runInInjectionContext(() => data.item(() => entityId(), () => id()));
      TestBed.tick();
      backend.expectNone(() => true);
      expect(item.status()).toBe('idle');

      id.set('x1');
      entityId.set(undefined);
      TestBed.tick();
      backend.expectNone(() => true);
      expect(item.status()).toBe('idle');
    });

    it('requests the row under its entity and reloads for another entity', async () => {
      const entityId = signal<string | undefined>('e1');
      const item = TestBed.runInInjectionContext(() => data.item(() => entityId(), () => 'x1'));
      TestBed.tick();

      backend.expectOne('/api/v1/entities/e1/expenses/x1').flush(expense);
      await new Promise((resolve) => setTimeout(resolve));
      expect(item.value()).toEqual(expense);

      entityId.set('e2');
      TestBed.tick();
      backend.expectOne('/api/v1/entities/e2/expenses/x1').flush({ ...expense, entity_id: 'e2' });
      await new Promise((resolve) => setTimeout(resolve));
      expect(item.value()?.entity_id).toBe('e2');
    });

    it.each([404, 422])('surfaces a %s as an error', async (status) => {
      const item = TestBed.runInInjectionContext(() => data.item(() => 'e1', () => 'nope'));
      TestBed.tick();
      backend.expectOne('/api/v1/entities/e1/expenses/nope').flush({ detail: 'x' }, { status, statusText: 'Failed' });
      await new Promise((resolve) => setTimeout(resolve));
      expect(item.status()).toBe('error');
      expect(item.error()).toMatchObject({ status });
    });
  });

  describe('list', () => {
    it('requests the selected entity and reloads for another', async () => {
      const entityId = signal<string | undefined>('e1');
      const list = TestBed.runInInjectionContext(() => data.list(() => entityId()));
      TestBed.tick();

      backend.expectOne('/api/v1/entities/e1/expenses').flush([expense]);
      await new Promise((resolve) => setTimeout(resolve));
      expect(list.value()).toEqual([expense]);

      entityId.set('e2');
      TestBed.tick();
      backend.expectOne('/api/v1/entities/e2/expenses').flush([]);
      await new Promise((resolve) => setTimeout(resolve));
      expect(list.value()).toEqual([]);
    });

    it('makes no request while there is no entity', () => {
      const list = TestBed.runInInjectionContext(() => data.list(() => undefined));
      TestBed.tick();
      backend.expectNone(() => true);
      expect(list.status()).toBe('idle');
    });

    it('ignores a slow response for an entity the user has already switched away from', async () => {
      const entityId = signal<string | undefined>('e1');
      const list = TestBed.runInInjectionContext(() => data.list(() => entityId()));
      TestBed.tick();
      const first = backend.expectOne('/api/v1/entities/e1/expenses');

      entityId.set('e2');
      TestBed.tick();
      backend.expectOne('/api/v1/entities/e2/expenses').flush([{ ...expense, id: 'new' }]);
      await new Promise((resolve) => setTimeout(resolve));

      // the e1 request was cancelled; a late reply must not replace e2's data
      expect(first.cancelled).toBe(true);
      expect(list.value()?.map((e) => e.id)).toEqual(['new']);
    });
  });
});
