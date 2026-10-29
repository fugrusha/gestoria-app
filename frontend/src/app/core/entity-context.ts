import { HttpClient, httpResource } from '@angular/common/http';
import { Service, computed, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from '../api/schema';
import { API_BASE } from './api';
import { SELECTED_ENTITY_KEY } from './storage-keys';
import { TokenStore } from './token-store';

export type LegalEntity = components['schemas']['LegalEntityRead'];
export type LegalEntityCreate = components['schemas']['LegalEntityCreate'];

/** What entity-scoped screens can rely on: render them only when `ready`. */
export type EntityState = 'signed-out' | 'loading' | 'error' | 'empty' | 'ready';

/**
 * The signed-in user's legal entities and which one the app is working on.
 * Ownership is enforced by the backend: the list is only what `/entities`
 * returns, and a remembered id is honoured only if it is in that list.
 */
@Service()
export class EntityContext {
  private readonly http = inject(HttpClient);
  private readonly tokenStore = inject(TokenStore);

  // Keyed on the token: signing in loads the list, signing out (or a 401) clears it.
  private readonly list = httpResource<LegalEntity[]>(() => (this.tokenStore.token() ? `${API_BASE}/entities` : undefined));
  private readonly rememberedId = signal<string | undefined>(this.readRemembered());

  readonly entities = computed(() => (this.list.hasValue() ? this.list.value() : []));

  readonly state = computed<EntityState>(() => {
    switch (this.list.status()) {
      case 'idle':
        return 'signed-out';
      case 'loading':
        return 'loading';
      case 'error':
        return 'error';
      default:
        return this.entities().length === 0 ? 'empty' : 'ready';
    }
  });

  /** The remembered entity if it is still the user's, otherwise their first one. */
  readonly selected = computed<LegalEntity | undefined>(() => {
    const entities = this.entities();
    return entities.find((entity) => entity.id === this.rememberedId()) ?? entities[0];
  });

  constructor() {
    // Forget the choice when the session ends, and drop a remembered id that is not this user's.
    effect(() => {
      const remembered = this.rememberedId();
      if (!this.tokenStore.token()) {
        this.forget();
      } else if (this.state() === 'ready' || this.state() === 'empty') {
        if (remembered !== undefined && !this.entities().some((entity) => entity.id === remembered)) {
          this.forget();
        }
      }
    });
  }

  select(id: string): void {
    if (!this.entities().some((entity) => entity.id === id)) {
      return;
    }
    this.rememberedId.set(id);
    try {
      localStorage.setItem(SELECTED_ENTITY_KEY, id);
    } catch {
      // the choice then lasts until the page is closed
    }
  }

  /** Creates an entity, adds it to the list and selects it. Rejects with the backend's error. */
  async create(entity: LegalEntityCreate): Promise<LegalEntity> {
    const created = await firstValueFrom(this.http.post<LegalEntity>(`${API_BASE}/entities`, entity));
    this.list.value.set([...this.entities(), created]);
    this.select(created.id);
    return created;
  }

  reload(): void {
    this.list.reload();
  }

  private forget(): void {
    this.rememberedId.set(undefined);
    try {
      localStorage.removeItem(SELECTED_ENTITY_KEY);
    } catch {
      // nothing stored to remove
    }
  }

  private readRemembered(): string | undefined {
    try {
      return localStorage.getItem(SELECTED_ENTITY_KEY) ?? undefined;
    } catch {
      return undefined;
    }
  }
}
