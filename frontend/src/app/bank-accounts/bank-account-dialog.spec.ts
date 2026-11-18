import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { vi } from 'vitest';
import { LOCALE_KEY } from '../core/storage-keys';
import { BankAccountDialog, BankAccountDialogData } from './bank-account-dialog';
import { BankAccount } from './bank-accounts-data';

// The specs read the English copy; Spanish, the default, is covered where it matters.
beforeEach(() => localStorage.setItem(LOCALE_KEY, 'en'));

const saved: BankAccount = { id: 'b1', entity_id: 'e1', iban: 'ES9121000418450200051332', label: 'Principal' };

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('BankAccountDialog', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<BankAccountDialog>;
  let loader: HarnessLoader;
  let close: ReturnType<typeof vi.fn>;

  async function open(data: BankAccountDialogData): Promise<void> {
    close = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BankAccountDialog);
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
  }

  const formField = (label: RegExp) => loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
  const input = async (label: RegExp) => (await (await formField(label)).getControl()) as MatInputHarness;
  const save = async (label = 'Save') => {
    await (await loader.getHarness(MatButtonHarness.with({ text: label }))).click();
    await settle();
  };
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  afterEach(() => backend.verify());

  describe('creating', () => {
    beforeEach(() => open({ entityId: 'e1' }));

    it('is titled as a new account and has an IBAN and an optional label', async () => {
      expect((fixture.nativeElement as HTMLElement).querySelector('h2')?.textContent).toBe('New bank account');
      expect(await (await input(/^IBAN/)).getValue()).toBe('');
      expect(await (await input(/^Label \(optional\)/)).getValue()).toBe('');
    });

    it('sends an IBAN typed with spaces as typed and no label, then closes with the saved account', async () => {
      await (await input(/^IBAN/)).setValue('es91 2100 0418 4502 0005 1332');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/bank-accounts' });
      expect(req.request.body).toEqual({ iban: 'es91 2100 0418 4502 0005 1332' });
      expect('label' in req.request.body).toBe(false);
      req.flush({ ...saved, label: null }, { status: 201, statusText: 'Created' });
      await settle();

      expect(close).toHaveBeenCalledWith({ ...saved, label: null });
    });

    it('sends the label too, trimmed', async () => {
      await (await input(/^IBAN/)).setValue(saved.iban);
      await (await input(/^Label/)).setValue('  Cuenta de impuestos ');
      await save();

      const req = backend.expectOne({ method: 'POST', url: '/api/v1/entities/e1/bank-accounts' });
      expect(req.request.body).toEqual({ iban: saved.iban, label: 'Cuenta de impuestos' });
      req.flush({ ...saved, label: 'Cuenta de impuestos' }, { status: 201, statusText: 'Created' });
      await settle();
    });

    it.each([['empty', ''], ['only spaces', '   ']])('does not submit and says the IBAN is missing when it is %s', async (_, value) => {
      await (await input(/^IBAN/)).setValue(value);
      await save();

      backend.expectNone(() => true);
      expect(text()).toContain('IBAN is required');
      expect(close).not.toHaveBeenCalled();
    });

    it('does not submit a label of more than 100 characters', async () => {
      await (await input(/^IBAN/)).setValue(saved.iban);
      await (await input(/^Label/)).setValue('x'.repeat(101));
      await save();

      backend.expectNone(() => true);
      expect(text()).toContain('100 characters at most');
    });

    it('stays open with the input intact and says the IBAN is already there on a 409', async () => {
      await (await input(/^IBAN/)).setValue('ES91 2100 0418 4502 0005 1332');
      await (await input(/^Label/)).setValue('Principal');
      await save();

      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/e1/bank-accounts' })
        .flush({ detail: 'Bank account already exists for this IBAN' }, { status: 409, statusText: 'Conflict' });
      await settle();
      await fixture.whenStable();

      expect(close).not.toHaveBeenCalled();
      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain(
        'This entity already has an account with that IBAN.',
      );
      expect(await (await input(/^IBAN/)).getValue()).toBe('ES91 2100 0418 4502 0005 1332');
      expect(await (await input(/^Label/)).getValue()).toBe('Principal');
    });

    it('stays open with the input intact and says the IBAN is not valid on a 422', async () => {
      await (await input(/^IBAN/)).setValue('ES92 2100 0418 4502 0005 1332');
      await save();

      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/e1/bank-accounts' })
        .flush({ detail: [{ loc: ['body', 'iban'], msg: 'Value error' }] }, { status: 422, statusText: 'Unprocessable' });
      await settle();
      await fixture.whenStable();

      expect(close).not.toHaveBeenCalled();
      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('The IBAN is not valid.');
      expect(await (await input(/^IBAN/)).getValue()).toBe('ES92 2100 0418 4502 0005 1332');
    });

    it('can be cancelled without a request', async () => {
      await (await loader.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();

      backend.expectNone(() => true);
    });
  });

  describe('editing', () => {
    beforeEach(() => open({ entityId: 'e1', account: saved }));

    it('is titled as an edit and shows the stored IBAN and label', async () => {
      expect((fixture.nativeElement as HTMLElement).querySelector('h2')?.textContent).toBe('Edit bank account');
      expect(await (await input(/^IBAN/)).getValue()).toBe('ES9121000418450200051332');
      expect(await (await input(/^Label/)).getValue()).toBe('Principal');
    });

    it('sends both fields, so a label-only edit resends the IBAN unchanged', async () => {
      await (await input(/^Label/)).setValue('Ahorro');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/bank-accounts/b1' });
      expect(req.request.body).toEqual({ iban: saved.iban, label: 'Ahorro' });
      req.flush({ ...saved, label: 'Ahorro' });
      await settle();

      expect(close).toHaveBeenCalledWith({ ...saved, label: 'Ahorro' });
    });

    it('sends an emptied label as null so it is cleared', async () => {
      await (await input(/^Label/)).setValue('   ');
      await save();

      const req = backend.expectOne({ method: 'PATCH', url: '/api/v1/entities/e1/bank-accounts/b1' });
      expect(req.request.body).toEqual({ iban: saved.iban, label: null });
      req.flush({ ...saved, label: null });
      await settle();
    });

    it('does not submit once the IBAN is emptied', async () => {
      await (await input(/^IBAN/)).setValue('');
      await save();

      backend.expectNone(() => true);
      expect(text()).toContain('IBAN is required');
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => {
      localStorage.removeItem(LOCALE_KEY);
      return open({ entityId: 'e1' });
    });

    it('reads its title, labels and messages in Spanish, keeping the term IBAN', async () => {
      expect((fixture.nativeElement as HTMLElement).querySelector('h2')?.textContent).toBe('Nueva cuenta bancaria');
      expect(await (await input(/^IBAN/)).getValue()).toBe('');
      expect(await (await input(/^Etiqueta \(opcional\)/)).getValue()).toBe('');

      await save('Guardar');
      expect(text()).toContain('Escribe el IBAN');

      await (await input(/^IBAN/)).setValue('ES92 2100 0418 4502 0005 1332');
      await save('Guardar');
      backend
        .expectOne({ method: 'POST', url: '/api/v1/entities/e1/bank-accounts' })
        .flush({}, { status: 409, statusText: 'Conflict' });
      await settle();
      await fixture.whenStable();
      expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain(
        'Esta entidad ya tiene una cuenta con ese IBAN.',
      );
    });
  });
});
