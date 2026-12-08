import { HttpClient } from '@angular/common/http';
import { Service, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { components } from '../api/schema';
import { API_BASE } from './api';
import { SELECTED_ENTITY_KEY } from './storage-keys';
import { TokenStore } from './token-store';

type GoogleSignInRequest = components['schemas']['GoogleSignInRequest'];
type TokenResponse = components['schemas']['GoogleSignInResponse'];
type GoogleAuthConfig = components['schemas']['AuthConfigResponse'];

@Service()
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly tokenStore = inject(TokenStore);
  private readonly router = inject(Router);

  readonly isSignedIn = computed(() => this.tokenStore.token() !== undefined);

  async googleConfig(): Promise<GoogleAuthConfig> {
    return firstValueFrom(this.http.get<GoogleAuthConfig>(`${API_BASE}/auth/config`));
  }

  async signInWithGoogle(credential: string): Promise<void> {
    const body: GoogleSignInRequest = { credential };
    const response = await firstValueFrom(this.http.post<TokenResponse>(`${API_BASE}/auth/google`, body));
    this.tokenStore.set(response.access_token);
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
