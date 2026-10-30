import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Period } from './period';
import { Modelo130, ReportsData } from './reports-data';

const summary = (period: string): Modelo130 => ({
  period,
  ingresos_computables: '1000.00',
  gastos_deducibles: '100.00',
  amortizaciones: '0.00',
  rendimiento_neto: '900.00',
  deduccion_dificil_justificacion: '45.00',
  base_pago_fraccionado: '855.00',
  pago_fraccionado: '171.00',
  retenciones_soportadas: '150.00',
  pagos_trimestres_anteriores: '0.00',
  a_ingresar: '21.00',
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('ReportsData.modelo130', () => {
  let backend: HttpTestingController;
  let reports: ReportsData;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
    reports = TestBed.inject(ReportsData);
  });

  afterEach(() => backend.verify());

  const query = (id: string, year: string, quarter: string) =>
    backend.expectOne(
      (req) =>
        req.url === `/api/v1/entities/${id}/reports/modelo-130` &&
        req.params.get('year') === year &&
        req.params.get('quarter') === quarter,
    );

  it('requests the entity\'s report with year and quarter as query parameters', async () => {
    const report = TestBed.runInInjectionContext(() => reports.modelo130(() => 'e1', () => ({ year: 2026, quarter: 2 })));
    TestBed.tick();

    const req = query('e1', '2026', '2');
    expect(req.request.method).toBe('GET');
    expect(req.request.urlWithParams).toBe('/api/v1/entities/e1/reports/modelo-130?year=2026&quarter=2');
    req.flush(summary('2026-T2'));
    await settle();
    expect(report.value()).toEqual(summary('2026-T2'));
  });

  it('requests again for another quarter, year or entity and cancels the superseded request', async () => {
    const entityId = signal('e1');
    const period = signal<Period>({ year: 2026, quarter: 1 });
    const report = TestBed.runInInjectionContext(() => reports.modelo130(entityId, period));
    TestBed.tick();
    const first = query('e1', '2026', '1');

    period.set({ year: 2026, quarter: 2 });
    TestBed.tick();
    expect(first.cancelled).toBe(true);
    query('e1', '2026', '2').flush(summary('2026-T2'));
    await settle();
    expect(report.value()?.period).toBe('2026-T2');

    period.set({ year: 2025, quarter: 4 });
    TestBed.tick();
    query('e1', '2025', '4').flush(summary('2025-T4'));
    await settle();
    expect(report.value()?.period).toBe('2025-T4');

    entityId.set('e2');
    TestBed.tick();
    query('e2', '2025', '4').flush(summary('2025-T4'));
    await settle();
  });

  it('makes no request while there is no entity', () => {
    const report = TestBed.runInInjectionContext(() => reports.modelo130(() => undefined, () => ({ year: 2026, quarter: 1 })));
    TestBed.tick();
    backend.expectNone(() => true);
    expect(report.status()).toBe('idle');
  });
});
