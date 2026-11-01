import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Asset, AssetInput, AssetsData } from './assets-data';

const asset: Asset = {
  id: 'a1',
  entity_id: 'e1',
  description: 'MacBook Pro',
  acquisition_date: '2026-01-15',
  acquisition_cost: '2400.00',
  annual_amortization_amount: '300.00',
  amortization_method: 'monthly',
  expense_id: null,
};

describe('AssetsData', () => {
  let data: AssetsData;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    data = TestBed.inject(AssetsData);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('posts to the entity route with money as JSON strings and the chosen method', async () => {
    const input: AssetInput = {
      description: 'MacBook Pro',
      acquisition_date: '2026-01-15',
      acquisition_cost: '1200.00',
      annual_amortization_amount: '300.5',
      amortization_method: 'quarterly',
    };
    const created = data.create('e1', input);

    const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/assets' });
    expect(req.request.body).toEqual(input);
    expect(typeof req.request.body.acquisition_cost).toBe('string');
    expect(typeof req.request.body.annual_amortization_amount).toBe('string');
    expect(JSON.stringify(req.request.body)).toContain('"acquisition_cost":"1200.00"');
    expect(JSON.stringify(req.request.body)).toContain('"annual_amortization_amount":"300.5"');
    expect(JSON.stringify(req.request.body)).toContain('"amortization_method":"quarterly"');

    req.flush(asset, { status: 201, statusText: 'Created' });
    expect(await created).toEqual(asset);
  });

  it('patches the asset under its entity', async () => {
    const updated = data.update('e1', 'a1', { annual_amortization_amount: '250.00', amortization_method: 'full_year' });
    const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/assets/a1' });
    expect(req.request.body).toEqual({ annual_amortization_amount: '250.00', amortization_method: 'full_year' });
    expect(typeof req.request.body.annual_amortization_amount).toBe('string');
    req.flush({ ...asset, annual_amortization_amount: '250.00', amortization_method: 'full_year' });
    expect((await updated).amortization_method).toBe('full_year');
  });

  it('patches a linked asset without its cost, which follows the gasto', async () => {
    const linked: Asset = { ...asset, expense_id: 'x1', acquisition_cost: '1500.00' };
    const updated = data.update('e1', 'a1', { annual_amortization_amount: '250.00' });
    const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/assets/a1' });
    expect(Object.keys(req.request.body)).toEqual(['annual_amortization_amount']);
    req.flush({ ...linked, annual_amortization_amount: '250.00' });
    expect((await updated).expense_id).toBe('x1');
  });

  it('deletes the asset under its entity', async () => {
    const removed = data.remove('e1', 'a1');
    backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/e1/assets/a1' }).flush(null, { status: 204, statusText: 'No Content' });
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
    backend.expectOne('/api/v1/entities/e1/assets').flush([asset]);
    await new Promise((resolve) => setTimeout(resolve));

    expect(list.value()).toEqual([asset]);
  });
});
