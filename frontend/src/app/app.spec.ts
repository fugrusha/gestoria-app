import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { authGuard } from './core/auth-guard';
import { TokenStore } from './core/token-store';
import { LOCALE_KEY } from './core/storage-keys';

@Component({ template: 'page' })
class Page {}

const ENTITY = { id: 'a', name: 'Alpha', nif: 'X', owner_id: 'u', iva_regime: 'general', irpf_regime: 'estimacion_directa_simplificada' };

describe('App shell', () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          { path: 'login', component: Page },
          { path: 'gastos', component: Page, canActivate: [authGuard] },
          { path: 'ingresos', component: Page, canActivate: [authGuard] },
          { path: 'ingresos/nuevo', component: Page, canActivate: [authGuard] },
          { path: 'ingresos/:id', component: Page, canActivate: [authGuard] },
          { path: 'gastos/nuevo', component: Page, canActivate: [authGuard] },
          { path: 'gastos/:id', component: Page, canActivate: [authGuard] },
          { path: 'bienes', component: Page, canActivate: [authGuard] },
          { path: 'cuentas', component: Page, canActivate: [authGuard] },
          { path: 'modelo-130', component: Page, canActivate: [authGuard] },
          { path: 'modelo-349', component: Page, canActivate: [authGuard] },
          { path: 'libro-registro', component: Page, canActivate: [authGuard] },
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

  /** A nav link's visible text, without its icon's ligature. */
  const label = (link: Element | null) => link?.querySelector('.nav-label')?.textContent?.trim();

  it('should create the app', () => {
    expect(TestBed.createComponent(App).componentInstance).toBeTruthy();
  });

  it('renders a Material toolbar with the app name', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('mat-toolbar')?.textContent).toContain('Gestorito');
  });

  it('shows no navigation or sign-out while signed out', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const toolbar = (fixture.nativeElement as HTMLElement).querySelector('mat-toolbar')!;
    expect(toolbar.querySelector('nav')).toBeNull();
    expect(toolbar.textContent).not.toContain('Sign out');
  });

  it('links Gastos, Ingresos, Bienes, Contactos, Cuentas bancarias, the Modelo screens and the Libro registro and offers sign-out when signed in', async () => {
    const fixture = await signedInApp();

    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('nav a')].map((a) => [label(a), a.getAttribute('href')]);
    expect(links).toEqual([
      ['Expenses', '/gastos'],
      ['Income', '/ingresos'],
      ['Investment assets', '/bienes'],
      ['Contacts', '/contactos'],
      ['Bank accounts', '/cuentas'],
      ['Modelo 130', '/modelo-130'],
      ['Modelo 303', '/modelo-303'],
      ['Modelo 390', '/modelo-390'],
      ['Modelo 349', '/modelo-349'],
      ['Libro registro', '/libro-registro'],
      ['Import libro registro', '/importar'],
    ]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sign out');
  });

  it('marks the link of the current screen', async () => {
    const fixture = await signedInApp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/modelo-130');
    await fixture.whenStable();

    const current = (fixture.nativeElement as HTMLElement).querySelector('nav a[aria-current=page]');
    expect(label(current)).toBe('Modelo 130');
  });

  it('marks the Libro registro link when that screen is current', async () => {
    const fixture = await signedInApp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/libro-registro');
    await fixture.whenStable();

    const current = (fixture.nativeElement as HTMLElement).querySelector('nav a[aria-current=page]');
    expect(label(current)).toBe('Libro registro');
  });

  it('marks the Bank accounts link when that screen is current', async () => {
    const fixture = await signedInApp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/cuentas');
    await fixture.whenStable();

    const current = (fixture.nativeElement as HTMLElement).querySelectorAll('nav a[aria-current=page]');
    expect([...current].map(label)).toEqual(['Bank accounts']);
  });

  it('marks the Modelo 349 link when that screen is current', async () => {
    const fixture = await signedInApp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/modelo-349');
    await fixture.whenStable();

    const current = (fixture.nativeElement as HTMLElement).querySelector('nav a[aria-current=page]');
    expect(label(current)).toBe('Modelo 349');
  });

  it.each([
    ['/ingresos/nuevo', 'Income'],
    ['/ingresos/i1', 'Income'],
    ['/gastos/nuevo', 'Expenses'],
    ['/gastos/x1', 'Expenses'],
  ])('keeps the ledger link marked on its form page %s', async (url, expected) => {
    const fixture = await signedInApp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await fixture.whenStable();

    const current = (fixture.nativeElement as HTMLElement).querySelectorAll('nav a[aria-current=page]');
    expect([...current].map(label)).toEqual([expected]);
  });

  /** Each nav heading with the hrefs of the list that follows it. */
  const groups = (root: HTMLElement) =>
    [...root.querySelectorAll('nav .nav-heading')].map((heading) => [
      heading.textContent?.trim(),
      [...heading.nextElementSibling!.querySelectorAll('a')].map((a) => a.getAttribute('href')),
    ]);

  it('groups the Modelo links by tax, one heading each, with no Modelos AEAT umbrella', async () => {
    localStorage.removeItem(LOCALE_KEY);
    const fixture = await signedInApp();

    expect(groups(fixture.nativeElement as HTMLElement)).toEqual([
      ['Libros', ['/gastos', '/ingresos', '/bienes', '/contactos', '/cuentas']],
      ['IRPF', ['/modelo-130']],
      ['IVA', ['/modelo-303', '/modelo-390']],
      ['Operaciones intracomunitarias', ['/modelo-349']],
      ['Exportar', ['/libro-registro', '/importar']],
    ]);
    expect((fixture.nativeElement as HTMLElement).querySelector('nav')!.textContent).not.toContain('Modelos AEAT');
  });

  it('names the intra-EU group in English', async () => {
    const fixture = await signedInApp();

    expect(groups(fixture.nativeElement as HTMLElement).map(([heading]) => heading)).toEqual([
      'Books',
      'IRPF',
      'IVA',
      'Intra-EU operations',
      'Export',
    ]);
  });

  it('marks the Ingresos link when that screen is current', async () => {
    const fixture = await signedInApp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/ingresos');
    await fixture.whenStable();

    const current = (fixture.nativeElement as HTMLElement).querySelector('nav a[aria-current=page]');
    expect(label(current)).toBe('Income');
  });

  it('marks the Bienes link when that screen is current', async () => {
    const fixture = await signedInApp();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/bienes');
    await fixture.whenStable();

    const current = (fixture.nativeElement as HTMLElement).querySelector('nav a[aria-current=page]');
    expect(label(current)).toBe('Investment assets');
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
    await harness.navigateByUrl('/modelo-349');
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('speaks Spanish by default and switches language from the shell', async () => {
    localStorage.removeItem(LOCALE_KEY);
    const fixture = await signedInApp();
    const root = fixture.nativeElement as HTMLElement;
    expect([...root.querySelectorAll('nav .nav-label')].map((el) => el.textContent?.trim()).slice(0, 4)).toEqual([
      'Gastos',
      'Ingresos',
      'Bienes de inversión',
      'Contactos',
    ]);
    expect([...root.querySelectorAll('nav .nav-label')].map((el) => el.textContent?.trim())[4]).toBe('Cuentas bancarias');
    expect(document.documentElement.lang).toBe('es');

    root.querySelector<HTMLButtonElement>('app-language-switcher button')!.click();
    await fixture.whenStable();
    [...document.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')].find((item) => item.lang === 'en')!.click();
    await fixture.whenStable();

    expect(root.querySelector('nav .nav-label')?.textContent?.trim()).toBe('Expenses');
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem(LOCALE_KEY)).toBe('en');
  });

  it('shows the selected entity with its NIF', async () => {
    const fixture = await signedInApp();
    const switcher = (fixture.nativeElement as HTMLElement).querySelector('app-entity-switcher button')!;
    expect(switcher.textContent).toContain('Alpha');
    expect(switcher.querySelector('.nif')?.textContent).toBe('X');
    expect(switcher.getAttribute('aria-label')).toBe('Active entity: Alpha, NIF X. Switch entity');
  });
});
