import { Service, signal } from '@angular/core';
import { TOKEN_KEY as STORAGE_KEY } from './storage-keys';

/**
 * Holds the session's bearer token and mirrors it to localStorage so it survives
 * a reload. Storage can be unavailable or throw (private windows, blocked site
 * data), in which case the session simply lasts until the page is closed.
 */
@Service()
export class TokenStore {
  private readonly current = signal<string | undefined>(this.read());

  readonly token = this.current.asReadonly();

  set(token: string): void {
    this.current.set(token);
    try {
      localStorage.setItem(STORAGE_KEY, token);
    } catch {
      // keep the in-memory token only
    }
  }

  clear(): void {
    this.current.set(undefined);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // nothing stored to remove
    }
  }

  private read(): string | undefined {
    try {
      return localStorage.getItem(STORAGE_KEY) ?? undefined;
    } catch {
      return undefined;
    }
  }
}
