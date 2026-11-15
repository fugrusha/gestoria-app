import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { EntityContext } from '../core/entity-context';
import { MoneyPipe } from '../core/money.pipe';
import { TranslatePipe } from '../core/translate.pipe';
import { Casilla } from './casilla';
import { Box, M130_CASILLAS } from './casillas';
import { PeriodSelector } from './period-selector';
import { QUARTER_END, QUARTER_START, defaultPeriod } from './period';
import { Modelo130, ReportsData } from './reports-data';

interface Figure {
  /** Translation key. */
  label: string;
  value: string;
  total: boolean;
  /** A breakdown of the figure above it, not an additional one. */
  nested: boolean;
  /** AEAT's casilla for this figure, when `casillas.ts` has a verified one. */
  casilla: Box | undefined;
}

/** The figures in the order of AEAT's Modelo 130; each is labelled by `m130.<backend field>`. */
const FIGURES: ReadonlyArray<{ field: keyof Modelo130; total?: boolean; nested?: boolean }> = [
  { field: 'ingresos_computables' },
  { field: 'gastos_deducibles' },
  { field: 'amortizaciones', nested: true },
  { field: 'rendimiento_neto' },
  { field: 'deduccion_dificil_justificacion' },
  { field: 'gastos_casilla_02' },
  { field: 'rendimiento_casilla_03' },
  { field: 'base_pago_fraccionado' },
  { field: 'pago_fraccionado' },
  { field: 'retenciones_soportadas' },
  { field: 'pagos_trimestres_anteriores' },
  { field: 'a_ingresar', total: true },
];

@Component({
  selector: 'app-modelo-130-view',
  imports: [Casilla, MatButtonModule, MatProgressSpinnerModule, MoneyPipe, PeriodSelector, TranslatePipe],
  templateUrl: './modelo-130-view.html',
  styleUrl: './modelo-130-view.scss',
})
export class Modelo130View {
  private readonly entities = inject(EntityContext);
  private readonly reports = inject(ReportsData);

  protected readonly period = signal(defaultPeriod());
  /** Year to date: from 1 January to the end of the chosen quarter. */
  protected readonly scope = computed(() => {
    const { year, quarter } = this.period();
    return { start: `${QUARTER_START[1]}/${year}`, end: `${QUARTER_END[quarter]}/${year}` };
  });

  /** Re-requested when the entity or period changes; the previous request is cancelled. */
  protected readonly report = this.reports.modelo130(() => this.entities.selected()?.id, this.period);

  /** Figures are shown only once they have arrived for the current selection; never zeros as a placeholder. */
  protected readonly figures = computed<Figure[] | undefined>(() => {
    if (!this.report.hasValue()) {
      return undefined;
    }
    const summary = this.report.value();
    return FIGURES.map(({ field, total, nested }) => ({
      label: `m130.${field}`,
      value: summary[field],
      total: total ?? false,
      nested: nested ?? false,
      casilla: M130_CASILLAS[field],
    }));
  });

  protected readonly failed = computed(() => this.report.status() === 'error');

  protected retry(): void {
    this.report.reload();
  }
}
