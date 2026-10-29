import { httpResource } from '@angular/common/http';
import { Service } from '@angular/core';
import type { components } from '../api/schema';
import { API_BASE } from '../core/api';
import { Period } from './period';

/** Every figure is a decimal string, exactly as the backend computed it. */
export type Modelo130 = components['schemas']['Modelo130Summary'];

/** Reports of one legal entity. The figures are computed server-side; nothing is derived here. */
@Service()
export class ReportsData {
  /**
   * Modelo 130 for the entity and period. The request is made again whenever either
   * changes, cancelling the previous one so a slow reply for an old selection can never
   * replace a newer one. Idle while there is no entity. Call from an injection context.
   */
  modelo130(entityId: () => string | undefined, period: () => Period) {
    return httpResource<Modelo130>(() => {
      const id = entityId();
      if (id === undefined) {
        return undefined;
      }
      const { year, quarter } = period();
      return {
        url: `${API_BASE}/entities/${id}/reports/modelo-130`,
        params: { year: String(year), quarter: String(quarter) },
      };
    });
  }
}
