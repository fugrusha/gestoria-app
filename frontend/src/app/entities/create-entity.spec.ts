import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { LegalEntity } from '../core/entity-context';
import { CreateEntity } from './create-entity';
import { LOCALE_KEY } from '../core/storage-keys';

@Component({ template: 'home' })
class Home {}

const tick = () => new Promise((resolve) => setTimeout(resolve));

function type(root: HTMLElement, label: string, value: string): void {
  const field = [...root.querySelectorAll('mat-form-field')].find((f) => f.textContent?.includes(label));
  const input = field!.querySelector('input')!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

function submitForm(root: HTMLElement): void {
  root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
}

const created: LegalEntity = {
  id: 'c',
  name: 'Gamma',
  nif: 'Y7654321M',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
};

describe('CreateEntity', () => {
  let fixture: ComponentFixture<CreateEntity>;
  let root: HTMLElement;
  let backend: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '', component: Home }, { path: 'entities/new', component: CreateEntity }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    await TestBed.inject(Router).navigateByUrl('/entities/new');
    fixture = TestBed.createComponent(CreateEntity);
    root = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => backend.verify());

  it('requires a name and a NIF and sends nothing otherwise', async () => {
    submitForm(root);
    await fixture.whenStable();

    expect(root.textContent).toContain('Name is required');
    expect(root.textContent).toContain('NIF is required');
    backend.expectNone('/api/v1/entities');
  });

  it('sends only the filled-in fields so the backend supplies the regime defaults', async () => {
    type(root, 'Name', '  Gamma SL ');
    type(root, 'NIF', 'Y7654321M');
    submitForm(root);
    await tick();

    const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities' });
    expect(req.request.body).toEqual({ name: 'Gamma SL', nif: 'Y7654321M' });
    req.flush(created, { status: 201, statusText: 'Created' });
    await tick();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('includes the optional CNAE and IAE codes when given', async () => {
    type(root, 'Name', 'Gamma');
    type(root, 'NIF', 'Y7654321M');
    type(root, 'CNAE', '6210');
    type(root, 'IAE', '834');
    submitForm(root);
    await tick();

    const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities' });
    expect(req.request.body).toEqual({ name: 'Gamma', nif: 'Y7654321M', cnae_code: '6210', iae_epigrafe: '834' });
    req.flush(created, { status: 201, statusText: 'Created' });
    await tick();
  });

  it('keeps the form open and shows the rejection when the backend refuses the data', async () => {
    type(root, 'Name', 'Gamma');
    type(root, 'NIF', 'bad');
    submitForm(root);
    await tick();

    backend
      .expectOne({ method: 'POST', url: '/api/v1/entities' })
      .flush({ detail: [{ loc: ['body', 'nif'], msg: 'Invalid NIF' }] }, { status: 422, statusText: 'Unprocessable' });
    await tick();
    await fixture.whenStable();

    expect(root.querySelector('[role=alert]')?.textContent).toContain('nif: Invalid NIF');
    expect(TestBed.inject(Router).url).toBe('/entities/new');
    expect(root.querySelector('form')).not.toBeNull();
  });

  it('words the heading for the first entity differently from adding another', async () => {
    expect(root.textContent).toContain('New legal entity');
    fixture.componentRef.setInput('first', true);
    await fixture.whenStable();
    expect(root.textContent).toContain('Create your first legal entity');
  });
});
