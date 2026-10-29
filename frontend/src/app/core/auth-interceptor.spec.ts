import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { authInterceptor } from './auth-interceptor';
import { TokenStore } from './token-store';

@Component({ template: '' })
class Page {}

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let tokenStore: TokenStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: Page },
          { path: 'gastos', component: Page },
        ]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    tokenStore = TestBed.inject(TokenStore);
  });

  afterEach(() => backend.verify());

  it('attaches the bearer token to protected API calls', () => {
    tokenStore.set('abc');
    http.get('/api/v1/entities').subscribe();
    const req = backend.expectOne('/api/v1/entities');
    expect(req.request.headers.get('Authorization')).toBe('Bearer abc');
    req.flush([]);
  });

  it('does not send the token to the sign-in or registration routes', () => {
    tokenStore.set('abc');
    http.post('/api/v1/auth/login', 'x').subscribe();
    http.post('/api/v1/auth/register', {}).subscribe();
    const login = backend.expectOne('/api/v1/auth/login');
    const register = backend.expectOne('/api/v1/auth/register');
    expect(login.request.headers.has('Authorization')).toBe(false);
    expect(register.request.headers.has('Authorization')).toBe(false);
    login.flush({});
    register.flush({});
  });

  it('does not touch requests outside the API', () => {
    tokenStore.set('abc');
    http.get('/assets/x.json').subscribe();
    const req = backend.expectOne('/assets/x.json');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('clears the session and goes to sign-in when a protected call returns 401', async () => {
    await RouterTestingHarness.create('/gastos');
    tokenStore.set('expired');
    http.get('/api/v1/entities').subscribe({ error: () => undefined });
    backend.expectOne('/api/v1/entities').flush({ detail: 'x' }, { status: 401, statusText: 'Unauthorized' });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(tokenStore.token()).toBeUndefined();
    expect(localStorage.getItem('gestoria.token')).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('leaves the session alone for other errors', async () => {
    await RouterTestingHarness.create('/gastos');
    tokenStore.set('abc');
    http.get('/api/v1/entities').subscribe({ error: () => undefined });
    backend.expectOne('/api/v1/entities').flush({}, { status: 500, statusText: 'Server Error' });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(tokenStore.token()).toBe('abc');
    expect(TestBed.inject(Router).url).toBe('/gastos');
  });

  it('does not redirect when the sign-in call itself returns 401', async () => {
    await RouterTestingHarness.create('/gastos');
    let status: number | undefined;
    http.post('/api/v1/auth/login', 'x').subscribe({ error: (e) => (status = e.status) });
    backend.expectOne('/api/v1/auth/login').flush({}, { status: 401, statusText: 'Unauthorized' });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(status).toBe(401);
    expect(TestBed.inject(Router).url).toBe('/gastos');
  });
});

describe('TokenStore', () => {
  beforeEach(() => localStorage.clear());

  it('restores the token after a reload', () => {
    TestBed.inject(TokenStore).set('abc');
    TestBed.resetTestingModule();
    expect(TestBed.inject(TokenStore).token()).toBe('abc');
  });

  it('keeps working in memory when storage throws', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const store = TestBed.inject(TokenStore);
    expect(store.token()).toBeUndefined();
    store.set('abc');
    expect(store.token()).toBe('abc');
    getItem.mockRestore();
    setItem.mockRestore();
  });
});
