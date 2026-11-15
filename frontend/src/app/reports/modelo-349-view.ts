import { Clipboard } from '@angular/cdk/clipboard';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { countryName } from '../core/countries';
import { formatDate } from '../core/dates';
import { EntityContext } from '../core/entity-context';
import { I18n } from '../core/i18n';
import { formatAeat } from '../core/money';
import { MoneyPipe } from '../core/money.pipe';
import { TranslatePipe } from '../core/translate.pipe';
import { PeriodSelector } from './period-selector';
import { QUARTER_END, QUARTER_START, defaultPeriod } from './period';
import { ReportsData } from './reports-data';

/** Modelo 349: the services the entity provided to EU businesses (operator key S) and bought from them (key I). */
@Component({
  selector: 'app-modelo-349-view',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, MoneyPipe, PeriodSelector, TranslatePipe],
  templateUrl: './modelo-349-view.html',
  styleUrl: './modelo-349-view.scss',
})
export class Modelo349View {
  private readonly entities = inject(EntityContext);
  private readonly reports = inject(ReportsData);
  private readonly clipboard = inject(Clipboard);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly i18n = inject(I18n);

  protected readonly period = signal(defaultPeriod());
  protected readonly scope = computed(() => {
    const { year, quarter } = this.period();
    return { start: `${QUARTER_START[quarter]}/${year}`, end: `${QUARTER_END[quarter]}/${year}` };
  });

  /** Re-requested when the entity or period changes; the previous request is cancelled. */
  protected readonly report = this.reports.modelo349(() => this.entities.selected()?.id, this.period);

  /** Shown only once the operators have arrived for the current selection; never zeros as a placeholder. */
  protected readonly summary = computed(() => (this.report.hasValue() ? this.report.value() : undefined));

  protected readonly failed = computed(() => this.report.status() === 'error');

  /** Announced after a copy, so the effect is visible without a snackbar. */
  protected readonly copied = signal('');

  protected readonly formatDate = formatDate;

  protected country(code: string): string {
    return countryName(code, this.i18n.locale());
  }

  /** Copies a value in the form the Sede Electrónica takes: an amount as "1500,00", a VAT number as shown. */
  protected copyBase(base: string): void {
    this.copy(formatAeat(base));
  }

  protected copy(value: string): void {
    if (this.clipboard.copy(value)) {
      this.copied.set(this.i18n.t('m349.copied', { value }));
    } else {
      this.copied.set('');
      this.snackBar.open(this.i18n.t('m349.copyFailed'), this.i18n.t('common.dismiss'), { duration: 8000 });
    }
  }

  protected retry(): void {
    this.report.reload();
  }
}
