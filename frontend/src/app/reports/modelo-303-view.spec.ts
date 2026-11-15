import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader, manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Clipboard } from '@angular/cdk/clipboard';
import { vi } from 'vitest';
import { MatButtonToggleGroupHarness } from '@angular/material/button-toggle/testing';
import { MatSnackBarHarness } from '@angular/material/snack-bar/testing';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { TokenStore } from '../core/token-store';
import { Modelo303View } from './modelo-303-view';
import { defaultPeriod } from './period';
import { Modelo303 } from './reports-data';
import { LOCALE_KEY } from '../core/storage-keys';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

/** Deliberately not self-consistent (totals are not the sum of their rows): any client-side summing would show. */
const FIXTURE: Modelo303 = {
  period: '2026-T2',
  devengado: [
    { rate: '10.00', base: '500.00', cuota: '50.00' },
    { rate: '21.00', base: '1000.00', cuota: '210.00' },
  ],
  soportado: [{ rate: '21.00', base: '400.00', cuota: '84.00' }],
  total_devengado: '999.99',
  total_soportado_base: '600.07',
  total_soportado_deducible: '100.03',
  resultado: '160.00',
  operaciones_exentas: '800.00',
  operaciones_no_sujetas: '200.00',
  inversion_sujeto_pasivo_ingresos: '300.00',
  inversion_sujeto_pasivo_gastos: '400.00',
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

describe('Modelo303View', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<Modelo303View>;
  let loader: HarnessLoader;
  let root: HTMLElement;

  const report = (entityId: string) =>
    backend.expectOne((req) => req.url === `/api/v1/entities/${entityId}/reports/modelo-303`);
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

    fixture = TestBed.createComponent(Modelo303View);
    loader = TestbedHarnessEnvironment.loader(fixture);
    root = fixture.nativeElement;
    await settle();
    return report('a');
  }

  async function flush(req: TestRequest, summary: Modelo303): Promise<void> {
    req.flush(summary);
    await settle();
    await fixture.whenStable();
  }

  const rowCells = (name: string) => {
    const row = [...root.querySelectorAll('tbody tr')].find((r) => r.querySelector('th')!.textContent!.replace(/\s+/g, ' ').trim().startsWith(name));
    expect(row, `row "${name}"`).toBeDefined();
    return [...row!.querySelectorAll('td')].map(amountOf);
  };
  /** The result card, shown once and first: what to file, its box and the amount. */
  const result = () => {
    const card = root.querySelector('section.result')!;
    const text = (selector: string) => card.querySelector(selector)!.textContent!.trim();
    return { heading: text('h2'), box: text('.casilla [aria-hidden]'), amount: text('.result-amount') };
  };
  const quarterToggle = async (text: string) =>
    (await loader.getHarness(MatButtonToggleGroupHarness)).getToggles({ text }).then(([toggle]) => toggle);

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

  it('shows the backend\'s figures, exactly as returned', async () => {
    await flush(await open(), FIXTURE);

    expect(rowCells('10%')).toEqual(['500.00', '50.00']);
    expect(rowCells('21%')).toEqual(['1,000.00', '210.00']);
    expect(rowCells('4%')).toEqual(['0.00', '0.00']);
    expect(rowCells('Total devengado')).toEqual(['', '999.99']);
    expect(rowCells('Operaciones interiores')).toEqual(['600.07', '100.03']);
    expect(rowCells('Exentas')).toEqual(['800.00', '']);
    expect(root.textContent).not.toContain('260.00');
  });

  it('shows a positive resultado first, once, as an amount to pay in casilla 71', async () => {
    await flush(await open(), FIXTURE);
    expect(result()).toEqual({ heading: 'A ingresar', box: '[71]', amount: '€160.00' });
    expect(root.textContent).toContain('Amount to pay to AEAT');
    // the table leaves the resultado to the card, so the total is on screen once
    expect([...root.querySelectorAll('tbody th')].map((th) => th.textContent!.trim())).not.toContain('Resultado');
    expect(root.querySelector('section.result')!.compareDocumentPosition(root.querySelector('table')!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('shows a negative resultado as an amount to offset, with a true minus sign', async () => {
    await flush(await open(), { ...FIXTURE, resultado: '-40.00' });
    expect(result()).toEqual({ heading: 'A compensar', box: '[71]', amount: '\u2212€40.00' });
  });

  it('shows a zero resultado as 0.00 with nothing to pay or offset', async () => {
    await flush(await open(), { ...FIXTURE, resultado: '0.00' });
    expect(result()).toEqual({ heading: 'Sin importe', box: '[71]', amount: '€0.00' });
  });

  it('copies the resultado in the format the Sede Electrónica takes and says so', async () => {
    await flush(await open(), { ...FIXTURE, resultado: '1618.51' });
    const copy = vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(true);

    [...root.querySelectorAll('button')].find((b) => b.textContent?.includes('Copy amount'))!.click();
    await fixture.whenStable();

    expect(copy).toHaveBeenCalledWith('1618,51');
    expect(root.querySelector('.copied[role=status]')?.textContent).toBe('Amount copied: 1618,51');
  });

  /** The casillas shown in a row's cells, as the visible `[NN]` texts. */
  const boxesIn = (name: string) => {
    const row = [...root.querySelectorAll('tbody tr')].find((r) => r.querySelector('th')!.textContent!.replace(/\s+/g, ' ').trim().startsWith(name))!;
    return [...row.querySelectorAll('td')].map((cell) => [...cell.querySelectorAll('.casilla [aria-hidden]')].map((box) => box.textContent));
  };

  it('shows the casillas beside the fixed rate rows, even for a rate the backend returned no line for', async () => {
    await flush(await open(), { ...FIXTURE, devengado: [] });
    expect(rowCells('21%')).toEqual(['0.00', '0.00']);
    expect(boxesIn('21%')).toEqual([['[7]'], ['[9]']]);
    expect(boxesIn('10%')).toEqual([['[4]'], ['[6]']]);
    expect(boxesIn('4%')).toEqual([['[1]'], ['[3]']]);
  });

  it('shows casillas 154 and 155 on a 5 % line, 150 and 152 on a 0 % line and none on a 2 % line', async () => {
    await flush(await open(), {
      ...FIXTURE,
      devengado: [
        { rate: '0.00', base: '10.00', cuota: '0.00' },
        { rate: '2.00', base: '10.00', cuota: '0.20' },
        { rate: '5.00', base: '10.00', cuota: '0.50' },
      ],
    });
    expect(boxesIn('5%')).toEqual([['[154]'], ['[155]']]);
    expect(boxesIn('0%')).toEqual([['[150]'], ['[152]']]);
    expect(boxesIn('2%')).toEqual([[], []]);
  });

  it('shows casillas on the totals and the reverse-charge incomes and none on the other operations', async () => {
    await flush(await open(), FIXTURE);
    expect(boxesIn('Total devengado')).toEqual([[], ['[27]']]);
    expect(boxesIn('Operaciones interiores')).toEqual([['[28]'], ['[29]', '[45]']]);
    expect(boxesIn('Inversión del sujeto pasivo, ingresos')).toEqual([['[122]'], []]);
    expect(boxesIn('Inversión del sujeto pasivo, gastos')).toEqual([[], []]);
    expect(boxesIn('Exentas')).toEqual([[], []]);
    expect(boxesIn('No sujetas')).toEqual([[], []]);
  });

  it('announces a casilla as text with the figure', async () => {
    await flush(await open(), FIXTURE);
    const casilla = root.querySelector('section.result .casilla')!;
    expect(casilla.textContent).toContain('Casilla 71');
    expect(casilla.querySelector('.visually-hidden')).not.toBeNull();
  });

  it('shows no casilla while loading or after a failure', async () => {
    const req = await open();
    expect(root.querySelector('.casilla')).toBeNull();
    req.flush({}, { status: 500, statusText: 'Server Error' });
    await settle();
    await fixture.whenStable();
    expect(root.querySelector('.casilla')).toBeNull();
  });

  it('notes that casillas 27 and 45 will be higher when there are reverse-charge gastos, without an amount', async () => {
    await flush(await open(), { ...FIXTURE, inversion_sujeto_pasivo_gastos: '400.00' });
    const note = [...root.querySelectorAll('.notice')].find((n) => n.textContent!.includes('self-assess'))!;
    expect(note.textContent).toContain('casillas 27 and 45 will be higher by that same amount');
    expect(note.textContent).toContain('resultado is unaffected');
    // 400.00 is the gastos figure the note must not repeat or derive anything from
    expect(note.textContent).not.toMatch(/\d+[.,]\d{2}/);
  });

  it('hides that note when there are no reverse-charge gastos', async () => {
    await flush(await open(), { ...FIXTURE, inversion_sujeto_pasivo_gastos: '0.00' });
    expect(root.textContent).not.toContain('self-assess');
  });

  it('reads in Spanish by default', async () => {
    localStorage.removeItem(LOCALE_KEY);
    await flush(await open(), { ...FIXTURE, resultado: '1618.51' });
    expect(result()).toEqual({ heading: 'A ingresar', box: '[71]', amount: '1.618,51\u00a0€' });
    expect(root.textContent).toContain('La app no autoliquida el IVA de las compras con inversión del sujeto pasivo');
    expect(root.textContent).toContain('las casillas 27 y 45 saldrán más altas');
    expect(rowCells('21 %')).toEqual(['1.000,00', '210,00']);
  });

  it('states that it covers the quarter only, that offsets are not applied, and that it is a draft', async () => {
    await flush(await open(), FIXTURE);
    const text = root.textContent!;
    expect(text).toContain('This quarter only');
    expect(text).toContain('not the year to date');
    expect(text).toContain('Amounts to offset from earlier quarters are not applied');
    expect(text).toContain('draft');
    expect(text).toContain('not a filed return');
  });

  it('shows a spinner and no rows or amounts while loading', async () => {
    const req = await open();
    expect(root.querySelector('mat-spinner')).not.toBeNull();
    expect(root.querySelector('table')).toBeNull();
    expect(root.textContent).not.toMatch(/\d+\.\d{2}/);
    await flush(req, FIXTURE);
  });

  it('shows an error with retry, not zeros or rate rows, when the request fails, and recovers on retry', async () => {
    const req = await open();
    req.flush({}, { status: 500, statusText: 'Server Error' });
    await settle();
    await fixture.whenStable();

    expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be loaded');
    expect(root.querySelector('table')).toBeNull();
    expect(root.textContent).not.toMatch(/\d+\.\d{2}/);

    [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Retry')!.click();
    await settle();
    await flush(backend.expectOne((r) => r.url.endsWith('/reports/modelo-303')), FIXTURE);
    expect(root.querySelector('[role=alert]')).toBeNull();
    expect(rowCells('21%')).toEqual(['1,000.00', '210.00']);
  });

  it('never shows the previous period\'s figures under the new quarter', async () => {
    const first = await open();
    const { year } = defaultPeriod();
    await flush(first, FIXTURE);

    const target = defaultPeriod().quarter === 3 ? 'Q4' : 'Q3';
    // picking a quarter fires a request; the harness must not wait for it to settle
    await manualChangeDetection(async () => (await quarterToggle(target)).check());
    await settle();

    // the new request is in flight: the old figures are gone and nothing stands in for them, not even the fixed rows
    expect(root.querySelector('mat-spinner')).not.toBeNull();
    expect(root.querySelector('table')).toBeNull();
    expect(root.textContent).not.toContain('999.99');

    const next = report('a');
    expect(yearOf(next)).toBe(year);
    expect(quarterOf(next)).toBe(Number(target.slice(1)));
    await flush(next, { ...FIXTURE, resultado: '77.00' });
    expect(result().amount).toBe('€77.00');
  });

  it('shows the same period for the newly selected entity and drops the previous entity\'s figures', async () => {
    const entities = TestBed.inject(EntityContext);
    const first = await open();
    const { year, quarter } = { year: yearOf(first), quarter: quarterOf(first) };
    await flush(first, FIXTURE);

    entities.select('b');
    await settle();

    expect(root.querySelector('table')).toBeNull();
    const next = report('b');
    expect(yearOf(next)).toBe(year);
    expect(quarterOf(next)).toBe(quarter);
    await flush(next, { ...FIXTURE, resultado: '9.99' });
    expect(result().amount).toBe('€9.99');
  });

  it('says so, with a snackbar, when the amount cannot be copied, and shows no copied message', async () => {
    await flush(await open(), FIXTURE);
    vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(false);

    [...root.querySelectorAll('button')].find((b) => b.textContent?.includes('Copy amount'))!.click();
    await fixture.whenStable();

    expect(root.querySelector('.copied')?.textContent).toBe('');
    const snackBar = await TestbedHarnessEnvironment.documentRootLoader(fixture).getHarness(MatSnackBarHarness);
    expect(await snackBar.getMessage()).toContain('The amount could not be copied');
  });

  it('forgets the copied message when the period changes, so it never refers to other figures', async () => {
    const first = await open();
    await flush(first, FIXTURE);
    vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(true);
    [...root.querySelectorAll('button')].find((b) => b.textContent?.includes('Copy amount'))!.click();
    await fixture.whenStable();
    expect(root.querySelector('.copied')?.textContent).toContain('Amount copied');

    const target = defaultPeriod().quarter === 3 ? 'Q4' : 'Q3';
    await manualChangeDetection(async () => (await quarterToggle(target)).check());
    await settle();
    await flush(report('a'), FIXTURE);

    expect(root.querySelector('.copied')?.textContent).toBe('');
  });

  it('copies in Spanish with the same Sede Electrónica format and announces it in Spanish', async () => {
    localStorage.removeItem(LOCALE_KEY);
    await flush(await open(), { ...FIXTURE, resultado: '-40.00' });
    const copy = vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(true);

    [...root.querySelectorAll('button')].find((b) => b.textContent?.includes('Copiar importe'))!.click();
    await fixture.whenStable();

    expect(copy).toHaveBeenCalledWith('-40,00');
    expect(root.querySelector('.copied')?.textContent).toBe('Importe copiado: -40,00');
    expect(result().heading).toBe('A compensar');
    expect(result().amount).toBe('\u221240,00\u00a0€');
  });
});
