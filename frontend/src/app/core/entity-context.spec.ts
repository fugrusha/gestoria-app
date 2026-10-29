import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EntityContext, LegalEntity } from './entity-context';
import { SELECTED_ENTITY_KEY } from './storage-keys';
import { TokenStore } from './token-store';

const entity = (id: string, name: string): LegalEntity => ({
  id,
  name,
  nif: 'X1234567L',
  owner_id: 'u1',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});
const A = entity('a', 'Alpha');
const B = entity('b', 'Beta');

/** httpResource resolves a microtask after flush(), and effects run on the next tick. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('EntityContext', () => {
  let backend: HttpTestingController;

  /** Creates the service the way a fresh page load does, then answers /entities. */
  async function load(list: LegalEntity[]): Promise<EntityContext> {
    const context = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush(list);
    await settle();
    return context;
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(TokenStore).set('tok');
  });

  afterEach(() => backend.verify());

  it('selects the first entity when nothing is remembered', async () => {
    const context = await load([A, B]);
    expect(context.state()).toBe('ready');
    expect(context.entities()).toEqual([A, B]);
    expect(context.selected()).toEqual(A);
  });

  it('keeps the remembered selection after a reload', async () => {
    localStorage.setItem(SELECTED_ENTITY_KEY, 'b');
    const context = await load([A, B]);
    expect(context.selected()).toEqual(B);
  });

  it('remembers a selection made with select()', async () => {
    const context = await load([A, B]);
    context.select('b');
    expect(context.selected()).toEqual(B);
    expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBe('b');
  });

  it('ignores an attempt to select an entity that is not in the list', async () => {
    const context = await load([A, B]);
    context.select('someone-elses');
    expect(context.selected()).toEqual(A);
    expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBeNull();
  });

  it('drops a remembered id that no longer exists and falls back to an available entity', async () => {
    localStorage.setItem(SELECTED_ENTITY_KEY, 'deleted');
    const context = await load([A, B]);
    expect(context.selected()).toEqual(A);
    expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBeNull();
  });

  it("does not honour another account's remembered entity", async () => {
    localStorage.setItem(SELECTED_ENTITY_KEY, 'entity-of-previous-account');
    const context = await load([B]);
    expect(context.selected()).toEqual(B);
    expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBeNull();
  });

  it('reports an empty state when the user has no entity', async () => {
    localStorage.setItem(SELECTED_ENTITY_KEY, 'stale');
    const context = await load([]);
    expect(context.state()).toBe('empty');
    expect(context.selected()).toBeUndefined();
    expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBeNull();
  });

  it('is loading until the list arrives and signals an error when it fails', async () => {
    const context = TestBed.inject(EntityContext);
    TestBed.tick();
    expect(context.state()).toBe('loading');
    backend.expectOne('/api/v1/entities').flush({}, { status: 500, statusText: 'Server Error' });
    await settle();
    expect(context.state()).toBe('error');
    expect(context.entities()).toEqual([]);
  });

  it('forgets the selection and entities when the session ends', async () => {
    const context = await load([A, B]);
    context.select('b');

    TestBed.inject(TokenStore).clear();
    TestBed.tick();

    expect(context.state()).toBe('signed-out');
    expect(context.entities()).toEqual([]);
    expect(context.selected()).toBeUndefined();
    expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBeNull();
  });

  it('creates an entity, adds it to the list and selects it', async () => {
    const context = await load([]);
    const created = context.create({ name: 'Gamma', nif: 'Y7654321M' });

    const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities' });
    expect(req.request.body).toEqual({ name: 'Gamma', nif: 'Y7654321M' });
    const gamma = entity('c', 'Gamma');
    req.flush(gamma, { status: 201, statusText: 'Created' });
    await created;
    await settle();

    expect(context.state()).toBe('ready');
    expect(context.entities()).toEqual([gamma]);
    expect(context.selected()).toEqual(gamma);
    expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBe('c');
  });

  it('keeps existing entities and selects the new one when adding a second', async () => {
    const context = await load([A]);
    const created = context.create({ name: 'Beta', nif: 'B1' });
    backend.expectOne({ method: 'POST', url: '/api/v1/entities' }).flush(B, { status: 201, statusText: 'Created' });
    await created;
    await settle();

    expect(context.entities()).toEqual([A, B]);
    expect(context.selected()).toEqual(B);
  });

  it('rejects with the backend error and changes nothing when creation fails', async () => {
    const context = await load([A]);
    const created = context.create({ name: '', nif: '' });
    backend.expectOne({ method: 'POST', url: '/api/v1/entities' }).flush({ detail: [] }, { status: 422, statusText: 'Unprocessable' });

    await expect(created).rejects.toMatchObject({ status: 422 });
    expect(context.entities()).toEqual([A]);
    expect(context.selected()).toEqual(A);
  });
});
