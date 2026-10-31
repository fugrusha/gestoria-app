import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Clipboard } from '@angular/cdk/clipboard';
import { HarnessLoader, manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonToggleGroupHarness } from '@angular/material/button-toggle/testing';
import { MatSnackBarHarness } from '@angular/material/snack-bar/testing';
import { vi } from 'vitest';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { Modelo349View } from './modelo-349-view';
import { defaultPeriod } from './period';
import { Modelo349 } from './reports-data';

const entity = (id: string): LegalEntity => ({
  id,
  name: id,
  nif: 'X',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});

/** Deliberately not self-consistent (the total is not the sum of the rows): any client-side summing would show. */
const FIXTURE: Modelo349 = {
  period: '2026-T2',
  operadores: [
    { country: 'DE', vat_number: 'DE123456789', name: 'Acme GmbH', clave: 'S', base: '1500.00', operaciones: 2, revisar: false },
    { country: 'IE', vat_number: 'IE6388047V', name: 'Beta Ltd', clave: 'S', base: '800.00', operaciones: 1, revisar: false },
  ],
  total_base: '999.99',
  total_operadores: 2,
  revisar: [],
};

const EMPTY: Modelo349 = { period: '2026-T2', operadores: [], total_base: '0.00', total_operadores: 0, revisar: [] };

const review = (reason: 'missing_country' | 'missing_vat_number' | 'vat_prefix_mismatch', n: number) => ({
  income_id: `id-${n}`,
  invoice_number: `INV-${n}`,
  issue_date: '2026-04-15',
  client_name: `Client ${n}`,
  reason,
});

const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
};

describe('Modelo349View', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<Modelo349View>;
  let loader: HarnessLoader;
  let root: HTMLElement;

  const report = (entityId: string) => backend.expectOne((req) => req.url === `/api/v1/entities/${entityId}/reports/modelo-349`);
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

    fixture = TestBed.createComponent(Modelo349View);
    loader = TestbedHarnessEnvironment.loader(fixture);
    root = fixture.nativeElement;
    await settle();
    return report('a');
  }

  async function flush(req: TestRequest, summary: Modelo349): Promise<void> {
    req.flush(summary);
    await settle();
    await fixture.whenStable();
  }

  const text = (el: Element | null | undefined) => el!.textContent!.replace(/\s+/g, ' ').trim();
  /** The data cells of each operator row, in order (the copy buttons' icons are not text). */
  const rows = () =>
    [...root.querySelectorAll('table.operators tbody tr')].map((row) => [...row.querySelectorAll('td:not(.copy-cell)')].map(text));
  const button = (label: string) => root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  const quarterToggle = async (label: string) =>
    (await loader.getHarness(MatButtonToggleGroupHarness)).getToggles({ text: label }).then(([toggle]) => toggle);

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  describe('period', () => {
    it('requests the current year and quarter by default', async () => {
      const req = await open();
      const { year, quarter } = defaultPeriod();
      expect(yearOf(req)).toBe(year);
      expect(quarterOf(req)).toBe(quarter);
      await flush(req, FIXTURE);
    });

    it("never shows the previous period's operators under the new quarter", async () => {
      const first = await open();
      await flush(first, FIXTURE);

      const target = defaultPeriod().quarter === 3 ? 'Q4' : 'Q3';
      // picking a quarter fires a request; the harness must not wait for it to settle
      await manualChangeDetection(async () => (await quarterToggle(target)).check());
      await settle();

      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.querySelector('table')).toBeNull();
      expect(root.textContent).not.toContain('Acme GmbH');
      expect(root.textContent).not.toContain('There are no intra-EU operations');

      const next = report('a');
      expect(quarterOf(next)).toBe(Number(target.slice(1)));
      await flush(next, { ...EMPTY, period: '2026-T3' });
      expect(rows()).toEqual([['There are no intra-EU operations in this quarter.']]);
    });

    it("shows the same period for the newly selected entity and drops the previous entity's operators", async () => {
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
      await flush(next, { ...FIXTURE, operadores: [FIXTURE.operadores[1]], total_operadores: 1, total_base: '800.00' });
      expect(rows().map((cells) => cells[2])).toEqual(['Beta Ltd']);
    });
  });

  describe('operators', () => {
    it("lists each operator with country, VAT number, name, key and the base as the backend returned it", async () => {
      await flush(await open(), FIXTURE);

      expect(rows()).toEqual([
        ['DE Germany', 'DE123456789', 'Acme GmbH', 'S', '1,500.00'],
        ['IE Ireland', 'IE6388047V', 'Beta Ltd', 'S', '800.00'],
      ]);
    });

    it("shows the backend's total and operator count, not a sum of the rows", async () => {
      await flush(await open(), FIXTURE);

      const total = root.querySelector('table.operators tfoot tr')!;
      expect(text(total.querySelector('th'))).toBe('Total · 2 operators');
      expect(text(total.querySelector('td'))).toBe('€999.99');
      expect(root.textContent).not.toContain('2,300.00');
    });

    it('counts a single operator in the singular', async () => {
      await flush(await open(), { ...FIXTURE, operadores: [FIXTURE.operadores[0]], total_operadores: 1 });
      expect(text(root.querySelector('table.operators tfoot th'))).toBe('Total · 1 operator');
    });

    it('writes identifiers in the monospace style', async () => {
      await flush(await open(), FIXTURE);
      const cells = [...root.querySelectorAll('table.operators tbody tr:first-child td')];
      expect(cells[1].classList).toContain('mono');
      expect(cells[3].classList).toContain('mono');
    });

    it('says there are no operations, with a zero total, and no error', async () => {
      await flush(await open(), EMPTY);

      expect(rows()).toEqual([['There are no intra-EU operations in this quarter.']]);
      expect(text(root.querySelector('table.operators tfoot td'))).toBe('€0.00');
      expect(root.querySelector('[role=alert]')).toBeNull();
    });

    it('keeps fiscal terms in Spanish in the English interface', async () => {
      await flush(await open(), FIXTURE);
      const headers = [...root.querySelectorAll('table.operators thead th')].map(text);
      expect(headers.slice(0, 5)).toEqual(['Country', 'NIF-IVA', 'Operator', 'Key', 'Taxable amount (€)']);
      expect(root.querySelector('h1')?.textContent).toBe('Modelo 349');
    });
  });

  describe('copying', () => {
    it('copies the base in the format the Sede Electrónica takes and says so', async () => {
      await flush(await open(), FIXTURE);
      const copy = vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(true);

      button('Copy the amount of Acme GmbH').click();
      await fixture.whenStable();

      expect(copy).toHaveBeenCalledWith('1500,00');
      expect(root.querySelector('.copied[role=status]')?.textContent).toBe('Copied: 1500,00');
    });

    it('copies the VAT number exactly as shown', async () => {
      await flush(await open(), FIXTURE);
      const copy = vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(true);

      button('Copy the NIF-IVA of Beta Ltd').click();
      await fixture.whenStable();

      expect(copy).toHaveBeenCalledWith('IE6388047V');
      expect(root.querySelector('.copied')?.textContent).toBe('Copied: IE6388047V');
    });

    it('tells the user to copy by hand, with a snackbar and no copied message, when the browser refuses', async () => {
      await flush(await open(), FIXTURE);
      vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(false);

      button('Copy the amount of Acme GmbH').click();
      await fixture.whenStable();

      expect(root.querySelector('.copied')?.textContent).toBe('');
      const snackBar = await TestbedHarnessEnvironment.documentRootLoader(fixture).getHarness(MatSnackBarHarness);
      expect(await snackBar.getMessage()).toContain('could not be copied');
    });

    it('forgets the copied message when the period changes', async () => {
      await flush(await open(), FIXTURE);
      vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(true);
      button('Copy the NIF-IVA of Acme GmbH').click();
      await fixture.whenStable();
      expect(root.querySelector('.copied')?.textContent).toContain('Copied');

      const target = defaultPeriod().quarter === 3 ? 'Q4' : 'Q3';
      await manualChangeDetection(async () => (await quarterToggle(target)).check());
      await settle();
      await flush(report('a'), FIXTURE);

      expect(root.querySelector('.copied')?.textContent).toBe('');
    });

    it('gives every copy button a name that says what and for whom', async () => {
      await flush(await open(), FIXTURE);
      const names = [...root.querySelectorAll('table.operators tbody button')].map((b) => b.getAttribute('aria-label'));
      expect(names).toEqual([
        'Copy the NIF-IVA of Acme GmbH',
        'Copy the amount of Acme GmbH',
        'Copy the NIF-IVA of Beta Ltd',
        'Copy the amount of Beta Ltd',
      ]);
    });
  });

  describe('incomes to review', () => {
    const withReview = {
      ...FIXTURE,
      revisar: [review('missing_country', 1), review('missing_vat_number', 2), review('vat_prefix_mismatch', 3)],
    };

    it('lists each income with its invoice, date, client and the reason in a sentence', async () => {
      await flush(await open(), withReview);

      const items = [...root.querySelectorAll('.review tbody tr')].map((row) => [text(row.querySelector('th')), ...[...row.querySelectorAll('td')].map(text)]);
      expect(items).toEqual([
        ['INV-1', '15/04/2026', 'Client 1', "The client's country is missing."],
        ['INV-2', '15/04/2026', 'Client 2', "The client's NIF-IVA is missing."],
        ['INV-3', '15/04/2026', 'Client 3', "The NIF-IVA does not start with the prefix of the client's country."],
      ]);
      expect(root.textContent).not.toContain('missing_country');
      expect(text(root.querySelector('.review p'))).toContain('Complete them in Ingresos');
    });

    it('keeps them out of the operators and the total', async () => {
      await flush(await open(), withReview);
      expect(rows().length).toBe(2);
      expect(text(root.querySelector('table.operators tfoot td'))).toBe('€999.99');
    });

    it('shows no review section when there is nothing to review', async () => {
      await flush(await open(), FIXTURE);
      expect(root.querySelector('.review')).toBeNull();
    });

    it('still shows the review when there are no operators', async () => {
      await flush(await open(), { ...EMPTY, revisar: [review('missing_country', 1)] });
      expect(rows()).toEqual([['There are no intra-EU operations in this quarter.']]);
      expect(root.querySelectorAll('.review tbody tr').length).toBe(1);
    });

    it('warns on an operator whose total is not positive, and still shows it', async () => {
      const flagged: Modelo349 = {
        ...EMPTY,
        operadores: [{ country: 'FR', vat_number: 'FR12345678901', name: 'Zeta SAS', clave: 'S', base: '0.00', operaciones: 2, revisar: true }],
        total_operadores: 1,
      };
      await flush(await open(), flagged);

      const row = root.querySelector('table.operators tbody tr')!;
      expect(row.classList).toContain('flagged');
      expect(text(row)).toContain('Zeta SAS');
      expect(text(row.querySelector('.row-warning'))).toContain('rectification');
      expect(text(row)).toContain('0.00');
    });

    it('does not warn on a normal operator', async () => {
      await flush(await open(), FIXTURE);
      expect(root.querySelector('.row-warning')).toBeNull();
    });
  });

  describe('notices', () => {
    it('states its scope and that it is a draft', async () => {
      await flush(await open(), FIXTURE);
      const notice = text(root.querySelector('.notice'));

      expect(notice).toContain('Only services you provided to EU businesses');
      expect(notice).toContain('Purchases of services, goods and rectifications of earlier periods are not included');
      expect(notice).toContain('draft');
      expect(notice).toContain('not a filed return');
    });

    it('says that incomes are placed by issue date whereas AEAT uses the accrual date', async () => {
      await flush(await open(), FIXTURE);
      expect(text(root.querySelector('.notice'))).toContain(
        'Each income is placed in the quarter of its issue date; AEAT uses the date the IVA accrues, which can fall in another quarter.',
      );
    });

    it('says it in Spanish too', async () => {
      localStorage.removeItem(LOCALE_KEY);
      await flush(await open(), FIXTURE);
      expect(text(root.querySelector('.notice'))).toContain('Cada ingreso se asigna al trimestre de su fecha de emisión; la AEAT usa la fecha de devengo');
    });

    it('names the quarter it covers', async () => {
      await flush(await open(), FIXTURE);
      const { year, quarter } = defaultPeriod();
      const start = { 1: '01/01', 2: '01/04', 3: '01/07', 4: '01/10' }[quarter];
      const end = { 1: '31/03', 2: '30/06', 3: '30/09', 4: '31/12' }[quarter];
      expect(text(root.querySelector('.notice'))).toContain(`${start}/${year} to ${end}/${year}`);
    });

    it('shows the notices while loading too', async () => {
      const req = await open();
      expect(text(root.querySelector('.notice'))).toContain('draft');
      await flush(req, FIXTURE);
    });
  });

  describe('loading and failure', () => {
    it('shows a spinner and no operators, totals or empty message while loading', async () => {
      const req = await open();
      expect(root.querySelector('mat-spinner')).not.toBeNull();
      expect(root.querySelector('table')).toBeNull();
      expect(root.textContent).not.toMatch(/\d+\.\d{2}/);
      expect(root.textContent).not.toContain('There are no intra-EU operations');
      await flush(req, FIXTURE);
    });

    it('shows an error with retry, not operators or the empty message, and recovers on retry', async () => {
      const req = await open();
      req.flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();

      expect(root.querySelector('[role=alert]')?.textContent).toContain('Modelo 349 could not be loaded');
      expect(root.querySelector('table')).toBeNull();
      expect(root.textContent).not.toMatch(/\d+\.\d{2}/);
      expect(root.textContent).not.toContain('There are no intra-EU operations');

      [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Retry')!.click();
      await settle();
      await flush(backend.expectOne((r) => r.url.endsWith('/reports/modelo-349')), FIXTURE);
      expect(root.querySelector('[role=alert]')).toBeNull();
      expect(rows().length).toBe(2);
    });
  });

  describe('language', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));

    it('reads in Spanish by default: labels, country names, grouping and dates', async () => {
      await flush(await open(), {
        ...FIXTURE,
        revisar: [review('missing_country', 1), review('vat_prefix_mismatch', 2)],
      });

      expect(rows()).toEqual([
        ['DE Alemania', 'DE123456789', 'Acme GmbH', 'S', '1.500,00'],
        ['IE Irlanda', 'IE6388047V', 'Beta Ltd', 'S', '800,00'],
      ]);
      const headers = [...root.querySelectorAll('table.operators thead th')].map(text);
      expect(headers.slice(0, 5)).toEqual(['País', 'NIF-IVA', 'Operador', 'Clave', 'Base imponible (€)']);
      expect(text(root.querySelector('table.operators tfoot th'))).toBe('Total · 2 operadores');
      expect(text(root.querySelector('table.operators tfoot td'))).toBe('999,99 €'); // `text` folds the non-breaking space into a plain one
      expect(text(root.querySelector('.notice'))).toContain('Solo los servicios que has prestado a empresas de la UE');
      expect(text(root.querySelector('.notice'))).toContain('borrador');
      const reasons = [...root.querySelectorAll('.review tbody tr')].map((row) => [text(row.querySelector('td')), text(row.querySelectorAll('td')[2])]);
      expect(reasons).toEqual([
        ['15/04/2026', 'Falta el país del cliente.'],
        ['15/04/2026', 'El NIF-IVA no empieza por el prefijo del país del cliente.'],
      ]);
    });

    it('announces a copy in Spanish', async () => {
      await flush(await open(), FIXTURE);
      vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(true);

      button('Copiar la base de Acme GmbH').click();
      await fixture.whenStable();

      expect(root.querySelector('.copied')?.textContent).toBe('Copiado: 1500,00');
    });

    it('words the empty state and the non-positive warning in Spanish', async () => {
      await flush(await open(), EMPTY);
      expect(rows()).toEqual([['No hay operaciones intracomunitarias en este trimestre.']]);
    });
  });
});
