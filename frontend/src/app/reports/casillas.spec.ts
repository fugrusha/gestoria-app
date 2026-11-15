import { describe, expect, it } from 'vitest';
import { M130_CASILLAS, M303_CASILLAS, M390_CASILLAS, Boxes } from './casillas';

/** Every number below is copied from the change's spec deltas (`openspec/changes/add-casilla-column`). */
describe('casilla mappings', () => {
  it('maps the Modelo 130 figures to casillas 01 to 07 and nothing else', () => {
    expect(M130_CASILLAS).toEqual({
      ingresos_computables: '01',
      gastos_casilla_02: '02',
      rendimiento_casilla_03: '03',
      pago_fraccionado: '04',
      pagos_trimestres_anteriores: '05',
      retenciones_soportadas: '06',
      a_ingresar: '07',
    });
  });

  it('maps the Modelo 303 rows to the verified casillas', () => {
    expect(M303_CASILLAS).toEqual({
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
    });
  });

  it('maps only the total devengado and the resultado of the Modelo 390', () => {
    expect(M390_CASILLAS).toEqual({ devengado: {}, totalDevengado: [47], resultado: [86] });
  });

  it('shares no number between the 303 and the 390', () => {
    const numbers = (value: unknown): Boxes =>
      typeof value === 'number' || typeof value === 'string'
        ? [value]
        : Object.values(value as object).flatMap(numbers);
    const in303 = new Set(numbers(M303_CASILLAS).map(String));
    expect(numbers(M390_CASILLAS).filter((box) => in303.has(String(box)))).toEqual([]);
  });
});
