import { Clipboard } from '@angular/cdk/clipboard';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { EntityContext } from '../core/entity-context';
import { I18n } from '../core/i18n';
import { compareMoney, formatAeat, isNegative } from '../core/money';
import { MoneyPipe } from '../core/money.pipe';
import { TranslatePipe } from '../core/translate.pipe';
import { Casilla } from './casilla';
import { M303_CASILLAS } from './casillas';
import { IvaSummary } from './iva-summary';
import { PeriodSelector } from './period-selector';
import { QUARTER_END, QUARTER_START, defaultPeriod } from './period';
import { ReportsData } from './reports-data';

type Outcome = 'pay' | 'offset' | 'zero';

@Component({
  selector: 'app-modelo-303-view',
  imports: [Casilla, MatButtonModule, MatIconModule, MatProgressSpinnerModule, IvaSummary, MoneyPipe, PeriodSelector, TranslatePipe],
  templateUrl: './modelo-303-view.html',
  styleUrl: './modelo-303-view.scss',
})
export class Modelo303View {
  private readonly entities = inject(EntityContext);
  private readonly reports = inject(ReportsData);
  private readonly clipboard = inject(Clipboard);
  private readonly snackBar = inject(MatSnackBar);
  private readonly i18n = inject(I18n);

  protected readonly casillas = M303_CASILLAS;

  protected readonly period = signal(defaultPeriod());
  protected readonly scope = computed(() => {
    const { year, quarter } = this.period();
    return { start: `${QUARTER_START[quarter]}/${year}`, end: `${QUARTER_END[quarter]}/${year}` };
  });

  /** Re-requested when the entity or period changes; the previous request is cancelled. */
  protected readonly report = this.reports.modelo303(() => this.entities.selected()?.id, this.period);

  /** Shown only once the figures have arrived for the current selection; never zeros as a placeholder. */
  protected readonly summary = computed(() => (this.report.hasValue() ? this.report.value() : undefined));

  /** What the resultado means for the filing, read from its sign; the amount shown is the backend's. */
  protected readonly outcome = computed<Outcome | undefined>(() => {
    const summary = this.summary();
    if (summary === undefined) {
      return undefined;
    }
    if (isNegative(summary.resultado)) {
      return 'offset';
    }
    return compareMoney(summary.resultado, '0') === 0 ? 'zero' : 'pay';
  });

  /** Whether the backend reports reverse-charge gastos, whose IVA the app does not self-assess. */
  protected readonly reverseCharge = computed(() => {
    const summary = this.summary();
    return summary !== undefined && compareMoney(summary.inversion_sujeto_pasivo_gastos, '0.00') !== 0;
  });

  /** Announced after a copy, so the effect is visible without a snackbar. */
  protected readonly copied = signal('');

  protected readonly failed = computed(() => this.report.status() === 'error');

  /** Copies the resultado in the format the Sede Electrónica takes, e.g. "1618,51". */
  protected copyResult(resultado: string): void {
    const value = formatAeat(resultado);
    if (this.clipboard.copy(value)) {
      this.copied.set(this.i18n.t('m303.copied', { value }));
    } else {
      this.copied.set('');
      this.snackBar.open(this.i18n.t('m303.copyFailed'), this.i18n.t('common.dismiss'), { duration: 8000 });
    }
  }

  protected retry(): void {
    this.report.reload();
  }
}
