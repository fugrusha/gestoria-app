import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { authGuard } from './core/auth-guard';
import { TokenStore } from './core/token-store';

@Component({ template: 'page' })
class Page {}

const ENTITY = { id: 'a', name: 'Alpha', nif: 'X', owner_id: 'u', iva_regime: 'general', irpf_regime: 'estimacion_directa_simplificada' };

describe('App shell', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: 'login', component: Page },
          { path: 'gastos', component: Page, canActivate: [authGuard] },
          { path: 'ingresos', component: Page, canActivate: [authGuard] },
          { path: 'bienes', component: Page, canActivate: [authGuard] },
          { path: 'modelo-130', component: Page, canActivate: [authGuard] },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  /** Signs in and answers the entity list the toolbar's switcher requests, so the fixture can stabilise. */
  async function signedInApp() {
    TestBed.inject(TokenStore).set('tok');
    const fixture = TestBed.createComponent(App);
    TestBed.tick();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/entities').flush([ENTITY]);
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    return fixture;
  }

  it('should create the app', () => {
    expect(TestBed.createComponent(App).componentInstance).toBeTruthy();
  });

  it('renders a Material toolbar with the app name', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('mat-toolbar')?.textContent).toContain('Gestoria');
  });

  it('shows no navigation or sign-out while signed out', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const toolbar = (fixture.nativeElement as HTMLElement).querySelector('mat-toolbar')!;
    expect(toolbar.querySelector('nav')).toBeNull();
    expect(toolbar.textContent).not.toContain('Sign out');
  });

  it('links Gastos, Ingresos, Bienes and the Modelo screens and offers sign-out when signed in', async () => {
    const fixture = await signedInApp();

    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('nav a')].map((a) => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(links).toEqual([
      ['Gastos', '/gastos'],
      ['Ingresos', '/ingresos'],
      ['Bienes', '/bienes'],
      ['Modelo 130', '/modelo-130'],
      ['Modelo 303', '/modelo-303'],
      ['Modelo 390', '/modelo-390'],
    ]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sign out');
  });

  it('marks the link of the current screen', async () => {
    const fixture = await signedInApp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/modelo-130');
    await fixture.whenStable();

    const current = (fixture.nativeElement as HTMLElement).querySelector('nav a[aria-current=page]');
    expect(current?.textContent?.trim()).toBe('Modelo 130');
  });

  it('marks the Ingresos link when that screen is current', async () => {
    const fixture = await signedInApp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/ingresos');
    await fixture.whenStable();

    const current = (fixture.nativeElement as HTMLElement).querySelector('nav a[aria-current=page]');
    expect(current?.textContent?.trim()).toBe('Ingresos');
  });

  it('marks the Bienes link when that screen is current', async () => {
    const fixture = await signedInApp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/bienes');
    await fixture.whenStable();

    const current = (fixture.nativeElement as HTMLElement).querySelector('nav a[aria-current=page]');
    expect(current?.textContent?.trim()).toBe('Bienes');
  });

  it('keeps visitors without a session out of every screen', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/gastos');
    expect(TestBed.inject(Router).url).toBe('/login');
    await harness.navigateByUrl('/ingresos');
    expect(TestBed.inject(Router).url).toBe('/login');
    await harness.navigateByUrl('/bienes');
    expect(TestBed.inject(Router).url).toBe('/login');
    await harness.navigateByUrl('/modelo-130');
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
