import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../core/i18n';
import { MoneyPipe } from '../core/money.pipe';
import { compareMoney, formatPercent, isNegative } from '../core/money';
import { TranslatePipe } from '../core/translate.pipe';
import { Casilla } from './casilla';
import { Boxes, IvaCasillas } from './casillas';
import { Modelo303 } from './reports-data';

/** What the Modelo 303 and the Modelo 390 share: the figures of one set of IVA operations. */
export type IvaFigures = Pick<
  Modelo303,
  | 'devengado'
  | 'total_devengado'
  | 'total_soportado_base'
  | 'total_soportado_deducible'
  | 'resultado'
  | 'operaciones_exentas'
  | 'operaciones_no_sujetas'
  | 'inversion_sujeto_pasivo_ingresos'
  | 'inversion_sujeto_pasivo_gastos'
>;

/** The rates AEAT's form has its own boxes for, in its order. */
const FIXED_RATES = ['4', '10', '21'] as const;

interface RateRow {
  label: string;
  base: string;
  cuota: string;
  baseBoxes: Boxes;
  cuotaBoxes: Boxes;
}

/**
 * IVA figures in the order of AEAT's Modelo 303: devengado by rate, soportado deducible as
 * one base and cuota, the resultado, then the operations that carry no IVA. Everything shown
 * is the backend's value. The one thing supplied here is a 0.00 / 0.00 for a fixed rate the
 * backend returned no line for, which only exists once the figures have arrived.
 */
@Component({
  selector: 'app-iva-summary',
  imports: [Casilla, MoneyPipe, TranslatePipe],
  templateUrl: './iva-summary.html',
  styleUrl: './iva-summary.scss',
})
export class IvaSummary {
  private readonly i18n = inject(I18n);

  readonly figures = input.required<IvaFigures>();
  /** Say whether the resultado is an amount to pay or to offset; the 390 is not a filing of its own. */
  readonly labelResult = input(true);
  /** Include the resultado row; the 303 shows it once, first, in its result card instead. */
  readonly showResult = input(true);
  /** The model's casillas (`casillas.ts`); without it no casilla is shown. */
  readonly casillas = input<IvaCasillas | undefined>(undefined);

  /** 4 %, 10 % and 21 % always, then every other rate the backend returned, as returned. */
  protected readonly devengadoRows = computed<RateRow[]>(() => {
    const lines = this.figures().devengado;
    const locale = this.i18n.locale();
    const boxesOf = (rate: string) => {
      const byRate = this.casillas()?.devengado ?? {};
      const key = Object.keys(byRate).find((candidate) => compareMoney(candidate, rate) === 0);
      return { baseBoxes: key === undefined ? [] : byRate[key].base, cuotaBoxes: key === undefined ? [] : byRate[key].cuota };
    };
    const fixed = FIXED_RATES.map((rate) => {
      const line = lines.find((candidate) => compareMoney(candidate.rate, rate) === 0);
      return {
        label: formatPercent(rate, locale),
        base: line?.base ?? '0.00',
        cuota: line?.cuota ?? '0.00',
        ...boxesOf(rate),
      };
    });
    const others = lines
      .filter((line) => !FIXED_RATES.some((rate) => compareMoney(line.rate, rate) === 0))
      .map((line) => ({
        label: formatPercent(line.rate, locale),
        base: line.base,
        cuota: line.cuota,
        ...boxesOf(line.rate),
      }));
    return [...fixed, ...others];
  });

  /** Only a label, as a translation key: the value shown is always the backend's string. */
  protected readonly resultLabel = computed(() => {
    if (!this.labelResult()) {
      return undefined;
    }
    const resultado = this.figures().resultado;
    if (isNegative(resultado)) {
      return 'iva.toOffset';
    }
    return compareMoney(resultado, '0') === 0 ? undefined : 'iva.toPay';
  });
}
