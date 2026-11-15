import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { formatDate } from '../core/dates';
import { EntityContext } from '../core/entity-context';
import { I18n } from '../core/i18n';
import { formatMoney } from '../core/money';
import { MoneyPipe } from '../core/money.pipe';
import { SAVE_BLOB } from '../core/save-blob';
import { TranslatePipe } from '../core/translate.pipe';
import { QUARTER_END, QUARTER_START, defaultPeriod } from '../reports/period';
import { PeriodSelector } from '../reports/period-selector';
import { LibroRegistroData } from './libro-registro-data';

/** One of the two figures the file and Modelo 130 both state, for the comparison. */
interface Comparison {
  /** Translation key of the figure's name. */
  label: string;
  file: string;
  modelo130: string;
}

/**
 * The libro registro file of the selected entity: pick a year and quarter, read what the file would hold and
 * what blocks it, and download it. Every figure is the backend's; nothing is summed or derived here.
 */
@Component({
  selector: 'app-libro-registro-view',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, MoneyPipe, PeriodSelector, RouterLink, TranslatePipe],
  templateUrl: './libro-registro-view.html',
  styleUrl: './libro-registro-view.scss',
})
export class LibroRegistroView {
  private readonly entities = inject(EntityContext);
  private readonly data = inject(LibroRegistroData);
  private readonly saveBlob = inject(SAVE_BLOB);
  private readonly i18n = inject(I18n);

  protected readonly period = signal(defaultPeriod());
  /** Year to date: from 1 January to the end of the chosen quarter. */
  protected readonly scope = computed(() => {
    const { year, quarter } = this.period();
    return { start: `${QUARTER_START[1]}/${year}`, end: `${QUARTER_END[quarter]}/${year}` };
  });

  /** Re-requested when the entity or period changes; the previous request is cancelled. */
  protected readonly preview = this.data.preview(() => this.entities.selected()?.id, this.period);

  /** Shown only once the preview has arrived for the current selection; never zeros as a placeholder. */
  protected readonly summary = computed(() => (this.preview.hasValue() ? this.preview.value() : undefined));

  protected readonly failed = computed(() => this.preview.status() === 'error');

  /** The figures the file and Modelo 130 share, in the order of the form. */
  protected readonly comparison = computed<Comparison[]>(() => {
    const summary = this.summary();
    if (summary === undefined) {
      return [];
    }
    return [
      {
        label: 'libro.totals.ingresos',
        file: summary.ingresos_computables,
        modelo130: summary.modelo_130_ingresos_computables,
      },
      {
        label: 'libro.totals.gastos',
        file: summary.gastos_deducibles,
        modelo130: summary.modelo_130_gastos_deducibles,
      },
    ];
  });

  /** The figures that differ. Both are decimal strings of two digits, so comparing the text is exact. */
  protected readonly differences = computed(() =>
    this.comparison()
      .filter((figure) => figure.file !== figure.modelo130)
      .map((figure) => ({
        ...figure,
        text: this.i18n.t('libro.differ.line', {
          label: this.i18n.t(figure.label),
          file: this.money(figure.file),
          modelo: this.money(figure.modelo130),
        }),
      })),
  );

  protected readonly downloading = signal(false);
  /** Said after the last download attempt: its file name, or that it failed. Cleared when the selection changes. */
  protected readonly outcome = signal<{ ok: boolean; text: string } | undefined>(undefined);

  protected readonly formatDate = formatDate;

  protected retry(): void {
    this.preview.reload();
  }

  protected async download(): Promise<void> {
    const entity = this.entities.selected();
    if (entity === undefined || this.downloading()) {
      return;
    }
    this.downloading.set(true);
    this.outcome.set(undefined);
    try {
      const file = await this.data.file(entity.id, this.period());
      this.saveBlob(file.blob, file.name);
      this.outcome.set({ ok: true, text: this.i18n.t('libro.download.done', { name: file.name }) });
    } catch {
      // Whatever the reason (a 409 because the book changed, a network error), no file was saved and the
      // preview may be stale, so it is requested again.
      this.outcome.set({ ok: false, text: this.i18n.t('libro.download.failed') });
      this.preview.reload();
    } finally {
      this.downloading.set(false);
    }
  }

  private money(value: string): string {
    return formatMoney(value, this.i18n.locale(), true);
  }
}
