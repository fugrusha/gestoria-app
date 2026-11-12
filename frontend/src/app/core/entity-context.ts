import { HttpClient, httpResource } from '@angular/common/http';
import { Service, computed, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from '../api/schema';
import { API_BASE } from './api';
import { SELECTED_ENTITY_KEY } from './storage-keys';
import { TokenStore } from './token-store';

export type LegalEntity = components['schemas']['LegalEntityRead'];
export type LegalEntityCreate = components['schemas']['LegalEntityCreate'];
export type LegalEntityUpdate = components['schemas']['LegalEntityUpdate'];
/** What deleting an entity would remove. */
export type LegalEntitySummary = components['schemas']['LegalEntitySummary'];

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

  /**
   * Saves changes to an entity and replaces it in the list, so the switcher and every screen showing it
   * update without a reload. Rejects with the backend's error and changes nothing.
   */
  async update(id: string, changes: LegalEntityUpdate): Promise<LegalEntity> {
    const updated = await firstValueFrom(this.http.patch<LegalEntity>(`${API_BASE}/entities/${id}`, changes));
    this.list.value.set(this.entities().map((entity) => (entity.id === id ? updated : entity)));
    return updated;
  }

  /**
   * Deletes an entity with everything it owns and removes it from the list. A selected entity falls back to
   * the first one left (or to the empty state), and the effect above forgets the remembered id. Rejects with
   * the backend's error and changes nothing.
   */
  async delete(id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${API_BASE}/entities/${id}`));
    this.list.value.set(this.entities().filter((entity) => entity.id !== id));
  }

  /** How many incomes, gastos, assets and contacts an entity holds. Asked fresh each time, never cached. */
  summary(id: string): Promise<LegalEntitySummary> {
    return firstValueFrom(this.http.get<LegalEntitySummary>(`${API_BASE}/entities/${id}/summary`));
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
