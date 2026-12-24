import { Component, ElementRef, OnDestroy, ViewChild, effect, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { AuthService } from '../core/auth';
import { I18n } from '../core/i18n';
import { TranslatePipe } from '../core/translate.pipe';

interface GoogleCredential { credential: string }
interface GoogleAccounts {
  accounts: {
    id: {
      initialize(options: {
        client_id: string;
        callback: (response: GoogleCredential) => void;
      }): void;
      renderButton(target: HTMLElement, options: { theme: string; size: string; text: string; width: number; locale: string }): void;
    };
  };
}
declare global { interface Window { google?: GoogleAccounts } }

@Component({
  selector: 'app-login',
  imports: [MatButtonModule, MatCardModule, TranslatePipe],
  templateUrl: './login.html',
  styleUrl: './auth-card.scss',
})
export class Login implements OnDestroy {
  @ViewChild('googleButton', { static: true }) private button!: ElementRef<HTMLElement>;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18n);
  protected readonly error = signal('');
  protected readonly loading = signal(false);
  private readonly configured = signal(false);
  private disposed = false;
  private exchanging = false;
  private signedIn = false;

  constructor() {
    effect(() => {
      const locale = this.i18n.locale();
      if (this.configured()) this.renderButton(locale);
    });
    void this.initialize();
  }
  ngOnDestroy(): void { this.disposed = true; }

  protected retry(): void { void this.initialize(); }

  private async initialize(): Promise<void> {
    this.configured.set(false);
    this.error.set('');
    this.loading.set(true);
    try {
      const config = await this.auth.googleConfig();
      if (this.disposed) return;
      if (!config.google_client_id) throw new Error('missing client id');
      await this.loadScript();
      if (this.disposed) return;
      const google = window.google;
      if (!google) throw new Error('Google Identity Services unavailable');
      google.accounts.id.initialize({
        client_id: config.google_client_id,
        callback: (response) => { void this.exchange(response.credential); },
      });
      this.configured.set(true);
    } catch {
      if (!this.disposed) this.error.set('auth.google.unavailable');
    } finally {
      if (!this.disposed) this.loading.set(false);
    }
  }

  private renderButton(locale: 'es' | 'en'): void {
    const google = window.google;
    if (!google || this.disposed) return;
    // GIS appends its own markup; replace it before locale changes or retries.
    this.button.nativeElement.replaceChildren();
    google.accounts.id.renderButton(this.button.nativeElement, {
      theme: 'outline', size: 'large', text: 'signin_with', width: 300, locale,
    });
  }

  private loadScript(): Promise<void> {
    if (window.google) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let existing = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
      // A prior load event may have fired before this instance attached listeners.
      // Never wait on a completed script that failed to expose GIS.
      if (existing?.dataset['googleLoaded'] === 'true') {
        existing.remove();
        existing = null;
      }
      const script = existing ?? document.createElement('script');
      const finish = (ok: boolean) => {
        script.removeEventListener('load', onLoad);
        script.removeEventListener('error', onError);
        if (ok) resolve();
        else reject(new Error('Google script failed'));
      };
      const onLoad = () => {
        script.dataset['googleLoaded'] = 'true';
        if (window.google) finish(true);
        else { script.remove(); finish(false); }
      };
      const onError = () => { script.remove(); finish(false); };
      script.addEventListener('load', onLoad, { once: true });
      script.addEventListener('error', onError, { once: true });
      if (!existing) {
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.dataset['googleIdentity'] = 'true';
        document.head.append(script);
      }
    });
  }

  private async exchange(credential: string): Promise<void> {
    if (this.disposed || this.exchanging || this.signedIn) return;
    this.exchanging = true;
    this.error.set('');
    try {
      await this.auth.signInWithGoogle(credential);
      this.signedIn = true;
      if (!this.disposed) await this.router.navigateByUrl('/');
    } catch (failure) {
      if (this.disposed) return;
      const status = failure instanceof HttpErrorResponse ? failure.status : 0;
      this.error.set(status === 403 ? 'auth.google.denied' : status === 401 ? 'auth.google.invalid' : 'auth.google.unavailable');
    } finally {
      this.exchanging = false;
    }
  }
}
