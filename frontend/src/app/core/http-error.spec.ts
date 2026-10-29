import { HttpErrorResponse } from '@angular/common/http';
import { httpErrorMessage } from './http-error';

const failure = (status: number, error?: unknown) => new HttpErrorResponse({ status, error });

describe('httpErrorMessage', () => {
  it('prefers a per-status override', () => {
    expect(httpErrorMessage(failure(401, { detail: 'x' }), { 401: 'Incorrect email or password' })).toBe(
      'Incorrect email or password',
    );
  });

  it('shows the backend detail string', () => {
    expect(httpErrorMessage(failure(409, { detail: 'Email already registered' }))).toBe('Email already registered');
  });

  it('lists FastAPI validation errors with their field names', () => {
    const error = failure(422, {
      detail: [
        { loc: ['body', 'base_amount'], msg: 'Input should be a valid decimal' },
        { loc: ['body', 'category'], msg: 'Input should be one of the allowed values' },
      ],
    });
    expect(httpErrorMessage(error)).toBe(
      'base_amount: Input should be a valid decimal; category: Input should be one of the allowed values',
    );
  });

  it('reports an unreachable server', () => {
    expect(httpErrorMessage(failure(0))).toContain('Cannot reach the server');
  });

  it('falls back to the status for unknown bodies', () => {
    expect(httpErrorMessage(failure(500, 'oops'))).toBe('The server returned an error (500).');
  });

  it('handles errors that did not come from HTTP', () => {
    expect(httpErrorMessage(new Error('boom'))).toBe('Something went wrong. Please try again.');
  });
});
