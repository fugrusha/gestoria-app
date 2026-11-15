import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader, manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { TokenStore } from '../core/token-store';
import { Modelo390View } from './modelo-390-view';
import { Modelo303, Modelo390 } from './reports-data';
import { LOCALE_KEY } from '../core/storage-keys';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

const quarter303 = (period: string, resultado: string): Modelo303 => ({
  period,
  devengado: [],
  soportado: [],
  total_devengado: '0.00',
  total_soportado_base: '0.00',
  total_soportado_deducible: '0.00',
  resultado,
  operaciones_exentas: '0.00',
  operaciones_no_sujetas: '0.00',
  inversion_sujeto_pasivo_ingresos: '0.00',
  inversion_sujeto_pasivo_gastos: '0.00',
});

/** Deliberately not self-consistent (totals are not the sum of their parts): any client-side summing would show. */
const FIXTURE: Modelo390 = {
  year: 2026,
  devengado: [
    { rate: '10.00', base: '2200.00', cuota: '220.00' },
    { rate: '21.00', base: '1000.00', cuota: '210.00' },
  ],
  soportado: [{ rate: '10.00', base: '200.00', cuota: '20.00' }],
  total_devengado: '999.99',
  total_soportado_base: '600.07',
  total_soportado_deducible: '100.03',
  resultado: '210.00',
  operaciones_exentas: '800.00',
  operaciones_no_sujetas: '250.00',
  inversion_sujeto_pasivo_ingresos: '300.00',
  inversion_sujeto_pasivo_gastos: '400.00',
  trimestres: [
    quarter303('2026-T1', '100.00'),
    quarter303('2026-T2', '50.00'),
    quarter303('2026-T3', '-20.00'),
    quarter303('2026-T4', '70.00'),
  ],
};

const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
};

/** A cell's amount text, without the casilla shown beside it (the casillas have their own tests). */
const amountOf = (cell: Element): string => {
  const copy = cell.cloneNode(true) as Element;
  copy.querySelectorAll('.casilla').forEach((casilla) => casilla.remove());
  return copy.textContent!.trim();
};

describe('Modelo390View', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<Modelo390View>;
  let loader: HarnessLoader;
  let root: HTMLElement;

  const report = (entityId: string) =>
    backend.expectOne((req) => req.url === `/api/v1/entities/${entityId}/reports/modelo-390`);
  const yearOf = (req: TestRequest) => Number(req.request.params.get('year'));

  /** Opens the view for entity "a" and returns its pending report request. */
  async function open(): Promise<TestRequest> {
    TestBed.inject(TokenStore).set('tok');
    const entities = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush([entity('a'), entity('b')]);
    await settle();
    expect(entities.selected()?.id).toBe('a');

    fixture = TestBed.createComponent(Modelo390View);
    loader = TestbedHarnessEnvironment.loader(fixture);
    root = fixture.nativeElement;
    await settle();
    return report('a');
  }

  async function flush(req: TestRequest, summary: Modelo390): Promise<void> {
    req.flush(summary);
    await settle();
    await fixture.whenStable();
  }

  const cellsOf = (table: string, name: string) => {
    const row = [...root.querySelectorAll(`${table} tbody tr`)].find((r) => r.querySelector('th')!.textContent!.replace(/\s+/g, ' ').trim().startsWith(name));
    expect(row, `row "${name}"`).toBeDefined();
    return [...row!.querySelectorAll('td')].map(amountOf);
  };
  const annual = (name: string) => cellsOf('app-iva-summary table', name);
  const quarters = () =>
    [...root.querySelectorAll('table.quarters tbody tr')].map((r) => [r.querySelector('th')!.textContent!.trim(), r.querySelector('td')!.textContent!.trim()]);

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('requests the current year by default, with no quarter, and offers no quarter control', async () => {
    const req = await open();
    expect(yearOf(req)).toBe(new Date().getFullYear());
    expect(req.request.params.has('quarter')).toBe(false);
    // flush first: a harness call waits for pending requests
    await flush(req, FIXTURE);
    expect((await loader.getAllHarnesses(MatSelectHarness)).length).toBe(1);
    expect(root.querySelector('mat-button-toggle-group')).toBeNull();
  });

  it('shows the annual figures in the 303 layout, exactly as the backend returned them', async () => {
    await flush(await open(), FIXTURE);

    expect(annual('10%')).toEqual(['2,200.00', '220.00']);
    expect(annual('21%')).toEqual(['1,000.00', '210.00']);
    expect(annual('4%')).toEqual(['0.00', '0.00']);
    expect(annual('Total devengado')).toEqual(['', '999.99']);
    expect(annual('Operaciones interiores')).toEqual(['600.07', '100.03']);
    expect(annual('Resultado')).toEqual(['', '210.00']);
    expect(annual('Exentas')).toEqual(['800.00', '']);
  });

  it('shows another rate as its own row', async () => {
    await flush(await open(), { ...FIXTURE, devengado: [{ rate: '7.00', base: '100.00', cuota: '7.00' }] });
    expect(annual('7%')).toEqual(['100.00', '7.00']);
  });

  it('shows the four quarterly results, a negative one as negative', async () => {
    await flush(await open(), FIXTURE);
    expect(quarters()).toEqual([
      ['Q1', '100.00'],
      ['Q2', '50.00'],
      ['Q3', '\u221220.00'],
      ['Q4', '70.00'],
    ]);
    expect(root.textContent).toContain('sum of these four quarters');
  });

  it('shows empty quarters with the zeros the backend returns', async () => {
    await flush(await open(), {
      ...FIXTURE,
      resultado: '210.00',
      trimestres: [quarter303('2026-T1', '0.00'), quarter303('2026-T2', '210.00'), quarter303('2026-T3', '0.00'), quarter303('2026-T4', '0.00')],
    });
    expect(quarters()).toEqual([
      ['Q1', '0.00'],
      ['Q2', '210.00'],
      ['Q3', '0.00'],
      ['Q4', '0.00'],
    ]);
  });

  it('does not sum or derive anything in the browser', async () => {
    await flush(await open(), FIXTURE);
    // the quarters add up to 200.00 and the rate rows to 430.00, and the backend's values are shown regardless
    expect(root.textContent).not.toMatch(/(?<![\d.,])200\.00/);
    expect(root.textContent).not.toContain('430.00');
    expect(annual('Resultado')).toEqual(['', '210.00']);
  });

  it('does not label the annual resultado as an amount to pay or to offset', async () => {
    await flush(await open(), FIXTURE);
    expect(root.textContent).not.toContain('to pay');
    expect(root.textContent).not.toContain('to offset');
  });

  it('states that it is the sum of the quarterly 303, does not cover every box, and is a draft', async () => {
    await flush(await open(), FIXTURE);
    const text = root.textContent!;
    expect(text).toContain('sum of the year’s four quarterly Modelo 303');
    expect(text).toContain('not derived from the ledgers are not covered');
    expect(text).toContain('draft');
    expect(text).toContain('not a filed return');
  });

  it('shows a spinner and no rows, quarters or amounts while loading', async () => {
    const req = await open();
    expect(root.querySelector('mat-spinner')).not.toBeNull();
    expect(root.querySelector('table')).toBeNull();
    expect(root.textContent).not.toMatch(/\d+\.\d{2}/);
    await flush(req, FIXTURE);
  });

  it('shows an error with retry, not zeros or rows, when the request fails, and recovers on retry', async () => {
    const req = await open();
    req.flush({}, { status: 500, statusText: 'Server Error' });
    await settle();
    await fixture.whenStable();

    expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be loaded');
    expect(root.querySelector('table')).toBeNull();
    expect(root.textContent).not.toMatch(/\d+\.\d{2}/);

    [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Retry')!.click();
    await settle();
    await flush(backend.expectOne((r) => r.url.endsWith('/reports/modelo-390')), FIXTURE);
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(quarters().length).toBe(4);
  });

  it('never shows the previous year\'s figures under the new year', async () => {
    const first = await open();
    const year = yearOf(first);
    await flush(first, FIXTURE);

    const [select] = await loader.getAllHarnesses(MatSelectHarness);
    await select.open();
    // picking a year fires a request; the harness must not wait for it to settle
    await manualChangeDetection(() => select.clickOptions({ text: String(year - 1) }));
    await settle();

    expect(root.querySelector('mat-spinner')).not.toBeNull();
    expect(root.querySelector('table')).toBeNull();
    expect(root.textContent).not.toContain('999.99');

    const next = report('a');
    expect(yearOf(next)).toBe(year - 1);
    await flush(next, { ...FIXTURE, year: year - 1, resultado: '77.00' });
    expect(annual('Resultado')).toEqual(['', '77.00']);
  });

  it('shows the same year for the newly selected entity and drops the previous entity\'s figures', async () => {
    const entities = TestBed.inject(EntityContext);
    const first = await open();
    const year = yearOf(first);
    await flush(first, FIXTURE);

    entities.select('b');
    await settle();

    expect(root.querySelector('table')).toBeNull();
    const next = report('b');
    expect(yearOf(next)).toBe(year);
    await flush(next, { ...FIXTURE, resultado: '9.99' });
    expect(annual('Resultado')).toEqual(['', '9.99']);
  });

  /** Every casilla shown in the annual table, as `[row label, boxes]` for the rows that have one. */
  const annualCasillas = () =>
    [...root.querySelectorAll('app-iva-summary tbody tr')]
      .map((row) => [
        row.querySelector('th')!.textContent!.replace(/\s+/g, ' ').trim(),
        [...row.querySelectorAll('.casilla [aria-hidden]')].map((box) => box.textContent),
      ] as const)
      .filter(([, boxes]) => boxes.length > 0);

  it('shows casilla 47 beside the total devengado and 86 beside the resultado, and no other casilla', async () => {
    await flush(await open(), FIXTURE);
    expect(annualCasillas()).toEqual([
      ['Total devengado', ['[47]']],
      ['Resultado', ['[86]']],
    ]);
    expect(root.querySelector('table.quarters .casilla')).toBeNull();
  });

  it('shows none of the Modelo 303 casillas on the rate rows, which have no verified 390 casilla', async () => {
    await flush(await open(), FIXTURE);
    for (const rate of ['4%', '10%', '21%']) {
      expect(annualCasillas().map(([name]) => name)).not.toContain(rate);
    }
    const shown = new Set(annualCasillas().flatMap(([, boxes]) => boxes));
    for (const box of ['[1]', '[3]', '[4]', '[6]', '[7]', '[9]', '[27]', '[28]', '[29]', '[45]', '[71]', '[122]']) {
      expect(shown.has(box), box).toBe(false);
    }
  });

  it('announces a casilla as text with the figure', async () => {
    await flush(await open(), FIXTURE);
    const casilla = root.querySelector('app-iva-summary .casilla')!;
    expect(casilla.textContent).toContain('Casilla 47');
  });

  it('shows no casilla while loading or after a failure', async () => {
    const req = await open();
    expect(root.querySelector('.casilla')).toBeNull();
    req.flush({}, { status: 500, statusText: 'Server Error' });
    await settle();
    await fixture.whenStable();
    expect(root.querySelector('.casilla')).toBeNull();
  });

  it('always says when casilla 86 differs from the resultado', async () => {
    await flush(await open(), { ...FIXTURE, inversion_sujeto_pasivo_gastos: '0.00' });
    const text = root.textContent!;
    expect(text).toContain('sum of the four quarterly Modelo 303 results');
    expect(text).toContain('equals casilla 86 only when there is no compensation from the previous year (85)');
    expect(text).toContain('customs IVA (659)');
    expect(text).toContain('regularisation (658)');
  });

  it('notes that casilla 47 excludes self-assessed IVA only when there are reverse-charge gastos', async () => {
    await flush(await open(), { ...FIXTURE, inversion_sujeto_pasivo_gastos: '400.00' });
    expect(root.textContent).toContain('casilla 47) does not include IVA self-assessed');
  });

  it('hides the reverse-charge note when there are none', async () => {
    await flush(await open(), { ...FIXTURE, inversion_sujeto_pasivo_gastos: '0.00' });
    expect(root.textContent).not.toContain('self-assessed');
  });

  it('reads in Spanish by default, with the year-only period control', async () => {
    localStorage.removeItem(LOCALE_KEY);
    await flush(await open(), FIXTURE);

    expect(annual('10 %')).toEqual(['2.200,00', '220,00']);
    expect(annual('Resultado')).toEqual(['', '210,00']);
    expect(root.textContent).toContain('Resumen anual de');
    expect(root.textContent).toContain('Coincide con la casilla 86 solo si no hay compensación del año anterior (85)');
    expect(root.textContent).toContain('no incluye el IVA autoliquidado');
    expect(root.textContent).toContain('Resultado por trimestre');
    expect(quarters().map(([quarter]) => quarter)).toEqual(['1T', '2T', '3T', '4T']);
    expect(root.querySelector('mat-label')?.textContent).toContain('Ejercicio');
  });
});
