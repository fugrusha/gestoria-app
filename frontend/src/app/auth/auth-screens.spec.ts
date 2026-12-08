import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { authInterceptor } from '../core/auth-interceptor';
import { I18n } from '../core/i18n';
import { TokenStore } from '../core/token-store';
import { Login } from './login';
import { LOCALE_KEY } from '../core/storage-keys';

@Component({ template: 'home' }) class Home {}
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('Google auth screen', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<Login>;
  let callback: ((response: { credential: string }) => void) | undefined;
  let rendered: boolean;
  let renderedLocales: string[];

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    callback = undefined;
    rendered = false;
    renderedLocales = [];
    window.google = { accounts: { id: {
      initialize: (options) => { callback = options.callback; },
      renderButton: (target, options) => {
        rendered = true;
        renderedLocales.push(options.locale);
        target.append(document.createElement('span'));
      },
    } } };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '', component: Home }, { path: 'login', component: Login }, { path: 'register', redirectTo: 'login' }]),
        provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { backend.verify(); delete window.google; });

  async function open(): Promise<HTMLElement> {
    await TestBed.inject(Router).navigateByUrl('/login');
    fixture = TestBed.createComponent(Login);
    const config = backend.expectOne('/api/v1/auth/config');
    expect(config.request.method).toBe('GET');
    config.flush({ google_client_id: 'test-client-id' });
    await fixture.whenStable();
    return fixture.nativeElement;
  }

  it('renders GIS, exchanges credential once, and redirects on success', async () => {
    const root = await open();
    expect(rendered).toBe(true);
    expect(renderedLocales).toEqual(['en']);
    expect(root.querySelector('input[type=password], input[type=email], form')).toBeNull();
    callback!({ credential: 'google-id-token' });
    const exchange = backend.expectOne('/api/v1/auth/google');
    expect(exchange.request.body).toEqual({ credential: 'google-id-token' });
    expect(exchange.request.headers.has('Authorization')).toBe(false);
    exchange.flush({ access_token: 'app-jwt', token_type: 'bearer' });
    await tick();
    expect(TestBed.inject(TokenStore).token()).toBe('app-jwt');
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('shows invalid identity in English and does not redirect or clear a rejected sign-in', async () => {
    const root = await open();
    callback!({ credential: 'bad' });
    backend.expectOne('/api/v1/auth/google').flush({}, { status: 401, statusText: 'Unauthorized' });
    await tick();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('invalid or expired');
    TestBed.inject(I18n).use('es');
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('no es válida o ha caducado');
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(TestBed.inject(TokenStore).token()).toBeUndefined();
  });

  it('shows approval denial in Spanish', async () => {
    const root = await open();
    TestBed.inject(I18n).use('es');
    callback!({ credential: 'denied' });
    backend.expectOne('/api/v1/auth/google').flush({}, { status: 403, statusText: 'Forbidden' });
    await tick();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('no tiene acceso');
    expect(TestBed.inject(TokenStore).token()).toBeUndefined();
  });

  it('creates a Spanish-language session on successful Google sign-in', async () => {
    const root = await open();
    TestBed.inject(I18n).use('es');
    fixture.detectChanges();
    expect(root.textContent).toContain('Iniciar sesión');
    expect(renderedLocales).toEqual(['en', 'es']);
    callback!({ credential: 'google-id-token' });
    backend.expectOne('/api/v1/auth/google').flush({ access_token: 'jwt-es', token_type: 'bearer' });
    await tick();
    expect(TestBed.inject(TokenStore).token()).toBe('jwt-es');
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('shows the access-denied message in English', async () => {
    const root = await open();
    callback!({ credential: 'unapproved' });
    backend.expectOne('/api/v1/auth/google').flush({}, { status: 403, statusText: 'Forbidden' });
    await tick();
    fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('does not have access');
    expect(TestBed.inject(TokenStore).token()).toBeUndefined();
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('rerenders the GIS button in the newly selected locale while login is mounted', async () => {
    const root = await open();
    expect(renderedLocales).toEqual(['en']);
    TestBed.inject(I18n).use('es');
    await fixture.whenStable();
    expect(renderedLocales).toEqual(['en', 'es']);
    expect(root.querySelectorAll('.google-button span')).toHaveLength(1);
    TestBed.inject(I18n).use('en');
    await fixture.whenStable();
    expect(renderedLocales).toEqual(['en', 'es', 'en']);
    expect(root.querySelectorAll('.google-button span')).toHaveLength(1);
  });

  it('can retry config failure and remains ready if the visitor dismisses GIS', async () => {
    await TestBed.inject(Router).navigateByUrl('/login');
    fixture = TestBed.createComponent(Login);
    backend.expectOne('/api/v1/auth/config').flush({}, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('could not be loaded');
    fixture.nativeElement.querySelector('button').click();
    backend.expectOne('/api/v1/auth/config').flush({ google_client_id: 'test-client-id' });
    await fixture.whenStable();
    expect(rendered).toBe(true);
    // The rendered-button API has no cancellation event. Simulate dismissal by
    // withholding the credential callback: no exchange occurs and retry remains possible.
    await tick();
    backend.expectNone('/api/v1/auth/google');
    expect(TestBed.inject(TokenStore).token()).toBeUndefined();
    expect(fixture.nativeElement.querySelector('.google-button span')).not.toBeNull();
  });

  it('does not exchange a repeated callback after a successful sign-in', async () => {
    await open();
    callback!({ credential: 'success-token' });
    backend.expectOne('/api/v1/auth/google').flush({ access_token: 'app-jwt', token_type: 'bearer' });
    await tick();
    callback!({ credential: 'success-token' });
    backend.expectNone('/api/v1/auth/google');
    expect(TestBed.inject(TokenStore).token()).toBe('app-jwt');
  });

  it('can retry a failed GIS script load without contacting Google in tests', async () => {
    delete window.google;
    await TestBed.inject(Router).navigateByUrl('/login');
    fixture = TestBed.createComponent(Login);
    backend.expectOne('/api/v1/auth/config').flush({ google_client_id: 'test-client-id' });
    await tick();
    const first = document.querySelector<HTMLScriptElement>('script[data-google-identity]')!;
    first.dispatchEvent(new Event('error'));
    await tick();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('could not be loaded');

    fixture.nativeElement.querySelector('button').click();
    backend.expectOne('/api/v1/auth/config').flush({ google_client_id: 'test-client-id' });
    await tick();
    const retryScript = document.querySelector<HTMLScriptElement>('script[data-google-identity]')!;
    expect(retryScript).not.toBe(first);
    window.google = { accounts: { id: {
      initialize: (options) => { callback = options.callback; },
      renderButton: (target, options) => {
        rendered = true;
        renderedLocales.push(options.locale);
        target.append(document.createElement('span'));
      },
    } } };
    retryScript.dispatchEvent(new Event('load'));
    await tick();
    fixture.detectChanges();
    expect(rendered).toBe(true);
  });

  it('ignores a GIS callback arriving after the screen is destroyed', async () => {
    await open();
    const lateCallback = callback!;
    fixture.destroy();
    lateCallback({ credential: 'late-token' });
    backend.expectNone('/api/v1/auth/google');
    expect(TestBed.inject(TokenStore).token()).toBeUndefined();
  });

  it('exchanges concurrent duplicate GIS callbacks only once', async () => {
    await open();
    callback!({ credential: 'same-token' });
    callback!({ credential: 'same-token' });
    const exchanges = backend.match('/api/v1/auth/google');
    expect(exchanges).toHaveLength(1);
    exchanges[0].flush({}, { status: 403, statusText: 'Forbidden' });
    await tick();
    expect(TestBed.inject(TokenStore).token()).toBeUndefined();
  });

  it('retries GIS initialization without accumulating rendered button markup', async () => {
    const root = await open();
    callback!({ credential: 'expired-token' });
    backend.expectOne('/api/v1/auth/google').flush({}, { status: 401, statusText: 'Unauthorized' });
    await tick();
    fixture.detectChanges();
    root.querySelector('button')!.click();
    backend.expectOne('/api/v1/auth/config').flush({ google_client_id: 'test-client-id' });
    await fixture.whenStable();
    expect(root.querySelectorAll('.google-button span')).toHaveLength(1);
  });

  it('redirects the former registration address to login', async () => {
    await TestBed.inject(Router).navigateByUrl('/register');
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
