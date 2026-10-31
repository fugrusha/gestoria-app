import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { authInterceptor } from '../core/auth-interceptor';
import { I18n } from '../core/i18n';
import { TokenStore } from '../core/token-store';
import { Login } from './login';
import { Register } from './register';
import { LOCALE_KEY } from '../core/storage-keys';

@Component({ template: 'home' })
class Home {}

const tick = () => new Promise((resolve) => setTimeout(resolve));

function type(root: HTMLElement, selector: string, value: string): void {
  const input = root.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

function submitForm(root: HTMLElement): void {
  root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
}

describe('auth screens', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: Home },
          { path: 'login', component: Login },
          { path: 'register', component: Register },
        ]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  describe('Login', () => {
    let fixture: ComponentFixture<Login>;
    let root: HTMLElement;

    beforeEach(async () => {
      await TestBed.inject(Router).navigateByUrl('/login');
      fixture = TestBed.createComponent(Login);
      root = fixture.nativeElement;
      await fixture.whenStable();
    });

    it('shows required-field errors and sends nothing when submitted empty', async () => {
      submitForm(root);
      await fixture.whenStable();

      expect(root.textContent).toContain('Email is required');
      expect(root.textContent).toContain('Password is required');
      backend.expectNone('/api/v1/auth/login');
    });

    it('speaks Spanish by default: required-field errors and the credentials error', async () => {
      TestBed.inject(I18n).use('es');
      submitForm(root);
      await fixture.whenStable();
      expect(root.textContent).toContain('Escribe tu correo electrónico');
      expect(root.textContent).toContain('Escribe tu contraseña');

      type(root, 'input[type=email]', 'ana@example.com');
      type(root, 'input[type=password]', 'wrong');
      submitForm(root);
      await tick();
      backend.expectOne('/api/v1/auth/login').flush({ detail: 'x' }, { status: 401, statusText: 'Unauthorized' });
      await tick();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('El correo o la contraseña no son correctos');
    });

    it('shows the credentials error and stays on sign-in after a 401', async () => {
      type(root, 'input[type=email]', 'ana@example.com');
      type(root, 'input[type=password]', 'wrong');
      submitForm(root);
      await tick();

      backend.expectOne('/api/v1/auth/login').flush({ detail: 'x' }, { status: 401, statusText: 'Unauthorized' });
      await tick();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('Incorrect email or password');
      expect(TestBed.inject(TokenStore).token()).toBeUndefined();
      expect(TestBed.inject(Router).url).toBe('/login');
    });

    it('creates a session and opens the app after a successful sign-in', async () => {
      type(root, 'input[type=email]', 'ana@example.com');
      type(root, 'input[type=password]', 'secret');
      submitForm(root);
      await tick();

      backend.expectOne('/api/v1/auth/login').flush({ access_token: 'tok', token_type: 'bearer' });
      await tick();
      await fixture.whenStable();

      expect(TestBed.inject(TokenStore).token()).toBe('tok');
      expect(TestBed.inject(Router).url).toBe('/');
    });
  });

  describe('Register', () => {
    let fixture: ComponentFixture<Register>;
    let root: HTMLElement;

    beforeEach(async () => {
      fixture = TestBed.createComponent(Register);
      root = fixture.nativeElement;
      await fixture.whenStable();
    });

    it('reports an email that is already registered and creates no session', async () => {
      type(root, 'input[type=email]', 'ana@example.com');
      type(root, 'input[type=password]', 'secret');
      submitForm(root);
      await tick();

      backend.expectOne('/api/v1/auth/register').flush({ detail: 'Email already registered' }, { status: 409, statusText: 'Conflict' });
      await tick();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('That email is already registered');
      backend.expectNone('/api/v1/auth/login');
      expect(TestBed.inject(TokenStore).token()).toBeUndefined();
    });

    it('registers, signs in with the same credentials and opens the app', async () => {
      type(root, 'input[type=email]', 'ana@example.com');
      type(root, 'input[type=password]', 'secret');
      submitForm(root);
      await tick();

      backend.expectOne('/api/v1/auth/register').flush({ id: '1', email: 'ana@example.com', full_name: null, is_active: true }, { status: 201, statusText: 'Created' });
      await tick();
      backend.expectOne('/api/v1/auth/login').flush({ access_token: 'tok', token_type: 'bearer' });
      await tick();
      await fixture.whenStable();

      expect(TestBed.inject(TokenStore).token()).toBe('tok');
      expect(TestBed.inject(Router).url).toBe('/');
    });
  });
});
