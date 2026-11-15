import { HttpClient, httpResource } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from '../api/schema';
import { API_BASE } from '../core/api';

/** The report of a dry run and of a real run; every count and amount is the backend's, never derived here. */
export type LibroImportReport = components['schemas']['LibroImportReport'];
export type ImportRowError = components['schemas']['ImportRowError'];
export type ImportRowWarning = components['schemas']['ImportRowWarning'];
export type ImportDifferentRow = components['schemas']['ImportDifferentRow'];
export type ReconciliationQuarter = components['schemas']['ReconciliationQuarter'];
export type ReconciliationFigure = components['schemas']['ReconciliationFigure'];
export type ReconciliationRow = components['schemas']['ReconciliationRow'];
export type ImportErrorReason = components['schemas']['ImportErrorReason'];
export type ImportWarningReason = components['schemas']['ImportWarningReason'];

/** The field the backend reads the upload from. */
export const UPLOAD_FIELD = 'file';

function upload(file: File): FormData {
  const body = new FormData();
  body.append(UPLOAD_FIELD, file, file.name);
  return body;
}

/**
 * Importing a libro registro workbook into one legal entity: a dry run that previews and a real run that saves.
 * The server keeps nothing between the two, so the real run sends the same file again.
 */
@Service()
export class LibroRegistroImportData {
  private readonly http = inject(HttpClient);

  /**
   * The dry run of the chosen file: requested again whenever the entity or the file changes (choosing the same
   * file again is a new `File`, so it is a new request), cancelling the previous one so a slow reply for an old file
   * can never be shown under a new one. Idle until both are known. Call from an injection context.
   */
  dryRun(entityId: () => string | undefined, file: () => File | undefined) {
    return httpResource<LibroImportReport>(() => {
      const id = entityId();
      const chosen = file();
      if (id === undefined || chosen === undefined) {
        return undefined;
      }
      return {
        url: `${API_BASE}/entities/${id}/libro-registro/import`,
        method: 'POST',
        params: { dry_run: 'true' },
        body: upload(chosen),
      };
    });
  }

  /**
   * Saves the file. Resolves with the report of the real run; rejects with the `HttpErrorResponse` when the backend
   * refuses (409 with the report as `error`, 413, 422) or cannot be reached, in which case nothing was saved.
   */
  save(entityId: string, file: File): Promise<LibroImportReport> {
    return firstValueFrom(
      this.http.post<LibroImportReport>(`${API_BASE}/entities/${entityId}/libro-registro/import`, upload(file), {
        params: { dry_run: 'false' },
      }),
    );
  }
}
