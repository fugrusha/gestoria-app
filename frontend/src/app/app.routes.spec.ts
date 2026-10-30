import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { authGuard } from './core/auth-guard';
import { AssetList } from './assets/asset-list';
import { IncomeList } from './incomes/income-list';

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

  it('serves the assets screen at /bienes behind the same gate', async () => {
    const gate = routes.find((route) => route.children)!;
    expect(gate.canActivate).toContain(authGuard);

    const bienes = gate.children!.find((route) => route.path === 'bienes')!;
    expect(await bienes.loadComponent!()).toBe(AssetList);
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
