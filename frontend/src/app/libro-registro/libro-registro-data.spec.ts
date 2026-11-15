import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../core/auth-interceptor';
import { TokenStore } from '../core/token-store';
import { Period } from '../reports/period';
import { DEFAULT_FILE_NAME, LibroPreview, LibroRegistroData, fileNameFromDisposition } from './libro-registro-data';

const preview = (period: string): LibroPreview => ({
  period,
  filas: { ingresos: 9, gastos: 47, amortizaciones: 3 },
  ingresos_computables: '54585.80',
  gastos_deducibles: '3000.00',
  modelo_130_ingresos_computables: '54585.80',
  modelo_130_gastos_deducibles: '3000.00',
  ready: true,
  revisar: [],
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('LibroRegistroData.preview', () => {
  let backend: HttpTestingController;
  let data: LibroRegistroData;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
    data = TestBed.inject(LibroRegistroData);
  });

  afterEach(() => backend.verify());

  const query = (id: string, year: string, quarter: string) =>
    backend.expectOne(
      (req) =>
        req.url === `/api/v1/entities/${id}/libro-registro` &&
        req.params.get('year') === year &&
        req.params.get('quarter') === quarter,
    );

  it("requests the entity's preview with year and quarter as query parameters", async () => {
    const resource = TestBed.runInInjectionContext(() =>
      data.preview(() => 'e1', () => ({ year: 2026, quarter: 2 })),
    );
    TestBed.tick();

    const req = query('e1', '2026', '2');
    expect(req.request.method).toBe('GET');
    expect(req.request.urlWithParams).toBe('/api/v1/entities/e1/libro-registro?year=2026&quarter=2');
    req.flush(preview('2026-T2'));
    await settle();
    expect(resource.value()).toEqual(preview('2026-T2'));
  });

  it('requests again for another quarter, year or entity and cancels the superseded request', async () => {
    const entityId = signal('e1');
    const period = signal<Period>({ year: 2026, quarter: 1 });
    const resource = TestBed.runInInjectionContext(() => data.preview(entityId, period));
    TestBed.tick();
    const first = query('e1', '2026', '1');

    period.set({ year: 2026, quarter: 2 });
    TestBed.tick();
    expect(first.cancelled).toBe(true);
    query('e1', '2026', '2').flush(preview('2026-T2'));
    await settle();
    expect(resource.value()?.period).toBe('2026-T2');

    period.set({ year: 2025, quarter: 4 });
    TestBed.tick();
    query('e1', '2025', '4').flush(preview('2025-T4'));
    await settle();
    expect(resource.value()?.period).toBe('2025-T4');

    entityId.set('e2');
    TestBed.tick();
    query('e2', '2025', '4').flush(preview('2025-T4'));
    await settle();
  });

  it('makes no request while there is no entity', () => {
    const resource = TestBed.runInInjectionContext(() =>
      data.preview(() => undefined, () => ({ year: 2026, quarter: 1 })),
    );
    TestBed.tick();
    backend.expectNone(() => true);
    expect(resource.status()).toBe('idle');
  });
});

describe('LibroRegistroData.file', () => {
  let backend: HttpTestingController;
  let data: LibroRegistroData;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    TestBed.inject(TokenStore).set('tok');
    backend = TestBed.inject(HttpTestingController);
    data = TestBed.inject(LibroRegistroData);
  });

  afterEach(() => backend.verify());

  const request = () =>
    backend.expectOne((req) => req.url === '/api/v1/entities/e1/libro-registro/file');

  it('requests the workbook as a blob, with the token and the period', async () => {
    const file = data.file('e1', { year: 2026, quarter: 3 });

    const req = request();
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    expect(req.request.urlWithParams).toBe('/api/v1/entities/e1/libro-registro/file?year=2026&quarter=3');
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
    const body = new Blob(['xlsx'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    req.flush(body, { headers: { 'Content-Disposition': 'attachment; filename="2026B12345678TAcme.xlsx"' } });

    const received = await file;
    expect(received.blob.type).toBe(body.type);
    expect(received.name).toBe('2026B12345678TAcme.xlsx');
  });

  it('reads the real name from the UTF-8 filename when the backend sent one', async () => {
    const file = data.file('e1', { year: 2026, quarter: 1 });
    request().flush(new Blob(['x']), {
      headers: {
        'Content-Disposition': `attachment; filename="2026B12345678TJos_Pe_a.xlsx"; filename*=UTF-8''2026B12345678TJos%C3%A9Pe%C3%B1a.xlsx`,
      },
    });
    expect((await file).name).toBe('2026B12345678TJoséPeña.xlsx');
  });

  it('rejects when the backend refuses the file, so the caller can say so', async () => {
    const file = data.file('e1', { year: 2026, quarter: 1 });
    request().flush(new Blob(['{}']), { status: 409, statusText: 'Conflict' });
    await expect(file).rejects.toBeInstanceOf(HttpErrorResponse);
  });
});

describe('fileNameFromDisposition', () => {
  it('prefers the UTF-8 name, then the plain one, then the default', () => {
    expect(fileNameFromDisposition(`attachment; filename="a.xlsx"; filename*=UTF-8''b%C3%A9.xlsx`)).toBe('bé.xlsx');
    expect(fileNameFromDisposition('attachment; filename="a.xlsx"')).toBe('a.xlsx');
    expect(fileNameFromDisposition('attachment; filename=a.xlsx')).toBe('a.xlsx');
    expect(fileNameFromDisposition('attachment')).toBe(DEFAULT_FILE_NAME);
    expect(fileNameFromDisposition(null)).toBe(DEFAULT_FILE_NAME);
  });

  it('falls back to the plain name when the encoded one is malformed', () => {
    expect(fileNameFromDisposition(`attachment; filename="a.xlsx"; filename*=UTF-8''%E0%A4%A`)).toBe('a.xlsx');
  });
});
