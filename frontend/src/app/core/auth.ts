import { HttpClient } from '@angular/common/http';
import { Service, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { components } from '../api/schema';
import { API_BASE } from './api';
import { SELECTED_ENTITY_KEY } from './storage-keys';
import { TokenStore } from './token-store';

type UserCreate = components['schemas']['UserCreate'];

/** The login response is untyped in the OpenAPI schema (`dict[str, str]`). */
interface TokenResponse {
  access_token: string;
  token_type: string;
}

@Service()
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly tokenStore = inject(TokenStore);
  private readonly router = inject(Router);

  readonly isSignedIn = computed(() => this.tokenStore.token() !== undefined);

  /**
   * The backend's login is form-encoded (OAuth2 password form) and calls the
   * email `username`. URLSearchParams, unlike HttpParams, encodes `+` so such
   * passwords survive. Angular would label a URLSearchParams body as JSON, so
   * the content type is set explicitly.
   */
  async signIn(email: string, password: string): Promise<void> {
    const body = new URLSearchParams({ username: email, password });
    const response = await firstValueFrom(
      this.http.post<TokenResponse>(`${API_BASE}/auth/login`, body, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }),
    );
    this.tokenStore.set(response.access_token);
  }

  /** Registration returns no token, so sign in with the same credentials afterwards. */
  async register(user: UserCreate): Promise<void> {
    await firstValueFrom(this.http.post(`${API_BASE}/auth/register`, user));
    await this.signIn(user.email, user.password);
  }

  /** There is no logout endpoint: ending the session is forgetting the token and the remembered entity. */
  signOut(): void {
    this.tokenStore.clear();
    try {
      localStorage.removeItem(SELECTED_ENTITY_KEY);
    } catch {
      // storage unavailable: nothing was remembered
    }
    void this.router.navigate(['/login']);
  }
}
