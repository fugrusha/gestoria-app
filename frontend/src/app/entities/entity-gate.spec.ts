import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LegalEntity } from '../core/entity-context';
import { TokenStore } from '../core/token-store';
import { EntityGate } from './entity-gate';
import { LOCALE_KEY } from '../core/storage-keys';

const alpha: LegalEntity = {
  id: 'a',
  name: 'Alpha',
  nif: 'X1',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
};

/** Stands in for an entity-scoped screen: it fetches its data as soon as it exists. */
@Component({ selector: 'app-probe', template: '<p class="probe">entity screen</p>' })
class Probe {
  constructor() {
    inject(HttpClient).get('/api/v1/entities/a/expenses').subscribe();
  }
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('EntityGate', () => {
  let backend: HttpTestingController;
  let root: HTMLElement;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '', component: EntityGate, children: [{ path: '', component: Probe }] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(TokenStore).set('tok');
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');
    root = harness.fixture.nativeElement;
    await settle();
  });

  afterEach(() => backend.verify());

  it('shows a spinner and issues no entity-scoped request while the list is loading', async () => {
    expect(root.querySelector('mat-spinner')).not.toBeNull();
    expect(root.querySelector('.probe')).toBeNull();
    expect(root.querySelector('app-create-entity')).toBeNull();
    backend.expectNone('/api/v1/entities/a/expenses');
    backend.expectOne('/api/v1/entities').flush([alpha]);
    await settle();
    backend.expectOne('/api/v1/entities/a/expenses').flush([]);
  });

  it('renders the entity screen once a non-empty list has loaded', async () => {
    backend.expectOne('/api/v1/entities').flush([alpha]);
    await settle();

    expect(root.querySelector('.probe')).not.toBeNull();
    expect(root.querySelector('mat-spinner')).toBeNull();
    backend.expectOne('/api/v1/entities/a/expenses').flush([]);
  });

  it('asks for a first entity only after a successful empty response, and never opens the entity screen', async () => {
    expect(root.querySelector('app-create-entity')).toBeNull();

    backend.expectOne('/api/v1/entities').flush([]);
    await settle();

    expect(root.querySelector('app-create-entity')).not.toBeNull();
    expect(root.textContent).toContain('Create your first legal entity');
    expect(root.querySelector('.probe')).toBeNull();
    backend.expectNone('/api/v1/entities/a/expenses');
  });

  it('shows an error with retry, not the create form, when the list fails to load', async () => {
    backend.expectOne('/api/v1/entities').flush({}, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be loaded');
    expect(root.querySelector('app-create-entity')).toBeNull();
    expect(root.querySelector('.probe')).toBeNull();

    root.querySelector<HTMLButtonElement>('button')!.click();
    await settle();
    backend.expectOne('/api/v1/entities').flush([alpha]);
    await settle();
    expect(root.querySelector('.probe')).not.toBeNull();
    backend.expectOne('/api/v1/entities/a/expenses').flush([]);
  });
});
