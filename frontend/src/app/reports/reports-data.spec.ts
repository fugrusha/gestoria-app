import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Period } from './period';
import { Modelo130, Modelo303, Modelo349, Modelo390, ReportsData } from './reports-data';

const summary = (period: string): Modelo130 => ({
  period,
  ingresos_computables: '1000.00',
  gastos_deducibles: '100.00',
  amortizaciones: '0.00',
  rendimiento_neto: '900.00',
  deduccion_dificil_justificacion: '45.00',
  gastos_casilla_02: '145.00',
  rendimiento_casilla_03: '855.00',
  base_pago_fraccionado: '855.00',
  pago_fraccionado: '171.00',
  retenciones_soportadas: '150.00',
  pagos_trimestres_anteriores: '0.00',
  a_ingresar: '21.00',
});

const iva303 = (period: string): Modelo303 => ({
  period,
  devengado: [{ rate: '21.00', base: '1000.00', cuota: '210.00' }],
  soportado: [{ rate: '21.00', base: '400.00', cuota: '84.00' }],
  total_devengado: '210.00',
  total_soportado_base: '400.00',
  total_soportado_deducible: '84.00',
  resultado: '126.00',
  operaciones_exentas: '0.00',
  operaciones_no_sujetas: '0.00',
  inversion_sujeto_pasivo_ingresos: '0.00',
  inversion_sujeto_pasivo_gastos: '0.00',
});

const eu349 = (period: string): Modelo349 => ({
  period,
  operadores: [
    { country: 'DE', vat_number: 'DE123456789', name: 'Acme GmbH', clave: 'S', base: '1500.00', operaciones: 2, revisar: false },
  ],
  totales: [
    { clave: 'S', base: '1500.00', operadores: 1 },
    { clave: 'I', base: '0.00', operadores: 0 },
  ],
  revisar: [],
});

const iva390 = (year: number): Modelo390 => ({
  ...iva303(`${year}`),
  year,
  trimestres: [1, 2, 3, 4].map((quarter) => iva303(`${year}-T${quarter}`)),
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

describe('ReportsData.modelo303', () => {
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
        req.url === `/api/v1/entities/${id}/reports/modelo-303` &&
        req.params.get('year') === year &&
        req.params.get('quarter') === quarter,
    );

  it('requests the entity\'s report with year and quarter as query parameters', async () => {
    const report = TestBed.runInInjectionContext(() => reports.modelo303(() => 'e1', () => ({ year: 2026, quarter: 3 })));
    TestBed.tick();

    const req = query('e1', '2026', '3');
    expect(req.request.method).toBe('GET');
    expect(req.request.urlWithParams).toBe('/api/v1/entities/e1/reports/modelo-303?year=2026&quarter=3');
    req.flush(iva303('2026-T3'));
    await settle();
    expect(report.value()).toEqual(iva303('2026-T3'));
  });

  it('requests again for another quarter or entity and cancels the superseded request', async () => {
    const entityId = signal('e1');
    const period = signal<Period>({ year: 2026, quarter: 1 });
    const report = TestBed.runInInjectionContext(() => reports.modelo303(entityId, period));
    TestBed.tick();
    const first = query('e1', '2026', '1');

    period.set({ year: 2026, quarter: 2 });
    TestBed.tick();
    expect(first.cancelled).toBe(true);
    query('e1', '2026', '2').flush(iva303('2026-T2'));
    await settle();
    expect(report.value()?.period).toBe('2026-T2');

    entityId.set('e2');
    TestBed.tick();
    query('e2', '2026', '2').flush(iva303('2026-T2'));
    await settle();
  });

  it('makes no request while there is no entity', () => {
    const report = TestBed.runInInjectionContext(() => reports.modelo303(() => undefined, () => ({ year: 2026, quarter: 1 })));
    TestBed.tick();
    backend.expectNone(() => true);
    expect(report.status()).toBe('idle');
  });
});

describe('ReportsData.modelo349', () => {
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
        req.url === `/api/v1/entities/${id}/reports/modelo-349` &&
        req.params.get('year') === year &&
        req.params.get('quarter') === quarter,
    );

  it('requests the entity\'s report with year and quarter as query parameters', async () => {
    const report = TestBed.runInInjectionContext(() => reports.modelo349(() => 'e1', () => ({ year: 2026, quarter: 2 })));
    TestBed.tick();

    const req = query('e1', '2026', '2');
    expect(req.request.method).toBe('GET');
    expect(req.request.urlWithParams).toBe('/api/v1/entities/e1/reports/modelo-349?year=2026&quarter=2');
    req.flush(eu349('2026-T2'));
    await settle();
    expect(report.value()).toEqual(eu349('2026-T2'));
  });

  it('requests again for another quarter, year or entity and cancels the superseded request', async () => {
    const entityId = signal('e1');
    const period = signal<Period>({ year: 2026, quarter: 1 });
    const report = TestBed.runInInjectionContext(() => reports.modelo349(entityId, period));
    TestBed.tick();
    const first = query('e1', '2026', '1');

    period.set({ year: 2026, quarter: 2 });
    TestBed.tick();
    expect(first.cancelled).toBe(true);
    query('e1', '2026', '2').flush(eu349('2026-T2'));
    await settle();
    expect(report.value()?.period).toBe('2026-T2');

    entityId.set('e2');
    TestBed.tick();
    query('e2', '2026', '2').flush(eu349('2026-T2'));
    await settle();
  });

  it('makes no request while there is no entity', () => {
    const report = TestBed.runInInjectionContext(() => reports.modelo349(() => undefined, () => ({ year: 2026, quarter: 1 })));
    TestBed.tick();
    backend.expectNone(() => true);
    expect(report.status()).toBe('idle');
  });
});

describe('ReportsData.modelo390', () => {
  let backend: HttpTestingController;
  let reports: ReportsData;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
    reports = TestBed.inject(ReportsData);
  });

  afterEach(() => backend.verify());

  const query = (id: string, year: string) =>
    backend.expectOne((req) => req.url === `/api/v1/entities/${id}/reports/modelo-390` && req.params.get('year') === year);

  it('requests the entity\'s report with the year as its only query parameter', async () => {
    const report = TestBed.runInInjectionContext(() => reports.modelo390(() => 'e1', () => 2026));
    TestBed.tick();

    const req = query('e1', '2026');
    expect(req.request.method).toBe('GET');
    expect(req.request.urlWithParams).toBe('/api/v1/entities/e1/reports/modelo-390?year=2026');
    req.flush(iva390(2026));
    await settle();
    expect(report.value()).toEqual(iva390(2026));
  });

  it('requests again for another year or entity and cancels the superseded request', async () => {
    const entityId = signal('e1');
    const year = signal(2026);
    const report = TestBed.runInInjectionContext(() => reports.modelo390(entityId, year));
    TestBed.tick();
    const first = query('e1', '2026');

    year.set(2025);
    TestBed.tick();
    expect(first.cancelled).toBe(true);
    query('e1', '2025').flush(iva390(2025));
    await settle();
    expect(report.value()?.year).toBe(2025);

    entityId.set('e2');
    TestBed.tick();
    query('e2', '2025').flush(iva390(2025));
    await settle();
  });

  it('makes no request while there is no entity', () => {
    const report = TestBed.runInInjectionContext(() => reports.modelo390(() => undefined, () => 2026));
    TestBed.tick();
    backend.expectNone(() => true);
    expect(report.status()).toBe('idle');
  });
});
