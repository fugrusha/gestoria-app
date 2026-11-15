import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader, manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonToggleGroupHarness } from '@angular/material/button-toggle/testing';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { TokenStore } from '../core/token-store';
import { Modelo130View } from './modelo-130-view';
import { defaultPeriod } from './period';
import { Modelo130 } from './reports-data';
import { LOCALE_KEY } from '../core/storage-keys';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

/** Deliberately not self-consistent (net income is not income minus expenses): any client-side recomputation would show. */
const FIXTURE: Modelo130 = {
  period: '2026-T2',
  ingresos_computables: '2000.00',
  gastos_deducibles: '200.00',
  amortizaciones: '75.07',
  rendimiento_neto: '1111.11',
  deduccion_dificil_justificacion: '90.01',
  gastos_casilla_02: '290.02',
  rendimiento_casilla_03: '1709.98',
  base_pago_fraccionado: '1710.02',
  pago_fraccionado: '342.03',
  retenciones_soportadas: '300.04',
  pagos_trimestres_anteriores: '21.05',
  a_ingresar: '21.06',
};

const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
};

describe('Modelo130View', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<Modelo130View>;
  let loader: HarnessLoader;
  let root: HTMLElement;

  const report = (entityId: string) =>
    backend.expectOne((req) => req.url === `/api/v1/entities/${entityId}/reports/modelo-130`);
  const quarterOf = (req: TestRequest) => Number(req.request.params.get('quarter'));
  const yearOf = (req: TestRequest) => Number(req.request.params.get('year'));

  /** Opens the view for entity "a" and returns its pending report request. */
  async function open(): Promise<TestRequest> {
    TestBed.inject(TokenStore).set('tok');
    const entities = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush([entity('a'), entity('b')]);
    await settle();
    expect(entities.selected()?.id).toBe('a');

    fixture = TestBed.createComponent(Modelo130View);
    loader = TestbedHarnessEnvironment.loader(fixture);
    root = fixture.nativeElement;
    await settle();
    return report('a');
  }

  async function flush(req: TestRequest, summary: Modelo130): Promise<void> {
    req.flush(summary);
    await settle();
    await fixture.whenStable();
  }

  /** The quarter toggle labelled `text`, e.g. "Q3". */
  const quarterToggle = async (text: string) =>
    (await loader.getHarness(MatButtonToggleGroupHarness)).getToggles({ text }).then(([toggle]) => toggle);

  const rowsText = () =>
    [...root.querySelectorAll('table.figures tr')].map((row) => [row.querySelector('th')!.textContent!.trim(), row.querySelector('td.amount')!.textContent!.trim()]);

  /** The casilla shown beside a figure, as the visible `[NN]` text, or undefined when there is none. */
  const casillaOf = (label: string) =>
    [...root.querySelectorAll('table.figures tr')]
      .find((row) => row.querySelector('th')!.textContent!.trim() === label)!
      .querySelector('td.box [aria-hidden]')?.textContent;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('requests the current year and quarter by default', async () => {
    const req = await open();
    const { year, quarter } = defaultPeriod();
    expect(yearOf(req)).toBe(year);
    expect(quarterOf(req)).toBe(quarter);
    await flush(req, FIXTURE);
  });

  it('shows all twelve figures in AEAT order, exactly as the backend returned them', async () => {
    await flush(await open(), FIXTURE);

    expect(rowsText()).toEqual([
      ['Ingresos computables', '2,000.00'],
      ['Gastos deducibles', '200.00'],
      ['De los cuales, amortizaciones', '75.07'],
      ['Rendimiento neto', '1,111.11'],
      ['Gastos de difícil justificación (5%)', '90.01'],
      ['Total gastos, incl. difícil justificación', '290.02'],
      ['Rendimiento (ingresos − gastos)', '1,709.98'],
      ['Base del pago fraccionado', '1,710.02'],
      ['Pago fraccionado (20%)', '342.03'],
      ['Retenciones soportadas', '300.04'],
      ['Pagos de trimestres anteriores', '21.05'],
      ['A ingresar', '€21.06'],
    ]);
  });

  it('shows amortizaciones as a breakdown of gastos deducibles, not as an extra deduction', async () => {
    await flush(await open(), FIXTURE);

    const rows = [...root.querySelectorAll('table.figures tr')];
    const gastos = rows.findIndex((row) => row.querySelector('th')!.textContent!.trim() === 'Gastos deducibles');
    expect(rows[gastos].classList).not.toContain('nested');
    expect(rows[gastos + 1].querySelector('th')!.textContent!.trim()).toBe('De los cuales, amortizaciones');
    expect(rows[gastos + 1].classList).toContain('nested');
    // gastos deducibles is the backend's total (it already includes the amortization), never gastos + amortizaciones
    expect(root.textContent).toContain('200.00');
    expect(root.textContent).not.toContain('275.07');
  });

  it('does not derive or adjust any figure in the browser', async () => {
    await flush(await open(), FIXTURE);
    // 2000.00 - 200.00 would be 1800.00; the inconsistent fixture shows the backend's value is used as is
    expect(root.textContent).toContain('1,111.11');
    expect(root.textContent).not.toContain('1,800.00');
  });

  it('shows zero and negative values as returned', async () => {
    await flush(await open(), { ...FIXTURE, rendimiento_neto: '-50.00', a_ingresar: '0.00', pago_fraccionado: '0.00' });
    const rows = Object.fromEntries(rowsText());
    expect(rows['Rendimiento neto']).toBe('\u221250.00');
    expect(rows['A ingresar']).toBe('€0.00');
    expect(rows['Pago fraccionado (20%)']).toBe('0.00');
  });

  it('states that it is year to date and a draft', async () => {
    await flush(await open(), FIXTURE);
    const text = root.textContent!;
    expect(text).toContain(`Year to date: 01/01/${defaultPeriod().year} to`);
    expect(text).toContain('draft');
    expect(text).toContain('not a filed return');
  });

  it('shows a spinner and no amounts while loading', async () => {
    const req = await open();
    expect(root.querySelector('mat-spinner')).not.toBeNull();
    expect(root.querySelector('table.figures')).toBeNull();
    expect(root.textContent).not.toMatch(/\d+\.\d{2}/);
    await flush(req, FIXTURE);
  });

  it('shows an error with retry, not zeros, when the request fails, and recovers on retry', async () => {
    const req = await open();
    req.flush({}, { status: 500, statusText: 'Server Error' });
    await settle();
    await fixture.whenStable();

    expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be loaded');
    expect(root.querySelector('table.figures')).toBeNull();
    expect(root.textContent).not.toMatch(/\d+\.\d{2}/);

    [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Retry')!.click();
    await settle();
    await flush(backend.expectOne((r) => r.url.endsWith('/reports/modelo-130')), FIXTURE);
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(rowsText().length).toBe(12);
  });

  it('never shows the previous period\'s figures under the new quarter', async () => {
    const first = await open();
    const { year } = defaultPeriod();
    await flush(first, FIXTURE);

    const target = defaultPeriod().quarter === 3 ? 'Q4' : 'Q3';
    // picking a quarter fires a request; the harness must not wait for it to settle
    await manualChangeDetection(async () => (await quarterToggle(target)).check());
    await settle();

    // the new request is in flight: the old figures are gone and nothing stands in for them
    expect(root.querySelector('mat-spinner')).not.toBeNull();
    expect(root.querySelector('table.figures')).toBeNull();
    expect(root.textContent).not.toContain('1,111.11');

    const next = report('a');
    expect(yearOf(next)).toBe(year);
    expect(quarterOf(next)).toBe(Number(target.slice(1)));
    await flush(next, { ...FIXTURE, period: `${year}-T${target.slice(1)}`, a_ingresar: '77.00' });
    expect(Object.fromEntries(rowsText())['A ingresar']).toBe('€77.00');
  });

  it('cancels a slow request when the period changes, so a late reply cannot replace newer figures', async () => {
    const slow = await open(); // still unanswered when the period changes

    // manual mode: the harness must not wait for the pending request to settle
    await manualChangeDetection(async () => {
      await (await quarterToggle(defaultPeriod().quarter === 1 ? 'Q2' : 'Q1')).check();
    });
    await settle();

    expect(slow.cancelled).toBe(true);
    await flush(report('a'), { ...FIXTURE, a_ingresar: '5.00' });
    expect(Object.fromEntries(rowsText())['A ingresar']).toBe('€5.00');
  });

  it('shows the same period for the newly selected entity and drops the previous entity\'s figures', async () => {
    const entities = TestBed.inject(EntityContext);
    const first = await open();
    const { year, quarter } = { year: yearOf(first), quarter: quarterOf(first) };
    await flush(first, FIXTURE);

    entities.select('b');
    await settle();

    expect(root.querySelector('table.figures')).toBeNull();
    const next = report('b');
    expect(yearOf(next)).toBe(year);
    expect(quarterOf(next)).toBe(quarter);
    await flush(next, { ...FIXTURE, a_ingresar: '9.99' });
    expect(Object.fromEntries(rowsText())['A ingresar']).toBe('€9.99');
  });

  it('reads in Spanish by default: labels, grouping, euro sign and the draft notice', async () => {
    localStorage.removeItem(LOCALE_KEY);
    await flush(await open(), FIXTURE);

    const rows = rowsText();
    expect(rows[0]).toEqual(['Ingresos computables', '2.000,00']);
    expect(rows[4]).toEqual(['Gastos de difícil justificación (5\u00a0%)', '90,01']);
    expect(rows[6]).toEqual(['Rendimiento (ingresos − gastos)', '1.709,98']);
    expect(rows[11]).toEqual(['A ingresar', '21,06\u00a0€']);
    expect(root.textContent).toContain('Acumulado del año');
    expect(root.textContent).toContain('borrador');
    expect(root.textContent).toContain('Los pagos de trimestres anteriores (casilla 05) se recalculan');
    expect(root.textContent).toContain('A ingresar es la casilla 07. El importe final es la casilla 19');
    expect(root.textContent).toContain('casillas 13, 15, 16 y 18');
  });

  it('shows the verified casilla beside seven figures and none beside the others', async () => {
    await flush(await open(), FIXTURE);

    expect(casillaOf('Ingresos computables')).toBe('[01]');
    expect(casillaOf('Total gastos, incl. difícil justificación')).toBe('[02]');
    expect(casillaOf('Rendimiento (ingresos − gastos)')).toBe('[03]');
    expect(casillaOf('Pago fraccionado (20%)')).toBe('[04]');
    expect(casillaOf('Pagos de trimestres anteriores')).toBe('[05]');
    expect(casillaOf('Retenciones soportadas')).toBe('[06]');
    expect(casillaOf('A ingresar')).toBe('[07]');
    for (const label of [
      'Gastos deducibles',
      'De los cuales, amortizaciones',
      'Rendimiento neto',
      'Gastos de difícil justificación (5%)',
      'Base del pago fraccionado',
    ]) {
      expect(casillaOf(label), label).toBeUndefined();
    }
  });

  it('announces a casilla as text with the figure, not through colour or a tooltip', async () => {
    await flush(await open(), FIXTURE);
    const cell = [...root.querySelectorAll('table.figures tr')][0].querySelector('td.box')!;
    expect(cell.textContent).toContain('Casilla 01');
    expect(cell.querySelector('.visually-hidden')).not.toBeNull();
  });

  it('shows a loss as negative beside casilla 03 while the base shows 0.00', async () => {
    await flush(await open(), {
      ...FIXTURE,
      gastos_casilla_02: '300.00',
      rendimiento_casilla_03: '-200.00',
      base_pago_fraccionado: '0.00',
    });
    const rows = Object.fromEntries(rowsText());
    expect(rows['Rendimiento (ingresos − gastos)']).toBe('\u2212200.00');
    expect(casillaOf('Rendimiento (ingresos − gastos)')).toBe('[03]');
    expect(rows['Base del pago fraccionado']).toBe('0.00');
    expect(casillaOf('Base del pago fraccionado')).toBeUndefined();
  });

  it('says casilla 05 is recomputed and that the amount to pay is 07, not the final 19', async () => {
    await flush(await open(), FIXTURE);
    const notice = root.querySelector('.notice')!.textContent!;
    expect(notice).toContain('Pagos de trimestres anteriores (casilla 05) are recomputed from your ledgers');
    expect(notice).toContain('may differ from what you actually filed');
    expect(notice).toContain('A ingresar is casilla 07. The final amount is casilla 19');
    expect(notice).toContain('casillas 13, 15, 16 and 18');
    expect(notice).toContain('those reductions are not applied');
  });

  it('shows no casilla while loading or failed', async () => {
    const req = await open();
    expect(root.querySelector('.casilla')).toBeNull();
    req.flush({}, { status: 500, statusText: 'Server Error' });
    await settle();
    await fixture.whenStable();
    expect(root.querySelector('.casilla')).toBeNull();
  });
});
