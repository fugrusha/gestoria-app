import { HttpClient, httpResource } from '@angular/common/http';
import { inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE } from './api';

/**
 * CRUD over one ledger's `/entities/{id}/<path>` routes. Reads are reactive resources;
 * writes go through HttpClient. A ledger extends this with its `path` and its types.
 */
export abstract class CrudData<Read, Input, Changes> {
  protected readonly http = inject(HttpClient);

  /** The resource segment after the entity, e.g. `expenses`. */
  protected abstract readonly path: string;

  /**
   * The entity's rows, reloaded when the entity changes (the previous request is
   * cancelled, so a slow response can never replace a newer one). Idle while there is
   * no entity. Call from an injection context.
   */
  list(entityId: () => string | undefined) {
    return httpResource<Read[]>(() => {
      const id = entityId();
      return id === undefined ? undefined : this.url(id);
    });
  }

  /**
   * One row by id, for an edit page opened by URL. Idle while either getter is undefined (the
   * create page has no id), reloaded when the entity or the id changes. A row of another entity
   * answers 404 and a malformed id 422; both surface as the resource's error, and the page decides
   * what to show. Call from an injection context.
   */
  item(entityId: () => string | undefined, id: () => string | undefined) {
    return httpResource<Read>(() => {
      const entity = entityId();
      const row = id();
      return entity === undefined || row === undefined ? undefined : `${this.url(entity)}/${row}`;
    });
  }

  create(entityId: string, input: Input): Promise<Read> {
    return firstValueFrom(this.http.post<Read>(this.url(entityId), input));
  }

  update(entityId: string, id: string, changes: Changes): Promise<Read> {
    return firstValueFrom(this.http.patch<Read>(`${this.url(entityId)}/${id}`, changes));
  }

  async remove(entityId: string, id: string): Promise<void> {
    await firstValueFrom(this.http.delete<void>(`${this.url(entityId)}/${id}`));
  }

  protected url(entityId: string): string {
    return `${API_BASE}/entities/${entityId}/${this.path}`;
  }
}
