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

  it('exchanges a Google credential for the local application JWT', async () => {
    const signedIn = auth.signInWithGoogle('google-token');
    const req = backend.expectOne('/api/v1/auth/google');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ credential: 'google-token' });
    req.flush({ access_token: 'tok', token_type: 'bearer' });
    await signedIn;
    expect(tokenStore.token()).toBe('tok');
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok');
    expect(auth.isSignedIn()).toBe(true);
  });

  it('loads public auth config without carrying bearer auth', async () => {
    tokenStore.set('existing');
    const loaded = auth.googleConfig();
    const req = backend.expectOne('/api/v1/auth/config');
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ google_client_id: 'client-id' });
    await expect(loaded).resolves.toEqual({ google_client_id: 'client-id' });
    tokenStore.clear();
  });

  it('rejects failed Google exchange without creating a session', async () => {
    const signedIn = auth.signInWithGoogle('bad-token');
    backend.expectOne('/api/v1/auth/google').flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(signedIn).rejects.toBeInstanceOf(HttpErrorResponse);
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
