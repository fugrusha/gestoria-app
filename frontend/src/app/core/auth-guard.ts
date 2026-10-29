import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { TokenStore } from './token-store';

/** Sends visitors without a session to sign-in. The server still enforces access on every call. */
export const authGuard: CanActivateFn = () => {
  return inject(TokenStore).token() !== undefined ? true : inject(Router).parseUrl('/login');
};
