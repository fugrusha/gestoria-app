import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BankAccount, BankAccountsData } from './bank-accounts-data';

const account: BankAccount = { id: 'b1', entity_id: 'e1', iban: 'ES9121000418450200051332', label: 'Principal' };

describe('BankAccountsData', () => {
  let data: BankAccountsData;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    data = TestBed.inject(BankAccountsData);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('posts to the entity route with the IBAN and label as typed', async () => {
    const created = data.create('e1', { iban: 'es91 2100 0418 4502 0005 1332', label: 'Principal' });

    const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/bank-accounts' });
    expect(req.request.body).toEqual({ iban: 'es91 2100 0418 4502 0005 1332', label: 'Principal' });
    req.flush(account, { status: 201, statusText: 'Created' });

    expect(await created).toEqual(account);
  });

  it('patches the account under its entity, sending a cleared label as null', async () => {
    const updated = data.update('e1', 'b1', { label: null });

    const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/bank-accounts/b1' });
    expect(req.request.body).toEqual({ label: null });
    req.flush({ ...account, label: null });

    expect((await updated).label).toBeNull();
  });

  it('deletes the account under its entity', async () => {
    const removed = data.remove('e1', 'b1');

    backend
      .expectOne({ method: 'DELETE', url: '/api/v1/entities/e1/bank-accounts/b1' })
      .flush(null, { status: 204, statusText: 'No Content' });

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
    backend.expectOne('/api/v1/entities/e1/bank-accounts').flush([account]);
    await new Promise((resolve) => setTimeout(resolve));

    expect(list.value()).toEqual([account]);
  });
});
