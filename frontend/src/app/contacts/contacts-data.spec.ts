import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Contact, ContactInput, ContactsData } from './contacts-data';

const contact: Contact = {
  id: 'c1',
  entity_id: 'e1',
  name: 'Acme GmbH',
  tax_id: 'DE123456789',
  country: 'DE',
  default_iva_rate: '0.00',
  default_operation_type: 'non_subject',
  default_irpf_rate: '0.00',
  income_count: 3,
  expense_count: 2,
};

describe('ContactsData', () => {
  let data: ContactsData;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    data = TestBed.inject(ContactsData);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('posts to the entity route with the default percentages as JSON strings', async () => {
    const input: ContactInput = {
      name: 'Acme GmbH',
      country: 'DE',
      default_iva_rate: '0',
      default_irpf_rate: '7.5',
      default_deductible_percentage: '50',
    };
    const created = data.create('e1', input);

    const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/contacts' });
    expect(req.request.body).toEqual(input);
    expect(typeof req.request.body.default_iva_rate).toBe('string');
    expect(JSON.stringify(req.request.body)).toContain('"default_irpf_rate":"7.5"');
    expect(JSON.stringify(req.request.body)).toContain('"default_deductible_percentage":"50"');

    req.flush(contact, { status: 201, statusText: 'Created' });
    expect(await created).toEqual(contact);
  });

  it('sends only the name when nothing else is set', async () => {
    const created = data.create('e1', { name: 'Solo nombre' });
    const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/contacts' });
    expect(Object.keys(req.request.body)).toEqual(['name']);
    req.flush(contact, { status: 201, statusText: 'Created' });
    await created;
  });

  it('patches the contact under its entity, sending cleared fields as null', async () => {
    const updated = data.update('e1', 'c1', { name: 'Acme Holding', tax_id: null, default_iva_rate: null });
    const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/contacts/c1' });
    expect(req.request.body).toEqual({ name: 'Acme Holding', tax_id: null, default_iva_rate: null });
    req.flush({ ...contact, name: 'Acme Holding' });
    expect((await updated).name).toBe('Acme Holding');
  });

  it('deletes the contact under its entity', async () => {
    const removed = data.remove('e1', 'c1');
    backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/e1/contacts/c1' }).flush(null, { status: 204, statusText: 'No Content' });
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
    backend.expectOne('/api/v1/entities/e1/contacts').flush([contact]);
    await new Promise((resolve) => setTimeout(resolve));
    expect(list.value()).toEqual([contact]);
  });

  it('sends a multi-line address and null to clear it', async () => {
    const created = data.create('e1', { name: 'Acme GmbH', address: 'Hauptstraße 1\n10115 Berlin' });
    const post = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/contacts' });
    expect(post.request.body.address).toBe('Hauptstraße 1\n10115 Berlin');
    post.flush({ ...contact, address: 'Hauptstraße 1\n10115 Berlin' }, { status: 201, statusText: 'Created' });
    expect((await created).address).toBe('Hauptstraße 1\n10115 Berlin');

    const updated = data.update('e1', 'c1', { address: null });
    const patch = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/contacts/c1' });
    expect(patch.request.body).toEqual({ address: null });
    patch.flush(contact);
    await updated;
  });
});
