import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { EntityContext } from '../core/entity-context';
import { I18n } from '../core/i18n';
import { MoneyPipe } from '../core/money.pipe';
import { TranslatePipe } from '../core/translate.pipe';
import {
  LibroImportReport,
  LibroRegistroImportData,
  ReconciliationFigure,
} from './libro-registro-import-data';

/** The two sheets of the file, in the order the screens show them. */
const SHEETS = [
  { key: 'ingresos', label: 'libro.rows.ingresos' },
  { key: 'gastos', label: 'libro.rows.gastos' },
] as const;

/** Whether a figure of the reconciliation is a 303 one, which carries the IVA rate it is for. */
const hasRate = (figure: ReconciliationFigure) => figure.rate !== null && figure.rate !== undefined;

/**
 * Importing a libro registro workbook into the selected entity: choose the file, read the dry run (what is new, what
 * blocks it, what the file's figures are next to the app's) and confirm. Every count and amount is the backend's;
 * nothing is summed or derived here.
 */
@Component({
  selector: 'app-libro-registro-import-view',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, MoneyPipe, RouterLink, TranslatePipe],
  templateUrl: './libro-registro-import-view.html',
  styleUrl: './libro-registro-import-view.scss',
})
export class LibroRegistroImportView {
  private readonly entities = inject(EntityContext);
  private readonly data = inject(LibroRegistroImportData);
  private readonly i18n = inject(I18n);

  protected readonly sheets = SHEETS;
  protected readonly hasRate = hasRate;

  protected readonly entityId = computed(() => this.entities.selected()?.id);
  protected readonly entityName = computed(() => this.entities.selected()?.name ?? '');

  /** The chosen file; forgotten when another entity is selected, so a report never outlives its destination. */
  protected readonly file = linkedSignal<string | undefined, File | undefined>({
    source: this.entityId,
    computation: () => undefined,
  });

  /** Requested again whenever the entity or the file changes; the previous request is cancelled. */
  protected readonly dryRun = this.data.dryRun(this.entityId, this.file);

  /** Shown only once the dry run has arrived for the current file; never zeros as a placeholder. */
  protected readonly report = computed(() => (this.dryRun.hasValue() ? this.dryRun.value() : undefined));
  protected readonly loading = computed(() => this.file() !== undefined && this.dryRun.isLoading());

  /** The sentence for a refused file (413, 422) or a failed read; undefined while there is none. */
  protected readonly readError = computed<{ key: string; retry: boolean } | undefined>(() => {
    if (this.dryRun.status() !== 'error') {
      return undefined;
    }
    const error = this.dryRun.error();
    const status = error instanceof HttpErrorResponse ? error.status : undefined;
    if (status === 413) {
      return { key: 'libro.import.tooLarge', retry: false };
    }
    if (status === 422) {
      return { key: 'libro.import.notWorkbook', retry: false };
    }
    return { key: 'libro.import.readFailed', retry: true };
  });

  protected readonly importing = signal(false);
  /** What the last real run did; cleared whenever the file or the entity changes. */
  protected readonly outcome = linkedSignal<
    [string | undefined, File | undefined],
    { saved: LibroImportReport } | { failed: true } | undefined
  >({
    source: () => [this.entityId(), this.file()],
    computation: () => undefined,
  });
  protected readonly saved = computed(() => {
    const outcome = this.outcome();
    return outcome !== undefined && 'saved' in outcome ? outcome.saved : undefined;
  });
  protected readonly failed = computed(() => {
    const outcome = this.outcome();
    return outcome !== undefined && 'failed' in outcome;
  });

  protected choose(event: Event): void {
    const input = event.target as HTMLInputElement;
    const chosen = input.files?.item(0) ?? undefined;
    if (chosen !== undefined) {
      this.file.set(chosen);
    }
    // So that choosing the same file again (after fixing it) fires `change` again.
    input.value = '';
  }

  protected retry(): void {
    this.dryRun.reload();
  }

  /** What a row is, to find it by something other than its position: the number and the name when it has them. */
  protected sheetLabel(sheet: 'ingresos' | 'gastos' | null | undefined): string {
    return sheet ? this.i18n.t(`libro.rows.${sheet}`) : this.i18n.t('libro.import.file');
  }

  protected where(item: { sheet?: 'ingresos' | 'gastos' | null; row?: number | null }): string {
    return item.sheet && item.row !== null && item.row !== undefined
      ? this.i18n.t('libro.import.rowOf', { sheet: this.sheetLabel(item.sheet), row: item.row })
      : this.sheetLabel(item.sheet);
  }

  protected async confirm(): Promise<void> {
    const id = this.entityId();
    const file = this.file();
    const report = this.report();
    if (id === undefined || file === undefined || report === undefined || report.errors.length > 0 || this.importing()) {
      return;
    }
    this.importing.set(true);
    try {
      this.outcome.set({ saved: await this.data.save(id, file) });
    } catch {
      // A 409 (the ledger or the file changed under the preview) or a network failure: nothing was saved, and the
      // preview may be stale, so it is requested again.
      this.outcome.set({ failed: true });
      this.dryRun.reload();
    } finally {
      this.importing.set(false);
    }
  }
}
