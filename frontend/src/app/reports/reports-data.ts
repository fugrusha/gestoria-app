import { httpResource } from '@angular/common/http';
import { Service } from '@angular/core';
import type { components } from '../api/schema';
import { API_BASE } from '../core/api';
import { Period } from './period';

/** Every figure is a decimal string, exactly as the backend computed it. */
export type Modelo130 = components['schemas']['Modelo130Summary'];
export type Modelo303 = components['schemas']['Modelo303Summary'];
export type Modelo349 = components['schemas']['Modelo349Summary'];
export type Modelo390 = components['schemas']['Modelo390Summary'];

/** Reports of one legal entity. The figures are computed server-side; nothing is derived here. */
@Service()
export class ReportsData {
  /**
   * Modelo 130 for the entity and period. The request is made again whenever either
   * changes, cancelling the previous one so a slow reply for an old selection can never
   * replace a newer one. Idle while there is no entity. Call from an injection context.
   */
  modelo130(entityId: () => string | undefined, period: () => Period) {
    return this.quarterly<Modelo130>('modelo-130', entityId, period);
  }

  /** Modelo 303 for the entity and period, with the same request handling as {@link modelo130}. */
  modelo303(entityId: () => string | undefined, period: () => Period) {
    return this.quarterly<Modelo303>('modelo-303', entityId, period);
  }

  /** Modelo 349 (EU services provided) for the entity and period, with the same request handling as {@link modelo130}. */
  modelo349(entityId: () => string | undefined, period: () => Period) {
    return this.quarterly<Modelo349>('modelo-349', entityId, period);
  }

  /** Modelo 390 for the entity and calendar year, with the same request handling as {@link modelo130}. */
  modelo390(entityId: () => string | undefined, year: () => number) {
    return httpResource<Modelo390>(() => {
      const id = entityId();
      if (id === undefined) {
        return undefined;
      }
      return { url: `${API_BASE}/entities/${id}/reports/modelo-390`, params: { year: String(year()) } };
    });
  }

  private quarterly<T>(report: string, entityId: () => string | undefined, period: () => Period) {
    return httpResource<T>(() => {
      const id = entityId();
      if (id === undefined) {
        return undefined;
      }
      const { year, quarter } = period();
      return {
        url: `${API_BASE}/entities/${id}/reports/${report}`,
        params: { year: String(year), quarter: String(quarter) },
      };
    });
  }
}
