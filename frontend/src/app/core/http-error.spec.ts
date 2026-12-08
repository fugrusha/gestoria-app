import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { httpErrorMessage } from './http-error';
import { I18n, Translate } from './i18n';

const failure = (status: number, error?: unknown) => new HttpErrorResponse({ status, error });

describe('httpErrorMessage', () => {
  let t: Translate;

  beforeEach(() => {
    localStorage.clear();
    const i18n = TestBed.inject(I18n);
    i18n.use('en');
    t = i18n.t;
  });

  it('prefers a per-status override, given as a translation key', () => {
    expect(httpErrorMessage(failure(401, { detail: 'x' }), t, { 401: 'auth.google.invalid' })).toBe(
      'The Google authentication was invalid or expired.',
    );
  });

  it('shows the backend detail string', () => {
    expect(httpErrorMessage(failure(409, { detail: 'Email already registered' }), t)).toBe('Email already registered');
  });

  it('lists FastAPI validation errors with their field names', () => {
    const error = failure(422, {
      detail: [
        { loc: ['body', 'base_amount'], msg: 'Input should be a valid decimal' },
        { loc: ['body', 'category'], msg: 'Input should be one of the allowed values' },
      ],
    });
    expect(httpErrorMessage(error, t)).toBe(
      'base_amount: Input should be a valid decimal; category: Input should be one of the allowed values',
    );
  });

  it('reports an unreachable server', () => {
    expect(httpErrorMessage(failure(0), t)).toContain('Cannot reach the server');
  });

  it('falls back to the status for unknown bodies', () => {
    expect(httpErrorMessage(failure(500, 'oops'), t)).toBe('The server returned an error (500).');
  });

  it('handles errors that did not come from HTTP', () => {
    expect(httpErrorMessage(new Error('boom'), t)).toBe('Something went wrong. Please try again.');
  });

  it('speaks Spanish by default', () => {
    TestBed.inject(I18n).use('es');
    expect(httpErrorMessage(failure(500, 'oops'), t)).toBe('El servidor ha devuelto un error (500).');
  });
});
