import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { API_BASE, AUTH_PATHS } from './api';
import { TokenStore } from './token-store';

/**
 * Attaches the bearer token to protected API calls and ends the session when the
 * backend rejects it. The account routes are exempt both ways: they never carry a
 * token, and their 401 is a failed sign-in, which must not redirect in a loop.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API_BASE) || AUTH_PATHS.includes(req.url)) {
    return next(req);
  }

  const tokenStore = inject(TokenStore);
  const router = inject(Router);
  const token = tokenStore.token();
  const authorized = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(authorized).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        tokenStore.clear();
        void router.navigate(['/login']);
      }
      return throwError(() => error);
    }),
  );
};
