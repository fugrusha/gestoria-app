import { HttpClient, httpResource } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from '../api/schema';
import { API_BASE } from '../core/api';
import { Period } from '../reports/period';

/** Every amount is a decimal string, exactly as the backend computed it. */
export type LibroPreview = components['schemas']['LibroRegistroPreview'];
export type LibroReviewItem = components['schemas']['LibroReviewItem'];
export type LibroReviewReason = components['schemas']['LibroReviewReason'];

/** Used when the response names no file. */
export const DEFAULT_FILE_NAME = 'libro-registro.xlsx';

/** A downloaded workbook with the name the backend suggested for it. */
export interface LibroFile {
  blob: Blob;
  name: string;
}

/**
 * The file name a `Content-Disposition` header suggests: the UTF-8 `filename*` when present (the real name,
 * which may hold accents), otherwise the plain `filename`, otherwise the default. A name the browser cannot
 * decode falls back to the plain one.
 */
export function fileNameFromDisposition(header: string | null): string {
  if (header !== null) {
    const encoded = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)?.[1];
    if (encoded !== undefined) {
      try {
        return decodeURIComponent(encoded.trim());
      } catch {
        // malformed escapes: use the plain name below
      }
    }
    const plain = /filename\s*=\s*"([^"]+)"/i.exec(header)?.[1] ?? /filename\s*=\s*([^;]+)/i.exec(header)?.[1];
    if (plain !== undefined) {
      return plain.trim();
    }
  }
  return DEFAULT_FILE_NAME;
}

/** The libro registro of one legal entity for the year to date through a quarter. Nothing is computed here. */
@Service()
export class LibroRegistroData {
  private readonly http = inject(HttpClient);

  /**
   * What the file would hold and what blocks it. Requested again whenever the entity or period changes,
   * cancelling the previous request so a slow reply for an old selection can never replace a newer one.
   * Idle while there is no entity. Call from an injection context.
   */
  preview(entityId: () => string | undefined, period: () => Period) {
    return httpResource<LibroPreview>(() => {
      const id = entityId();
      if (id === undefined) {
        return undefined;
      }
      const { year, quarter } = period();
      return {
        url: `${API_BASE}/entities/${id}/libro-registro`,
        params: { year: String(year), quarter: String(quarter) },
      };
    });
  }

  /** The workbook, fetched through the interceptor so the token goes along, with the name the backend suggests. */
  async file(entityId: string, period: Period): Promise<LibroFile> {
    const response = await firstValueFrom(
      this.http.get(`${API_BASE}/entities/${entityId}/libro-registro/file`, {
        params: { year: String(period.year), quarter: String(period.quarter) },
        responseType: 'blob',
        observe: 'response',
      }),
    );
    return {
      blob: response.body as Blob,
      name: fileNameFromDisposition(response.headers.get('Content-Disposition')),
    };
  }
}
