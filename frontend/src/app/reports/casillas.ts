import { Modelo130 } from './reports-data';

/**
 * Which AEAT casilla (box) each figure of the Modelo 130, 303 and 390 views goes into.
 *
 * Every number below is one `ai-docs/casilla-research.md` marks verified for that exact figure; a
 * figure with no entry is shown with no casilla. The 303 and the 390 number differently, so they
 * never share a constant. A number that changes in a later year is a data edit here.
 */

/** A casilla as AEAT writes it: the 130's carry a leading zero (`01`), the 303's and 390's do not. */
export type Box = string | number;

/** The boxes beside one figure; the 303's soportado cuota is both 29 and 45. */
export type Boxes = readonly Box[];

/** Modelo 130, section I, estimación directa (research: section 1, AEAT-130). Keyed by backend field. */
export const M130_CASILLAS: Readonly<Partial<Record<keyof Modelo130, Box>>> = {
  ingresos_computables: '01',
  gastos_casilla_02: '02',
  rendimiento_casilla_03: '03',
  pago_fraccionado: '04',
  pagos_trimestres_anteriores: '05',
  retenciones_soportadas: '06',
  a_ingresar: '07',
};

/** The boxes of the IVA figures one model shows; every field is optional (no entry, no casilla). */
export interface IvaCasillas {
  /** Devengado by rate, keyed by the rate as the backend writes it (`'21'`), matched by value. */
  devengado: Readonly<Record<string, { base: Boxes; cuota: Boxes }>>;
  totalDevengado?: Boxes;
  soportadoBase?: Boxes;
  soportadoCuota?: Boxes;
  /** Reverse-charge incomes, a base. */
  ispIngresos?: Boxes;
  resultado?: Boxes;
}

/**
 * Modelo 303, régimen general (research: section 2, AEAT-303-1T, AEAT-303-2T, PRE303-CALC). The
 * devengado pairs are base / cuota; 28 is the full base ("sin prorratear"), 29 and 45 are the same cuota
 * because the app computes no other deduction. Exempt, non-subject and reverse-charge gastos have none.
 */
export const M303_CASILLAS: IvaCasillas = {
  devengado: {
    '0': { base: [150], cuota: [152] },
    '4': { base: [1], cuota: [3] },
    '5': { base: [154], cuota: [155] },
    '10': { base: [4], cuota: [6] },
    '21': { base: [7], cuota: [9] },
  },
  totalDevengado: [27],
  soportadoBase: [28],
  soportadoCuota: [29, 45],
  ispIngresos: [122],
  resultado: [71],
};

/**
 * Modelo 390, exercise 2025 (research: section 3, AEAT-390). Only the total devengado and the resultado
 * are verified; the rate and soportado casillas of the 390 are not, so they stay unlabelled. Never put a
 * 303 number here.
 */
export const M390_CASILLAS: IvaCasillas = {
  devengado: {},
  totalDevengado: [47],
  resultado: [86],
};
