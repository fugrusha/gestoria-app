import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from './auth';
import { authGuard } from './auth-guard';
import { authInterceptor } from './auth-interceptor';
import { SELECTED_ENTITY_KEY, TOKEN_KEY } from './storage-keys';
import { TokenStore } from './token-store';

@Component({ template: '' })
class Page {}

const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('AuthService', () => {
  let auth: AuthService;
  let backend: HttpTestingController;
  let tokenStore: TokenStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'login', component: Page }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    auth = TestBed.inject(AuthService);
    backend = TestBed.inject(HttpTestingController);
    tokenStore = TestBed.inject(TokenStore);
  });

  afterEach(() => backend.verify());

  it('signs in with a form-encoded body where the email is the username', async () => {
    const signedIn = auth.signIn('ana@example.com', 'p+ss&w=rd%');
    const req = backend.expectOne('/api/v1/auth/login');

    expect(req.request.method).toBe('POST');
    // Set explicitly: Angular would otherwise label a URLSearchParams body application/json.
    expect(req.request.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
    const sent = new URLSearchParams(req.request.serializeBody() as string);
    expect(sent.get('username')).toBe('ana@example.com');
    expect(sent.get('password')).toBe('p+ss&w=rd%');

    req.flush({ access_token: 'tok', token_type: 'bearer' });
    await signedIn;
    expect(tokenStore.token()).toBe('tok');
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok');
    expect(auth.isSignedIn()).toBe(true);
  });

  it('rejects wrong credentials without creating a session', async () => {
    const signedIn = auth.signIn('ana@example.com', 'wrong');
    backend.expectOne('/api/v1/auth/login').flush({ detail: 'x' }, { status: 401, statusText: 'Unauthorized' });

    await expect(signedIn).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(auth.isSignedIn()).toBe(false);
  });

  it('registers and then signs in with the same credentials', async () => {
    const registered = auth.register({ email: 'ana@example.com', password: 'secret', full_name: 'Ana' });
    const register = backend.expectOne('/api/v1/auth/register');
    expect(register.request.body).toEqual({ email: 'ana@example.com', password: 'secret', full_name: 'Ana' });
    register.flush({ id: '1', email: 'ana@example.com', full_name: 'Ana', is_active: true }, { status: 201, statusText: 'Created' });
    await tick();

    const login = backend.expectOne('/api/v1/auth/login');
    const sent = new URLSearchParams(login.request.serializeBody() as string);
    expect(sent.get('username')).toBe('ana@example.com');
    expect(sent.get('password')).toBe('secret');
    login.flush({ access_token: 'tok', token_type: 'bearer' });
    await registered;
    expect(auth.isSignedIn()).toBe(true);
  });

  it('reports an already registered email and does not sign in', async () => {
    const registered = auth.register({ email: 'ana@example.com', password: 'secret' });
    backend.expectOne('/api/v1/auth/register').flush({ detail: 'Email already registered' }, { status: 409, statusText: 'Conflict' });

    await expect(registered).rejects.toMatchObject({ status: 409 });
    backend.expectNone('/api/v1/auth/login');
    expect(auth.isSignedIn()).toBe(false);
  });

  it('signs out by forgetting the token and the remembered entity, then shows sign-in', async () => {
    tokenStore.set('tok');
    localStorage.setItem(SELECTED_ENTITY_KEY, 'entity-1');

    auth.signOut();
    await tick();

    expect(tokenStore.token()).toBeUndefined();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});

describe('authGuard', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: Page },
          { path: 'gastos', component: Page, canActivate: [authGuard] },
        ]),
      ],
    });
  });

  it('sends a visitor without a session to sign-in', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/gastos');
    expect(TestBed.inject(Router).url).toBe('/login');
  });

  it('lets a signed-in user through', async () => {
    TestBed.inject(TokenStore).set('tok');
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/gastos');
    expect(TestBed.inject(Router).url).toBe('/gastos');
  });
});
