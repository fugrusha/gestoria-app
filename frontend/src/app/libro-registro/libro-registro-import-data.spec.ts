import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../core/auth-interceptor';
import { TokenStore } from '../core/token-store';
import { LibroImportReport, LibroRegistroImportData, UPLOAD_FIELD } from './libro-registro-import-data';

const report = (overrides: Partial<LibroImportReport> = {}): LibroImportReport => ({
  dry_run: true,
  saved: false,
  counts: {
    ingresos: { read: 9, new: 9, already_present: 0, different: 0 },
    gastos: { read: 47, new: 47, already_present: 0, different: 0 },
  },
  errors: [],
  warnings: [],
  different: [],
  reconciliation: [],
  ...overrides,
});

const workbook = (name = 'libro.xlsx') => new File(['x'], name, { type: 'application/octet-stream' });
const settle = () => new Promise((resolve) => setTimeout(resolve));
const URL = (id: string) => `/api/v1/entities/${id}/libro-registro/import`;

describe('LibroRegistroImportData', () => {
  let backend: HttpTestingController;
  let data: LibroRegistroImportData;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    TestBed.inject(TokenStore).set('tok');
    backend = TestBed.inject(HttpTestingController);
    data = TestBed.inject(LibroRegistroImportData);
  });

  afterEach(() => backend.verify());

  describe('dryRun', () => {
    it('stays idle until both an entity and a file are known', () => {
      const entityId = signal<string | undefined>(undefined);
      const file = signal<File | undefined>(undefined);
      TestBed.runInInjectionContext(() => data.dryRun(entityId, file));
      TestBed.tick();
      backend.expectNone(() => true);

      entityId.set('e1');
      TestBed.tick();
      backend.expectNone(() => true);
    });

    it('posts the file as multipart in the field the backend reads, with dry_run=true, through the interceptor', async () => {
      const file = workbook('2026Z3258831NTName.xlsx');
      const resource = TestBed.runInInjectionContext(() =>
        data.dryRun(
          () => 'e1',
          () => file,
        ),
      );
      TestBed.tick();

      const req = backend.expectOne((r) => r.url === URL('e1'));
      expect(req.request.method).toBe('POST');
      expect(req.request.params.get('dry_run')).toBe('true');
      expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
      const body = req.request.body as FormData;
      expect(body).toBeInstanceOf(FormData);
      expect([...body.keys()]).toEqual([UPLOAD_FIELD]);
      expect((body.get(UPLOAD_FIELD) as File).name).toBe('2026Z3258831NTName.xlsx');

      req.flush(report());
      await settle();
      expect(resource.value()).toEqual(report());
    });

    it('requests again for another file, entity or the same file chosen again, cancelling the superseded request', async () => {
      const entityId = signal('e1');
      const file = signal<File | undefined>(workbook('a.xlsx'));
      const resource = TestBed.runInInjectionContext(() => data.dryRun(entityId, file));
      TestBed.tick();
      const first = backend.expectOne((r) => r.url === URL('e1'));

      file.set(workbook('b.xlsx'));
      TestBed.tick();
      expect(first.cancelled).toBe(true);
      const second = backend.expectOne((r) => r.url === URL('e1'));
      expect(((second.request.body as FormData).get(UPLOAD_FIELD) as File).name).toBe('b.xlsx');
      second.flush(report({ counts: report().counts }));
      await settle();
      expect(resource.hasValue()).toBe(true);

      // The very same name again is a new File object, so it is a new request.
      file.set(workbook('b.xlsx'));
      TestBed.tick();
      backend.expectOne((r) => r.url === URL('e1')).flush(report());
      await settle();

      entityId.set('e2');
      TestBed.tick();
      backend.expectOne((r) => r.url === URL('e2')).flush(report());
      await settle();
    });

    it('never shows a value for the previous file while the next one loads', async () => {
      const file = signal<File | undefined>(workbook('a.xlsx'));
      const resource = TestBed.runInInjectionContext(() => data.dryRun(() => 'e1', file));
      TestBed.tick();
      backend.expectOne((r) => r.url === URL('e1')).flush(report());
      await settle();
      expect(resource.hasValue()).toBe(true);

      file.set(workbook('b.xlsx'));
      TestBed.tick();
      expect(resource.hasValue()).toBe(false);
      backend.expectOne((r) => r.url === URL('e1')).flush(report());
    });

    it.each([413, 422])('reports a %s as an error with its status and no value', async (status) => {
      const resource = TestBed.runInInjectionContext(() =>
        data.dryRun(
          () => 'e1',
          () => workbook(),
        ),
      );
      TestBed.tick();
      backend
        .expectOne((r) => r.url === URL('e1'))
        .flush({ reason: 'not_a_libro_workbook', detail: 'x' }, { status, statusText: 'refused' });
      await settle();

      expect(resource.status()).toBe('error');
      expect(resource.hasValue()).toBe(false);
      expect((resource.error() as HttpErrorResponse).status).toBe(status);
    });
  });

  describe('save', () => {
    it('posts the same field with dry_run=false and resolves with the report', async () => {
      const promise = data.save('e1', workbook('libro.xlsx'));
      const req = backend.expectOne((r) => r.url === URL('e1'));
      expect(req.request.method).toBe('POST');
      expect(req.request.params.get('dry_run')).toBe('false');
      expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
      expect(((req.request.body as FormData).get(UPLOAD_FIELD) as File).name).toBe('libro.xlsx');

      req.flush(report({ dry_run: false, saved: true }));
      expect(await promise).toEqual(report({ dry_run: false, saved: true }));
    });

    it('rejects with the 409 and its report when an error blocks the file', async () => {
      const blocked = report({
        dry_run: false,
        errors: [{ sheet: 'gastos', row: 12, reason: 'date_invalid', number: 'A1', name: 'Cloud' }],
      });
      const promise = data.save('e1', workbook());
      backend.expectOne((r) => r.url === URL('e1')).flush(blocked, { status: 409, statusText: 'Conflict' });

      const error = (await promise.catch((e) => e)) as HttpErrorResponse;
      expect(error.status).toBe(409);
      expect(error.error).toEqual(blocked);
    });

    it.each([413, 422])('rejects with a %s', async (status) => {
      const promise = data.save('e1', workbook());
      backend.expectOne((r) => r.url === URL('e1')).flush({ reason: 'x', detail: 'y' }, { status, statusText: 'refused' });
      expect(((await promise.catch((e) => e)) as HttpErrorResponse).status).toBe(status);
    });
  });
});
