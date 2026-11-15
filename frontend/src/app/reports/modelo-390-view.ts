import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { EntityContext } from '../core/entity-context';
import { MoneyPipe } from '../core/money.pipe';
import { TranslatePipe } from '../core/translate.pipe';
import { compareMoney } from '../core/money';
import { M390_CASILLAS } from './casillas';
import { IvaSummary } from './iva-summary';
import { PeriodSelector } from './period-selector';
import { defaultPeriod } from './period';
import { ReportsData } from './reports-data';

@Component({
  selector: 'app-modelo-390-view',
  imports: [MatButtonModule, MatProgressSpinnerModule, IvaSummary, MoneyPipe, PeriodSelector, TranslatePipe],
  templateUrl: './modelo-390-view.html',
  styleUrl: './modelo-390-view.scss',
})
export class Modelo390View {
  private readonly entities = inject(EntityContext);
  private readonly reports = inject(ReportsData);

  /** The selector edits a period; only its year matters here, the quarter control is hidden. */
  protected readonly period = signal(defaultPeriod());
  private readonly year = computed(() => this.period().year);

  protected readonly casillas = M390_CASILLAS;

  /** Re-requested when the entity or year changes; the previous request is cancelled. */
  protected readonly report = this.reports.modelo390(() => this.entities.selected()?.id, this.year);

  /** Shown only once the figures have arrived for the current selection; never zeros as a placeholder. */
  protected readonly summary = computed(() => (this.report.hasValue() ? this.report.value() : undefined));

  /** Whether the backend reports reverse-charge gastos, whose IVA the app does not self-assess. */
  protected readonly reverseCharge = computed(() => {
    const summary = this.summary();
    return summary !== undefined && compareMoney(summary.inversion_sujeto_pasivo_gastos, '0.00') !== 0;
  });

  protected readonly failed = computed(() => this.report.status() === 'error');

  protected retry(): void {
    this.report.reload();
  }
}
