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

  describe('update', () => {
    it('replaces the entity in the list and keeps it selected', async () => {
      const context = await load([A, B]);
      context.select('b');

      const saved = context.update('b', { name: 'Beta SL', nif: 'B9999999Z', phone: '600 000 000' });
      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/b' });
      expect(req.request.body).toEqual({ name: 'Beta SL', nif: 'B9999999Z', phone: '600 000 000' });
      const renamed = { ...B, name: 'Beta SL', nif: 'B9999999Z', phone: '600 000 000' };
      req.flush(renamed);
      await saved;
      await settle();

      expect(context.entities()).toEqual([A, renamed]);
      expect(context.selected()).toEqual(renamed);
      expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBe('b');
    });

    it("leaves the user's other entities as they were", async () => {
      const context = await load([A, B]);

      const saved = context.update('a', { name: 'Alpha 2' });
      backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a' }).flush({ ...A, name: 'Alpha 2' });
      await saved;
      await settle();

      expect(context.entities()[1]).toBe(B);
    });

    it('rejects with the backend error and changes nothing when the save fails', async () => {
      const context = await load([A]);

      const saved = context.update('a', { name: '' });
      backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/a' }).flush({ detail: [] }, { status: 422, statusText: 'Unprocessable' });

      await expect(saved).rejects.toMatchObject({ status: 422 });
      expect(context.entities()).toEqual([A]);
    });
  });

  describe('delete', () => {
    it('removes the entity, offers the remaining one and selects it', async () => {
      const context = await load([A, B]);
      context.select('a');

      const deleted = context.delete('a');
      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a' }).flush(null, { status: 204, statusText: 'No Content' });
      await deleted;
      await settle();

      expect(context.entities()).toEqual([B]);
      expect(context.selected()).toEqual(B);
      expect(context.state()).toBe('ready');
      expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBeNull();
    });

    it('keeps the selection when another entity is deleted', async () => {
      const context = await load([A, B]);
      context.select('b');

      const deleted = context.delete('a');
      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a' }).flush(null, { status: 204, statusText: 'No Content' });
      await deleted;
      await settle();

      expect(context.selected()).toEqual(B);
      expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBe('b');
    });

    it('reaches the empty state after the last entity is deleted', async () => {
      const context = await load([A]);
      context.select('a');

      const deleted = context.delete('a');
      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a' }).flush(null, { status: 204, statusText: 'No Content' });
      await deleted;
      await settle();

      expect(context.state()).toBe('empty');
      expect(context.entities()).toEqual([]);
      expect(context.selected()).toBeUndefined();
      expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBeNull();
    });

    it('does not remember the deleted entity after a reload', async () => {
      const context = await load([A, B]);
      context.select('a');
      const deleted = context.delete('a');
      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a' }).flush(null, { status: 204, statusText: 'No Content' });
      await deleted;
      await settle();

      // A new page load: a fresh context, reading what was left in localStorage.
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
      backend = TestBed.inject(HttpTestingController);
      TestBed.inject(TokenStore).set('tok');
      const reloaded = await load([B]);

      expect(reloaded.entities()).toEqual([B]);
      expect(reloaded.selected()).toEqual(B);
    });

    it('keeps the entity and rejects with the backend error when the deletion fails', async () => {
      const context = await load([A, B]);

      const deleted = context.delete('a');
      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a' }).flush({ detail: 'x' }, { status: 500, statusText: 'Server Error' });

      await expect(deleted).rejects.toMatchObject({ status: 500 });
      expect(context.entities()).toEqual([A, B]);
    });
  });

  describe('summary', () => {
    it('asks the backend each time and returns the counts', async () => {
      const context = await load([A]);

      const first = context.summary('a');
      backend.expectOne({ method: 'GET', url: '/api/v1/entities/a/summary' }).flush({ income_count: 3, expense_count: 2, asset_count: 1, contact_count: 4 });
      expect(await first).toEqual({ income_count: 3, expense_count: 2, asset_count: 1, contact_count: 4 });

      const second = context.summary('a');
      backend.expectOne({ method: 'GET', url: '/api/v1/entities/a/summary' }).flush({ income_count: 4, expense_count: 2, asset_count: 1, contact_count: 4 });
      expect((await second).income_count).toBe(4);
    });
  });
});
