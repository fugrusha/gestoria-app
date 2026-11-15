import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { authGuard } from './core/auth-guard';
import { AssetList } from './assets/asset-list';
import { ContactList } from './contacts/contact-list';
import { IncomeList } from './incomes/income-list';
import { LibroRegistroImportView } from './libro-registro/libro-registro-import-view';
import { LibroRegistroView } from './libro-registro/libro-registro-view';
import { Modelo303View } from './reports/modelo-303-view';
import { Modelo349View } from './reports/modelo-349-view';
import { Modelo390View } from './reports/modelo-390-view';

describe('app routes', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()] });
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('serves the incomes screen at /ingresos behind the same gate as gastos', async () => {
    const gate = routes.find((route) => route.children)!;
    expect(gate.canActivate).toContain(authGuard);

    const ingresos = gate.children!.find((route) => route.path === 'ingresos')!;
    expect(await ingresos.loadComponent!()).toBe(IncomeList);
  });

  it('serves the contacts screen at /contactos behind the same gate', async () => {
    const gate = routes.find((route) => route.children)!;
    expect(gate.canActivate).toContain(authGuard);

    const contactos = gate.children!.find((route) => route.path === 'contactos')!;
    expect(await contactos.loadComponent!()).toBe(ContactList);
  });

  it('serves the assets screen at /bienes behind the same gate', async () => {
    const gate = routes.find((route) => route.children)!;
    expect(gate.canActivate).toContain(authGuard);

    const bienes = gate.children!.find((route) => route.path === 'bienes')!;
    expect(await bienes.loadComponent!()).toBe(AssetList);
  });

  it('serves the Modelo 303 and Modelo 390 screens behind the same gate as the other entity screens', async () => {
    const gate = routes.find((route) => route.children)!;
    expect(gate.canActivate).toContain(authGuard);
    expect(gate.loadComponent).toBeDefined();

    const modelo303 = gate.children!.find((route) => route.path === 'modelo-303')!;
    expect(await modelo303.loadComponent!()).toBe(Modelo303View);
    const modelo390 = gate.children!.find((route) => route.path === 'modelo-390')!;
    expect(await modelo390.loadComponent!()).toBe(Modelo390View);
  });

  it('serves the Modelo 349 screen behind the same gate as the other entity screens', async () => {
    const gate = routes.find((route) => route.children)!;
    expect(gate.canActivate).toContain(authGuard);
    expect(gate.loadComponent).toBeDefined();

    const modelo349 = gate.children!.find((route) => route.path === 'modelo-349')!;
    expect(await modelo349.loadComponent!()).toBe(Modelo349View);
  });

  it('serves the Libro registro screen behind the same gate as the other entity screens', async () => {
    const gate = routes.find((route) => route.children)!;
    expect(gate.canActivate).toContain(authGuard);
    expect(gate.loadComponent).toBeDefined();

    const libro = gate.children!.find((route) => route.path === 'libro-registro')!;
    expect(await libro.loadComponent!()).toBe(LibroRegistroView);

    const importer = gate.children!.find((route) => route.path === 'importar')!;
    expect(await importer.loadComponent!()).toBe(LibroRegistroImportView);
  });

  it.each(['/contactos', '/libro-registro', '/importar', '/modelo-303', '/modelo-349', '/modelo-390'])('sends a visitor without a session who opens %s to sign-in', async (url) => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('sends a visitor without a session who opens /ingresos to sign-in', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/ingresos');
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('sends a visitor without a session who opens /bienes to sign-in', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/bienes');
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
