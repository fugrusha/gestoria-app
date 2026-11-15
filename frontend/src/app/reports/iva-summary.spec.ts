import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IvaFigures, IvaSummary } from './iva-summary';
import { LOCALE_KEY } from '../core/storage-keys';

// The specs read the English copy; Spanish, the default, is covered where it matters.
beforeEach(() => localStorage.setItem(LOCALE_KEY, 'en'));

@Component({
  imports: [IvaSummary],
  template: '<app-iva-summary [figures]="figures()" [labelResult]="labelResult()" />',
})
class Host {
  readonly figures = signal<IvaFigures>(FIXTURE);
  readonly labelResult = signal(true);
}

/** Deliberately not self-consistent (totals are not the sum of their rows): any client-side summing would show. */
const FIXTURE: IvaFigures = {
  devengado: [
    { rate: '10.00', base: '500.00', cuota: '50.00' },
    { rate: '21.00', base: '1000.00', cuota: '210.00' },
  ],
  total_devengado: '999.99',
  total_soportado_base: '600.07',
  total_soportado_deducible: '100.03',
  resultado: '160.00',
  operaciones_exentas: '800.00',
  operaciones_no_sujetas: '200.00',
  inversion_sujeto_pasivo_ingresos: '300.00',
  inversion_sujeto_pasivo_gastos: '400.00',
};

/** A cell's amount text, without the casilla shown beside it (the casillas have their own tests). */
const amountOf = (cell: Element): string => {
  const copy = cell.cloneNode(true) as Element;
  copy.querySelectorAll('.casilla').forEach((casilla) => casilla.remove());
  return copy.textContent!.trim();
};

describe('IvaSummary', () => {
  let host: Host;
  let fixture: ComponentFixture<Host>;
  let root: HTMLElement;

  const rows = () => [...root.querySelectorAll('tbody tr')];
  const label = (row: Element) => row.querySelector('th')!.textContent!.replace(/\s+/g, ' ').trim();
  const cells = (row: Element) => [...row.querySelectorAll('td')].map(amountOf);
  const row = (name: string) => {
    const found = rows().find((candidate) => label(candidate).startsWith(name));
    expect(found, `row "${name}"`).toBeDefined();
    return found!;
  };

  async function show(figures: IvaFigures): Promise<void> {
    host.figures.set(figures);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    root = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('shows the 4 %, 10 % and 21 % rows in that order with the backend\'s base and cuota', () => {
    const labels = rows().map(label);
    expect(labels.indexOf('4%')).toBeLessThan(labels.indexOf('10%'));
    expect(labels.indexOf('10%')).toBeLessThan(labels.indexOf('21%'));
    expect(cells(row('10%'))).toEqual(['500.00', '50.00']);
    expect(cells(row('21%'))).toEqual(['1,000.00', '210.00']);
  });

  it('shows a fixed rate the backend returned no line for as 0.00 and 0.00', () => {
    expect(cells(row('4%'))).toEqual(['0.00', '0.00']);
  });

  it('shows all three fixed rows as zero when there are no devengado lines', async () => {
    await show({ ...FIXTURE, devengado: [] });
    for (const rate of ['4%', '10%', '21%']) {
      expect(cells(row(rate))).toEqual(['0.00', '0.00']);
    }
  });

  it('matches a rate by value, whether the backend writes 21.00 or 21', async () => {
    await show({ ...FIXTURE, devengado: [{ rate: '21', base: '10.00', cuota: '2.10' }] });
    expect(cells(row('21%'))).toEqual(['10.00', '2.10']);
    expect(rows().map(label).filter((name) => name.startsWith('21'))).toEqual(['21%']);
  });

  it('shows any other rate as its own row after the fixed ones, with the backend\'s values', async () => {
    await show({
      ...FIXTURE,
      devengado: [
        { rate: '0.00', base: '300.00', cuota: '0.00' },
        { rate: '7.00', base: '100.00', cuota: '7.00' },
        { rate: '21.00', base: '1000.00', cuota: '210.00' },
      ],
    });

    const labels = rows().map(label);
    expect(labels.indexOf('0%')).toBeGreaterThan(labels.indexOf('21%'));
    expect(labels.indexOf('7%')).toBeGreaterThan(labels.indexOf('0%'));
    expect(cells(row('0%'))).toEqual(['300.00', '0.00']);
    expect(cells(row('7%'))).toEqual(['100.00', '7.00']);
  });

  it('does not count a 0 % taxable line as an exempt operation', async () => {
    await show({ ...FIXTURE, devengado: [{ rate: '0.00', base: '300.00', cuota: '0.00' }], operaciones_exentas: '0.00' });
    expect(cells(row('0%'))).toEqual(['300.00', '0.00']);
    expect(cells(row('Exentas'))).toEqual(['0.00', '']);
  });

  it('shows the backend\'s totals and never sums rows in the browser', () => {
    // 50.00 + 210.00 would be 260.00
    expect(cells(row('Total devengado'))).toEqual(['', '999.99']);
    expect(root.textContent).not.toContain('260.00');
  });

  it('shows soportado deducible as one base and one cuota, not by rate', () => {
    expect(cells(row('Operaciones interiores'))).toEqual(['600.07', '100.03']);
    expect(rows().map(label)).not.toContain('Total soportado');
  });

  it('shows the four operations without IVA as bases, apart from the rate rows', () => {
    expect(cells(row('Exentas'))).toEqual(['800.00', '']);
    expect(cells(row('No sujetas'))).toEqual(['200.00', '']);
    expect(cells(row('Inversión del sujeto pasivo, ingresos'))).toEqual(['300.00', '']);
    expect(cells(row('Inversión del sujeto pasivo, gastos'))).toEqual(['400.00', '']);
  });

  it('shows zero non-taxable figures as 0.00', async () => {
    await show({
      ...FIXTURE,
      operaciones_exentas: '0.00',
      operaciones_no_sujetas: '0.00',
      inversion_sujeto_pasivo_ingresos: '0.00',
      inversion_sujeto_pasivo_gastos: '0.00',
    });
    for (const name of ['Exentas', 'No sujetas', 'Inversión del sujeto pasivo, ingresos', 'Inversión del sujeto pasivo, gastos']) {
      expect(cells(row(name))[0]).toBe('0.00');
    }
  });

  describe('resultado', () => {
    it('is labelled as an amount to pay when positive', () => {
      expect(label(row('Resultado'))).toBe('Resultado (to pay)');
      expect(cells(row('Resultado'))).toEqual(['', '160.00']);
    });

    it('is shown as negative and labelled as an amount to offset', async () => {
      await show({ ...FIXTURE, resultado: '-40.00' });
      expect(label(row('Resultado'))).toBe('Resultado (to offset)');
      expect(cells(row('Resultado'))).toEqual(['', '\u221240.00']);
    });

    it('is shown unlabelled when zero', async () => {
      await show({ ...FIXTURE, resultado: '0.00' });
      expect(label(row('Resultado'))).toBe('Resultado');
      expect(cells(row('Resultado'))).toEqual(['', '0.00']);
    });

    it('is shown without a label when the caller does not want one', async () => {
      host.labelResult.set(false);
      await fixture.whenStable();
      expect(label(row('Resultado'))).toBe('Resultado');
      expect(cells(row('Resultado'))).toEqual(['', '160.00']);
    });
  });
});
