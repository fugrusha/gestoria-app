import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { importErrorReasonValues, importWarningReasonValues, reconciliationCauseValues, reconciliationKeyValues } from '../api/schema';
import { authInterceptor } from '../core/auth-interceptor';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { EN } from '../core/i18n-en';
import { ES } from '../core/i18n-es';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { LibroImportReport, ReconciliationFigure, UPLOAD_FIELD } from './libro-registro-import-data';
import { LibroRegistroImportView } from './libro-registro-import-view';

const entity = (id: string): LegalEntity => ({
  id,
  name: `Entity ${id}`,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

/** Deliberately not self-consistent (the counts are not what the rows would give): any client-side sum would show. */
const REPORT: LibroImportReport = {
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
};

const withCounts = (ingresos: Partial<LibroImportReport['counts']['ingresos']>, gastos = {}): LibroImportReport => ({
  ...REPORT,
  counts: {
    ingresos: { ...REPORT.counts.ingresos, ...ingresos },
    gastos: { ...REPORT.counts.gastos, ...gastos },
  },
});

const figure = (overrides: Partial<ReconciliationFigure>): ReconciliationFigure => ({
  key: 'ingresos_computables',
  rate: null,
  file: '15800.00',
  app: '15800.00',
  difference: '0.00',
  rows: [],
  ...overrides,
});

const SAVED: LibroImportReport = { ...withCounts({ new: 9 }, { new: 47 }), dry_run: false, saved: true };

const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
};

const workbook = (name = '2026Z3258831NTLibro.xlsx') => new File(['x'], name);

describe('LibroRegistroImportView', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<LibroRegistroImportView>;
  let root: HTMLElement;

  const url = (id: string) => `/api/v1/entities/${id}/libro-registro/import`;
  const dryRun = (id = 'a') =>
    backend.expectOne((req) => req.url === url(id) && req.params.get('dry_run') === 'true');
  const realRun = (id = 'a') =>
    backend.expectOne((req) => req.url === url(id) && req.params.get('dry_run') === 'false');

  async function open(): Promise<void> {
    TestBed.inject(TokenStore).set('tok');
    const entities = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush([entity('a'), entity('b')]);
    await settle();
    expect(entities.selected()?.id).toBe('a');

    fixture = TestBed.createComponent(LibroRegistroImportView);
    root = fixture.nativeElement;
    await settle();
  }

  /** Chooses a file the way the browser reports it: through the input's `files` and a `change` event. */
  async function choose(file: File): Promise<void> {
    const input = root.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: { 0: file, length: 1, item: (i: number) => (i === 0 ? file : null) }, configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle();
  }

  async function flush(req: TestRequest, body: LibroImportReport): Promise<void> {
    req.flush(body);
    await settle();
    await fixture.whenStable();
  }

  /** Opens the screen, chooses a file and answers its dry run with `body`. */
  async function previewOf(body: LibroImportReport, file = workbook()): Promise<void> {
    await open();
    await choose(file);
    await flush(dryRun(), body);
  }

  const text = (el: Element | null | undefined) => el!.textContent!.replace(/\s+/g, ' ').trim();
  const rows = (selector: string) =>
    [...root.querySelectorAll(`${selector} tbody tr`)].map((row) => [...row.querySelectorAll('th, td')].map(text));
  const importButton = () => root.querySelector<HTMLButtonElement>('.action button')!;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(), provideRouter([])] });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  describe('before a file is chosen', () => {
    it('says a first migration belongs in a new entity and names the destination, and requests nothing', async () => {
      await open();

      const notice = text(root.querySelector('.notice.info'));
      expect(notice).toContain('Importing into: Entity a');
      expect(notice).toContain('import into a new entity');
      expect(notice).toContain('cannot be undone');
      expect(root.querySelector('table')).toBeNull();
      expect(root.querySelector('.action')).toBeNull();
      backend.expectNone((req) => req.url === url('a'));
    });
  });

  describe('choosing a file', () => {
    it('uploads it as a dry run through the client, with a loading state meanwhile and nothing saved', async () => {
      await open();
      await choose(workbook('mine.xlsx'));

      expect(text(root.querySelector('.choose'))).toContain('File: mine.xlsx');
      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.querySelector('table')).toBeNull();

      const req = dryRun();
      expect(req.request.method).toBe('POST');
      expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
      expect(((req.request.body as FormData).get(UPLOAD_FIELD) as File).name).toBe('mine.xlsx');
      backend.expectNone((r) => r.params.get('dry_run') === 'false');
      await flush(req, REPORT);
      expect(root.querySelector('mat-spinner')).toBeNull();
    });

    it('discards the previous report and shows the new file’s, never the old report under the new name', async () => {
      await previewOf(REPORT, workbook('first.xlsx'));
      expect(rows('.counts')[0]).toEqual(['Income', '9', '9', '0', '0']);

      await choose(workbook('second.xlsx'));
      expect(root.querySelector('table')).toBeNull();
      expect(text(root.querySelector('.choose'))).toContain('File: second.xlsx');

      const next = dryRun();
      expect(((next.request.body as FormData).get(UPLOAD_FIELD) as File).name).toBe('second.xlsx');
      await flush(next, withCounts({ read: 1, new: 1 }, { read: 2, new: 2 }));
      expect(rows('.counts')).toEqual([
        ['Income', '1', '1', '0', '0'],
        ['Expenses', '2', '2', '0', '0'],
      ]);
    });

    it('says the file is too large for a 413 and not a libro registro workbook for a 422, with no report', async () => {
      await open();
      await choose(workbook());
      dryRun().flush({ reason: 'file_too_large', detail: 'x' }, { status: 413, statusText: 'Too large' });
      await settle();
      expect(text(root.querySelector('[role=alert]'))).toBe('The file is too large (4 MB at most).');
      expect(root.querySelector('table')).toBeNull();
      expect(root.querySelector('.action')).toBeNull();

      await choose(workbook('b.xlsx'));
      dryRun().flush({ reason: 'not_a_libro_workbook', detail: 'x' }, { status: 422, statusText: 'Unprocessable' });
      await settle();
      expect(text(root.querySelector('[role=alert]'))).toContain('not an AEAT libro registro workbook');
      expect(root.querySelector('table')).toBeNull();
    });

    it('shows an error with a retry, never zeros, when the request fails, and asks again on retry', async () => {
      await open();
      await choose(workbook());
      dryRun().flush({}, { status: 500, statusText: 'Server error' });
      await settle();

      expect(text(root.querySelector('[role=alert]'))).toBe('The file could not be read.');
      expect(root.querySelector('table')).toBeNull();
      root.querySelector<HTMLButtonElement>('.state button')!.click();
      await settle();
      await flush(dryRun(), REPORT);
      expect(rows('.counts')[0]).toEqual(['Income', '9', '9', '0', '0']);
    });
  });

  describe('the report', () => {
    it('shows the counts per sheet as the backend returned them', async () => {
      await previewOf(REPORT);

      expect(rows('.counts')).toEqual([
        ['Income', '9', '9', '0', '0'],
        ['Expenses', '47', '47', '0', '0'],
      ]);
      expect(root.querySelector('.hint')).toBeNull();
    });

    it('shows the rows already present beside the new ones and says they are skipped', async () => {
      await previewOf(withCounts({ read: 9, new: 0, already_present: 9 }, { read: 80, new: 19, already_present: 61 }));

      expect(rows('.counts')).toEqual([
        ['Income', '9', '0', '9', '0'],
        ['Expenses', '80', '19', '61', '0'],
      ]);
      expect(text(root.querySelector('.hint'))).toBe('Rows already present are skipped and never changed.');
    });

    it('lists an income already present that differs, saying what differs, and leaves Import enabled', async () => {
      await previewOf({
        ...withCounts({ read: 9, new: 8, already_present: 0, different: 1 }),
        different: [{ sheet: 'ingresos', row: 3, number: '260001', name: 'Spribe OÜ', fields: ['base', 'date'] }],
      });

      const section = text(root.querySelector('section.warning'));
      expect(section).toContain('Incomes already present that differ from the file');
      expect(section).toContain('Income, row 3 · 260001 · Spribe OÜ: base amount, date');
      expect(importButton().disabled).toBe(false);
    });
  });

  describe('errors', () => {
    const blocked: LibroImportReport = {
      ...REPORT,
      errors: [
        { sheet: 'gastos', row: 12, reason: 'date_invalid', number: 'INV-9', name: 'Cloud Inc' },
        { sheet: 'ingresos', row: 4, reason: 'invoice_number_duplicate', number: '260001', name: 'Spribe OÜ' },
      ],
    };

    it('lists each error with its sheet, row, number, name and a sentence', async () => {
      await previewOf(blocked);

      expect(rows('.issues')).toEqual([
        ['Expenses, row 12', 'INV-9 · Cloud Inc', 'The issue date is missing or is not a real date.'],
        ['Income, row 4', '260001 · Spribe OÜ', 'The invoice number appears more than once in the file.'],
      ]);
      expect(text(root.querySelector('section.error'))).toContain('Nothing is saved until the file has none');
    });

    it('disables Import with the reason beside it and sends nothing when pressed', async () => {
      await previewOf(blocked);

      expect(importButton().disabled).toBe(true);
      const reason = root.querySelector('.action .reason')!;
      expect(text(reason)).toBe('The import is not possible while there are errors.');
      expect(importButton().getAttribute('aria-describedby')).toBe(reason.id);
      importButton().click();
      await settle();
      backend.expectNone((req) => req.params.get('dry_run') === 'false');
    });
  });

  describe('warnings', () => {
    const warned: LibroImportReport = {
      ...REPORT,
      warnings: [
        { sheet: 'gastos', row: 5, reason: 'cuota_differs', number: 'INV-1407', name: 'Taller' },
        { sheet: 'gastos', row: 11, reason: 'cuota_differs', number: 'INV-1476', name: 'Taller' },
        { sheet: null, row: null, reason: 'entity_nif_differs', number: null, name: null },
      ],
    };

    it('lists every warning with its row and a sentence, the file’s own last', async () => {
      await previewOf(warned);

      const cuota = "The file's cuota is not base times rate: the app recomputes it and may differ by a cent or more.";
      expect(rows('section.warning .issues')).toEqual([
        ['Expenses, row 5', 'INV-1407 · Taller', cuota],
        ['Expenses, row 11', 'INV-1476 · Taller', cuota],
        ['The file', '', "The NIF in the file's name is not this entity's."],
      ]);
    });

    it('leaves Import enabled for a file with warnings and no error', async () => {
      await previewOf(warned);

      expect(importButton().disabled).toBe(false);
      expect(text(root.querySelector('.action .reason'))).toBe('The new rows will be saved. This cannot be undone.');
    });
  });

  describe('the reconciliation', () => {
    const matching: LibroImportReport = {
      ...REPORT,
      reconciliation: [
        {
          year: 2026,
          quarter: 1,
          matches: true,
          figures: [figure({}), figure({ key: 'gastos_deducibles', file: '1234.50', app: '1234.50' })],
        },
      ],
    };
    const differing: LibroImportReport = {
      ...REPORT,
      reconciliation: [
        {
          year: 2026,
          quarter: 3,
          matches: false,
          figures: [
            figure({}),
            figure({
              key: 'soportado_cuota',
              rate: '21.00',
              file: '88.50',
              app: '88.57',
              difference: '0.07',
              rows: [
                { sheet: 'gastos', row: 5, number: 'INV-1407', name: 'Taller', cause: 'cuota_differs' },
                { sheet: 'gastos', row: 11, number: 'INV-1476', name: 'Taller', cause: 'cuota_differs' },
              ],
            }),
          ],
        },
      ],
    };

    it('shows each quarter’s figures as returned, formatted, and says when they match', async () => {
      await previewOf(matching);

      expect(text(root.querySelector('h3'))).toBe('Q1 2026');
      expect(text(root.querySelector('.match'))).toContain('The figures match.');
      expect(rows('.recon')).toEqual([
        ['Ingresos computables year to date (Modelo 130)', '€15,800.00', '€15,800.00', '€0.00'],
        ['Gastos deducibles year to date (Modelo 130)', '€1,234.50', '€1,234.50', '€0.00'],
      ]);
    });

    it('flags a difference with both values, the difference and the rows that explain it, and Import stays enabled', async () => {
      await previewOf(differing);

      expect(text(root.querySelector('.differ'))).toContain('There are differences:');
      const [, soportado] = rows('.recon');
      expect(soportado[0]).toContain('IVA soportado deducible: cuota at 21.00 %');
      expect(soportado.slice(1)).toEqual(['€88.50', '€88.57', '€0.07']);
      const explaining = [...root.querySelectorAll('.recon .rows li')].map(text);
      expect(explaining).toEqual([
        "Expenses, row 5 · INV-1407 · the file's cuota is not base times rate",
        "Expenses, row 11 · INV-1476 · the file's cuota is not base times rate",
      ]);
      expect(importButton().disabled).toBe(false);
    });

    it('shows no reconciliation when the backend returned none', async () => {
      await previewOf(REPORT);
      expect(root.querySelector('.recon')).toBeNull();
    });
  });

  describe('importing', () => {
    it('uploads the same file with dry_run=false and shows the saved counts with links to the gastos and ingresos', async () => {
      await previewOf(REPORT, workbook('mine.xlsx'));

      importButton().click();
      await settle();
      const req = realRun();
      expect(req.request.method).toBe('POST');
      expect(((req.request.body as FormData).get(UPLOAD_FIELD) as File).name).toBe('mine.xlsx');
      req.flush(SAVED);
      await settle();
      await fixture.whenStable();

      expect(text(root.querySelector('.done'))).toContain('Import complete.');
      expect(text(root.querySelector('.done'))).toContain('Saved: 9 incomes and 47 gastos.');
      expect([...root.querySelectorAll('.done a')].map((a) => [text(a), a.getAttribute('href')])).toEqual([
        ['Expenses', '/gastos'],
        ['Income', '/ingresos'],
      ]);
      expect(root.querySelector('.action')).toBeNull();
      expect(root.querySelector('table')).toBeNull();
    });

    it('says nothing was saved, asks for the dry run again and shows no success when the backend refuses', async () => {
      await previewOf(REPORT);

      importButton().click();
      await settle();
      realRun().flush({ ...REPORT, dry_run: false }, { status: 409, statusText: 'Conflict' });
      await settle();
      await flush(dryRun(), {
        ...REPORT,
        errors: [{ sheet: 'gastos', row: 2, reason: 'amount_invalid', number: null, name: 'Cloud' }],
      });

      expect(text(root.querySelector('.notice.error[role=alert]'))).toBe(
        'Nothing was saved. The file has been read again.',
      );
      expect(root.querySelector('.done')).toBeNull();
      expect(importButton().disabled).toBe(true);
    });

    it('says the same when the request cannot be made', async () => {
      await previewOf(REPORT);

      importButton().click();
      await settle();
      realRun().error(new ProgressEvent('error'));
      await settle();
      await flush(dryRun(), REPORT);

      expect(root.querySelector('[role=alert]')?.textContent).toContain('Nothing was saved');
      expect(root.querySelector('.done')).toBeNull();
    });

    it('sends the file once however many times Import is pressed, and disables the button meanwhile', async () => {
      await previewOf(REPORT);

      importButton().click();
      importButton().click();
      await settle();
      expect(importButton().disabled).toBe(true);
      importButton().click();
      await settle();

      realRun().flush(SAVED);
      await settle();
      backend.expectNone((req) => req.params.get('dry_run') === 'false');
    });
  });

  describe('switching entity', () => {
    it('changes the destination and clears the chosen file and the report, requesting nothing', async () => {
      const entities = TestBed.inject(EntityContext);
      await previewOf(REPORT);
      expect(rows('.counts')).not.toEqual([]);

      entities.select('b');
      await settle();
      await fixture.whenStable();

      expect(text(root.querySelector('.notice.info'))).toContain('Importing into: Entity b');
      expect(root.querySelector('table')).toBeNull();
      expect(root.querySelector('.action')).toBeNull();
      expect(root.querySelector('.choose .file-name')).toBeNull();
      backend.expectNone((req) => req.url === url('b'));
    });

    it('forgets a finished import too', async () => {
      const entities = TestBed.inject(EntityContext);
      await previewOf(REPORT);
      importButton().click();
      await settle();
      realRun().flush(SAVED);
      await settle();
      await fixture.whenStable();
      expect(root.querySelector('.done')).not.toBeNull();

      entities.select('b');
      await settle();
      await fixture.whenStable();
      expect(root.querySelector('.done')).toBeNull();
    });
  });

  describe('language', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));

    it('reads in Spanish by default: labels, notice, counts, reason sentences and amounts', async () => {
      await previewOf({
        ...withCounts({ read: 9, new: 0, already_present: 9 }, { read: 1234, new: 1234 }),
        errors: [{ sheet: 'gastos', row: 12, reason: 'date_invalid', number: 'INV-9', name: 'Cloud Inc' }],
        warnings: [{ sheet: 'gastos', row: 5, reason: 'tax_id_not_vat', number: null, name: 'Acme AI' }],
        reconciliation: [
          {
            year: 2026,
            quarter: 2,
            matches: false,
            figures: [
              figure({ key: 'devengado_base', rate: '21.00', file: '10375.80', app: '10375.80' }),
              figure({ key: 'soportado_cuota', rate: '10.00', file: '1234.56', app: '1234.57', difference: '0.01' }),
            ],
          },
        ],
      });

      expect(text(root.querySelector('h1'))).toBe('Importar libro registro');
      expect(text(root.querySelector('.notice.info'))).toContain('Destino de la importación: Entity a');
      expect(text(root.querySelector('.notice.info'))).toContain('importa en una entidad nueva');
      expect(rows('.counts')).toEqual([
        ['Ingresos', '9', '0', '9', '0'],
        ['Gastos', '1234', '1234', '0', '0'],
      ]);
      expect(text(root.querySelector('.hint'))).toBe('Las filas ya existentes se omiten y nunca se modifican.');
      expect(rows('section.error .issues')).toEqual([
        ['Gastos, fila 12', 'INV-9 · Cloud Inc', 'La fecha de expedición falta o no es una fecha real.'],
      ]);
      expect(rows('section.warning .issues')[0][2]).toContain('no es un NIF-IVA');
      expect(text(root.querySelector('h3'))).toBe('2T 2026');
      const [base, cuota] = rows('.recon');
      expect(base[0]).toContain('IVA devengado: base al 21,00 %');
      expect(base.slice(1)).toEqual(['10.375,80 €', '10.375,80 €', '0,00 €']);
      expect(cuota.slice(1)).toEqual(['1.234,56 €', '1.234,57 €', '0,01 €']);
      expect(text(importButton())).toContain('Importar');
      expect(text(root.querySelector('.action .reason'))).toBe('No se puede importar mientras haya errores.');
    });

    it('says the result in Spanish', async () => {
      await previewOf(REPORT);
      importButton().click();
      await settle();
      realRun().flush(SAVED);
      await settle();
      await fixture.whenStable();

      expect(text(root.querySelector('.done'))).toContain('Importación completada.');
      expect(text(root.querySelector('.done'))).toContain('Guardados: 9 ingresos y 47 gastos.');
    });

    it('names the refused files in Spanish', async () => {
      await open();
      await choose(workbook());
      dryRun().flush({ reason: 'file_too_large', detail: 'x' }, { status: 413, statusText: 'Too large' });
      await settle();
      expect(text(root.querySelector('[role=alert]'))).toBe('El archivo es demasiado grande (4 MB como máximo).');
    });
  });

  describe('reasons', () => {
    it('every error and warning reason the backend can send has a sentence in both languages, so no raw key is shown', () => {
      expect(importErrorReasonValues.length).toBeGreaterThan(0);
      expect(importWarningReasonValues.length).toBeGreaterThan(0);
      for (const reason of [...importErrorReasonValues, ...importWarningReasonValues]) {
        const key = `libro.import.reason.${reason}`;
        expect(key in ES, key).toBe(true);
        expect(key in EN, key).toBe(true);
      }
    });

    it('has no sentence for a reason the backend does not send', () => {
      const keys = Object.keys(ES).filter((key) => key.startsWith('libro.import.reason.'));
      expect(keys.map((key) => key.slice('libro.import.reason.'.length)).sort()).toEqual(
        [...importErrorReasonValues, ...importWarningReasonValues].sort(),
      );
    });

    it('names every figure and every cause of the reconciliation in both languages', () => {
      for (const key of reconciliationKeyValues) {
        expect(`libro.import.key.${key}` in ES, key).toBe(true);
        expect(`libro.import.key.${key}` in EN, key).toBe(true);
      }
      for (const cause of reconciliationCauseValues) {
        expect(`libro.import.cause.${cause}` in ES, cause).toBe(true);
        expect(`libro.import.cause.${cause}` in EN, cause).toBe(true);
      }
    });
  });
});
