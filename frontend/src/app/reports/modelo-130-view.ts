import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { EntityContext } from '../core/entity-context';
import { MoneyPipe } from '../core/money.pipe';
import { PeriodSelector } from './period-selector';
import { QUARTER_END, defaultPeriod } from './period';
import { Modelo130, ReportsData } from './reports-data';

interface Figure {
  label: string;
  value: string;
  total: boolean;
  /** A breakdown of the figure above it, not an additional one. */
  nested: boolean;
}

/** The figures in the order of AEAT's Modelo 130, each labelled with the backend field that feeds it. */
const FIGURES: ReadonlyArray<{ label: string; field: keyof Modelo130; total?: boolean; nested?: boolean }> = [
  { label: 'Ingresos computables', field: 'ingresos_computables' },
  { label: 'Gastos deducibles', field: 'gastos_deducibles' },
  { label: 'De los cuales, amortizaciones', field: 'amortizaciones', nested: true },
  { label: 'Rendimiento neto', field: 'rendimiento_neto' },
  { label: 'Gastos de difícil justificación (5 %)', field: 'deduccion_dificil_justificacion' },
  { label: 'Base del pago fraccionado', field: 'base_pago_fraccionado' },
  { label: 'Pago fraccionado (20 %)', field: 'pago_fraccionado' },
  { label: 'Retenciones soportadas', field: 'retenciones_soportadas' },
  { label: 'Pagos de trimestres anteriores', field: 'pagos_trimestres_anteriores' },
  { label: 'A ingresar', field: 'a_ingresar', total: true },
];

@Component({
  selector: 'app-modelo-130-view',
  imports: [MatButtonModule, MatProgressSpinnerModule, MoneyPipe, PeriodSelector],
  templateUrl: './modelo-130-view.html',
  styleUrl: './modelo-130-view.scss',
})
export class Modelo130View {
  private readonly entities = inject(EntityContext);
  private readonly reports = inject(ReportsData);

  protected readonly period = signal(defaultPeriod());
  protected readonly quarterEnd = computed(() => QUARTER_END[this.period().quarter]);

  /** Re-requested when the entity or period changes; the previous request is cancelled. */
  protected readonly report = this.reports.modelo130(() => this.entities.selected()?.id, this.period);

  /** Figures are shown only once they have arrived for the current selection; never zeros as a placeholder. */
  protected readonly figures = computed<Figure[] | undefined>(() => {
    if (!this.report.hasValue()) {
      return undefined;
    }
    const summary = this.report.value();
    return FIGURES.map(({ label, field, total, nested }) => ({
      label,
      value: summary[field],
      total: total ?? false,
      nested: nested ?? false,
    }));
  });

  protected readonly failed = computed(() => this.report.status() === 'error');

  protected retry(): void {
    this.report.reload();
  }
}
