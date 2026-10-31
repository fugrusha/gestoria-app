import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { EntityContext } from '../core/entity-context';
import { IvaSummary } from './iva-summary';
import { PeriodSelector } from './period-selector';
import { QUARTER_END, QUARTER_START, defaultPeriod } from './period';
import { ReportsData } from './reports-data';

@Component({
  selector: 'app-modelo-303-view',
  imports: [MatButtonModule, MatProgressSpinnerModule, IvaSummary, PeriodSelector],
  templateUrl: './modelo-303-view.html',
  styleUrl: './modelo-303-view.scss',
})
export class Modelo303View {
  private readonly entities = inject(EntityContext);
  private readonly reports = inject(ReportsData);

  protected readonly period = signal(defaultPeriod());
  protected readonly quarterStart = computed(() => QUARTER_START[this.period().quarter]);
  protected readonly quarterEnd = computed(() => QUARTER_END[this.period().quarter]);

  /** Re-requested when the entity or period changes; the previous request is cancelled. */
  protected readonly report = this.reports.modelo303(() => this.entities.selected()?.id, this.period);

  /** Shown only once the figures have arrived for the current selection; never zeros as a placeholder. */
  protected readonly summary = computed(() => (this.report.hasValue() ? this.report.value() : undefined));

  protected readonly failed = computed(() => this.report.status() === 'error');

  protected retry(): void {
    this.report.reload();
  }
}
