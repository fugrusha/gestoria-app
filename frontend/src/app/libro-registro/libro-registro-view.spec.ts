import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader, manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonToggleGroupHarness } from '@angular/material/button-toggle/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { libroReviewReasonValues } from '../api/schema';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { EN } from '../core/i18n-en';
import { ES } from '../core/i18n-es';
import { SAVE_BLOB } from '../core/save-blob';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { defaultPeriod } from '../reports/period';
import { LibroPreview, LibroReviewItem } from './libro-registro-data';
import { LibroRegistroView } from './libro-registro-view';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

/** Deliberately not self-consistent (the totals are not what the counts would give): any client-side sum would show. */
const READY: LibroPreview = {
  period: '2026-T3',
  filas: { ingresos: 9, gastos: 47, amortizaciones: 3 },
  ingresos_computables: '54585.80',
  gastos_deducibles: '1234.50',
  modelo_130_ingresos_computables: '54585.80',
  modelo_130_gastos_deducibles: '1234.50',
  ready: true,
  revisar: [],
};

const item = (overrides: Partial<LibroReviewItem>): LibroReviewItem => ({
  kind: 'expense',
  id: 'x1',
  number: 'INV-9',
  name: 'Cloud Inc',
  date: '2026-02-10',
  reason: 'missing_country',
  ...overrides,
});

const blocked = (...revisar: LibroReviewItem[]): LibroPreview => ({ ...READY, ready: false, revisar });

const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
};

describe('LibroRegistroView', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<LibroRegistroView>;
  let loader: HarnessLoader;
  let root: HTMLElement;
  const save = vi.fn();

  const preview = (entityId: string) =>
    backend.expectOne((req) => req.url === `/api/v1/entities/${entityId}/libro-registro`);
  const quarterOf = (req: TestRequest) => Number(req.request.params.get('quarter'));
  const yearOf = (req: TestRequest) => Number(req.request.params.get('year'));

  /** Opens the view for entity "a" and returns its pending preview request. */
  async function open(): Promise<TestRequest> {
    TestBed.inject(TokenStore).set('tok');
    const entities = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush([entity('a'), entity('b')]);
    await settle();
    expect(entities.selected()?.id).toBe('a');

    fixture = TestBed.createComponent(LibroRegistroView);
    loader = TestbedHarnessEnvironment.loader(fixture);
    root = fixture.nativeElement;
    await settle();
    return preview('a');
  }

  async function flush(req: TestRequest, body: LibroPreview): Promise<void> {
    req.flush(body);
    await settle();
    await fixture.whenStable();
  }

  const text = (el: Element | null | undefined) => el!.textContent!.replace(/\s+/g, ' ').trim();
  const rows = (selector: string) =>
    [...root.querySelectorAll(`${selector} tbody tr`)].map((row) => [...row.querySelectorAll('th, td')].map(text));
  const downloadButton = () => root.querySelector<HTMLButtonElement>('.download button')!;
  const quarterToggle = async (label: string) =>
    (await loader.getHarness(MatButtonToggleGroupHarness)).getToggles({ text: label }).then(([toggle]) => toggle);

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    save.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: SAVE_BLOB, useValue: save },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  describe('period', () => {
    it('requests the current year and quarter by default', async () => {
      const req = await open();
      const { year, quarter } = defaultPeriod();
      expect(yearOf(req)).toBe(year);
      expect(quarterOf(req)).toBe(quarter);
      await flush(req, READY);
    });

    it("never shows the previous period's figures under the new quarter", async () => {
      await flush(await open(), READY);

      const target = defaultPeriod().quarter === 3 ? 'Q4' : 'Q3';
      // picking a quarter fires a request; the harness must not wait for it to settle
      await manualChangeDetection(async () => (await quarterToggle(target)).check());
      await settle();

      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.querySelector('table')).toBeNull();
      expect(root.textContent).not.toContain('54,585.80');

      const next = preview('a');
      expect(quarterOf(next)).toBe(Number(target.slice(1)));
      await flush(next, { ...READY, filas: { ingresos: 1, gastos: 2, amortizaciones: 0 } });
      expect(rows('.counts')).toEqual([['Income', '1'], ['Expenses', '2'], ['Amortization', '0']]);
    });

    it('shows the same period for the newly selected entity and drops the previous entity’s figures', async () => {
      const entities = TestBed.inject(EntityContext);
      const first = await open();
      const { year, quarter } = { year: yearOf(first), quarter: quarterOf(first) };
      await flush(first, READY);

      entities.select('b');
      await settle();

      expect(root.querySelector('table')).toBeNull();
      const next = preview('b');
      expect(yearOf(next)).toBe(year);
      expect(quarterOf(next)).toBe(quarter);
      await flush(next, { ...READY, filas: { ingresos: 4, gastos: 5, amortizaciones: 6 } });
      expect(rows('.counts')[0]).toEqual(['Income', '4']);
    });

    it('states the year to date it covers', async () => {
      await flush(await open(), READY);
      const { year, quarter } = defaultPeriod();
      const end = { 1: '31/03', 2: '30/06', 3: '30/09', 4: '31/12' }[quarter];
      expect(text(root.querySelector('.notice'))).toContain(`from 01/01/${year} to ${end}/${year}`);
    });
  });

  describe('preview', () => {
    it('shows the counts and the figures of the file and of Modelo 130 as the backend returned them', async () => {
      await flush(await open(), READY);

      expect(rows('.counts')).toEqual([['Income', '9'], ['Expenses', '47'], ['Amortization', '3']]);
      expect(rows('.comparison')).toEqual([
        ['Ingresos computables', '€54,585.80', '€54,585.80'],
        ['Gastos deducibles', '€1,234.50', '€1,234.50'],
      ]);
      const headers = [...root.querySelectorAll('.comparison thead th')].map(text);
      expect(headers).toEqual(['File', 'Modelo 130']);
    });

    it('says the figures match when they do', async () => {
      await flush(await open(), READY);
      expect(text(root.querySelector('.match'))).toContain("The file's figures match the Modelo 130's");
      expect(root.querySelector('.notice.warning')).toBeNull();
    });

    it('warns with both values when a figure differs, and does not disable the download for that', async () => {
      await flush(await open(), { ...READY, modelo_130_gastos_deducibles: '1300.00' });

      const warning = text(root.querySelector('.notice.warning'));
      expect(warning).toContain("The file's figures differ from the Modelo 130's");
      expect(warning).toContain('Gastos deducibles: file €1,234.50, Modelo 130 €1,300.00');
      expect(warning).not.toContain('Ingresos computables');
      expect(root.querySelector('.match')?.textContent ?? '').not.toContain('match');
      expect(downloadButton().disabled).toBe(false);
    });

    it('shows a spinner and no counts, totals or zeros while loading', async () => {
      const req = await open();
      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.querySelector('table')).toBeNull();
      expect(root.textContent).not.toMatch(/\d+\.\d{2}/);
      expect(root.querySelector('.download')).toBeNull();
      await flush(req, READY);
    });

    it('shows an error with retry, not figures, and recovers on retry', async () => {
      const req = await open();
      req.flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('Libro registro could not be loaded');
      expect(root.querySelector('table')).toBeNull();
      expect(root.textContent).not.toMatch(/\d+\.\d{2}/);

      [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Retry')!.click();
      await settle();
      await flush(preview('a'), READY);
      expect(root.querySelector('[role=alert]')).toBeNull();
      expect(rows('.counts').length).toBe(3);
    });
  });

  describe('what needs review', () => {
    it('lists each entry with its kind, number and name, date and the reason in a sentence', async () => {
      await flush(
        await open(),
        blocked(
          item({}),
          item({ kind: 'income', id: 'i1', number: '260004', name: 'Spribe OÜ', date: '2026-04-30', reason: 'exempt_cause_unknown' }),
        ),
      );

      expect(rows('.review')).toEqual([
        ['ExpenseINV-9 · Cloud Inc 10/02/2026', "The client's or provider's country is missing."],
        [
          'Income260004 · Spribe OÜ 30/04/2026',
          'Exempt income without an exemption cause: AEAT asks for it and the app does not store it.',
        ],
      ]);
      expect(root.textContent).not.toContain('missing_country');
    });

    it('leaves out the number of an entry that has none', async () => {
      await flush(await open(), blocked(item({ number: null })));
      expect(rows('.review')[0][0]).toBe('Expense Cloud Inc 10/02/2026');
    });

    it('says the entity itself needs attention and points to its settings', async () => {
      await flush(
        await open(),
        blocked(item({ kind: 'entity', id: 'a', number: null, name: 'Acme', date: null, reason: 'entity_activity_missing' })),
      );

      const [entry, reason] = rows('.review')[0];
      expect(entry).toBe('Entity Acme');
      expect(reason).toContain('activity code or type');
      const link = root.querySelector<HTMLAnchorElement>('.review a')!;
      expect(text(link)).toBe('Open the entity settings');
      expect(link.getAttribute('href')).toBe('/ajustes');
    });

    it('says the file is ready and shows no review section when nothing needs review', async () => {
      await flush(await open(), READY);
      expect(root.querySelector('.review')).toBeNull();
      expect(text(root.querySelector('.match:last-of-type'))).toContain('The file is ready to download');
    });

    it('shows each reason once per entry even when an entry has several', async () => {
      await flush(await open(), blocked(item({ reason: 'missing_country' }), item({ reason: 'missing_tax_id' })));
      expect(rows('.review').map((cells) => cells[1])).toEqual([
        "The client's or provider's country is missing.",
        "The client's or provider's tax id is missing.",
      ]);
    });
  });

  describe('download', () => {
    const fileRequest = () => backend.expectOne((req) => req.url === '/api/v1/entities/a/libro-registro/file');

    it('fetches the workbook for the period and saves it under the name the backend suggests', async () => {
      const first = await open();
      const { year, quarter } = { year: yearOf(first), quarter: quarterOf(first) };
      await flush(first, READY);

      downloadButton().click();
      await settle();
      const req = fileRequest();
      expect(req.request.responseType).toBe('blob');
      expect(Number(req.request.params.get('year'))).toBe(year);
      expect(Number(req.request.params.get('quarter'))).toBe(quarter);
      const body = new Blob(['xlsx']);
      req.flush(body, { headers: { 'Content-Disposition': 'attachment; filename="2026B12345678TAcme.xlsx"' } });
      await settle();
      await fixture.whenStable();

      expect(save).toHaveBeenCalledOnce();
      expect(save).toHaveBeenCalledWith(expect.any(Blob), '2026B12345678TAcme.xlsx');
      expect(text(root.querySelector('p.match[role=status]:last-of-type'))).toContain('Downloaded: 2026B12345678TAcme.xlsx');
      expect(downloadButton().disabled).toBe(false);
    });

    it('is disabled, with the reason beside it, while anything needs review', async () => {
      await flush(await open(), blocked(item({})));

      expect(downloadButton().disabled).toBe(true);
      const reason = root.querySelector('.download .reason')!;
      expect(text(reason)).toBe('It cannot be downloaded while there are entries to review.');
      expect(downloadButton().getAttribute('aria-describedby')).toBe(reason.id);
      downloadButton().click();
      backend.expectNone((req) => req.url.endsWith('/file'));
    });

    it('says the file could not be produced, reloads the preview and saves nothing when the file is refused', async () => {
      await flush(await open(), READY);

      downloadButton().click();
      await settle();
      fileRequest().flush(new Blob(['{}']), { status: 409, statusText: 'Conflict' });
      await settle();

      // the book changed under the preview: it is requested again
      await flush(preview('a'), blocked(item({})));

      expect(save).not.toHaveBeenCalled();
      expect(root.querySelector('.notice.error[role=alert]')?.textContent).toContain('The file could not be produced');
      expect(downloadButton().disabled).toBe(true);
    });

    it('says so too when the request cannot be made', async () => {
      await flush(await open(), READY);

      downloadButton().click();
      await settle();
      fileRequest().error(new ProgressEvent('error'));
      await settle();
      await flush(preview('a'), READY);

      expect(save).not.toHaveBeenCalled();
      expect(root.querySelector('[role=alert]')?.textContent).toContain('The file could not be produced');
    });

    it('forgets the last outcome when the period changes', async () => {
      await flush(await open(), READY);
      downloadButton().click();
      await settle();
      fileRequest().flush(new Blob(['x']), { headers: { 'Content-Disposition': 'attachment; filename="a.xlsx"' } });
      await settle();
      await fixture.whenStable();
      expect(root.textContent).toContain('Downloaded: a.xlsx');

      const target = defaultPeriod().quarter === 3 ? 'Q4' : 'Q3';
      await manualChangeDetection(async () => (await quarterToggle(target)).check());
      await settle();
      await flush(preview('a'), READY);

      expect(root.textContent).not.toContain('Downloaded');
    });
  });

  describe('language', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));

    it('reads in Spanish by default: labels, amounts, dates and the reason sentences', async () => {
      await flush(await open(), blocked(item({}), item({ id: 'x2', reason: 'simplified_over_limit' })));

      expect(text(root.querySelector('.page-header .lede'))).toContain('Libro registro unificado de IRPF e IVA');
      expect(rows('.counts')).toEqual([['Ingresos', '9'], ['Gastos', '47'], ['Amortizaciones', '3']]);
      expect(rows('.comparison')).toEqual([
        ['Ingresos computables', '54.585,80 €', '54.585,80 €'],
        ['Gastos deducibles', '1.234,50 €', '1.234,50 €'],
      ]);
      expect(rows('.review')).toEqual([
        ['GastoINV-9 · Cloud Inc 10/02/2026', 'Falta el país del cliente o del proveedor.'],
        ['GastoINV-9 · Cloud Inc 10/02/2026', 'Una factura simplificada (F2) no puede superar 3.000 €.'],
      ]);
      expect(text(downloadButton())).toContain('Descargar archivo');
      expect(text(root.querySelector('.download .reason'))).toBe('No se puede descargar mientras haya entradas por revisar.');
    });

    it('formats the differing figures in Spanish in the warning', async () => {
      await flush(await open(), { ...READY, modelo_130_ingresos_computables: '1000.00' });
      expect(text(root.querySelector('.notice.warning'))).toContain(
        'Ingresos computables: archivo 54.585,80 €, Modelo 130 1.000,00 €',
      );
    });
  });

  describe('reasons', () => {
    it('every reason the backend can send has a sentence in both languages, so no raw key is ever shown', () => {
      expect(libroReviewReasonValues.length).toBeGreaterThan(0);
      for (const reason of libroReviewReasonValues) {
        const key = `libro.reason.${reason}`;
        expect(key in ES, key).toBe(true);
        expect(key in EN, key).toBe(true);
      }
    });

    it('has no sentence for a reason the backend does not send', () => {
      const keys = Object.keys(ES).filter((key) => key.startsWith('libro.reason.'));
      expect(keys.map((key) => key.slice('libro.reason.'.length)).sort()).toEqual([...libroReviewReasonValues].sort());
    });
  });
});
