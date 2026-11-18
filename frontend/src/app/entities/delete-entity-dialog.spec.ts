import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { DeleteEntityDialog } from './delete-entity-dialog';

const alpha: LegalEntity = {
  id: 'a',
  name: 'Alpha SL',
  nif: 'B12345678',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
};
const beta: LegalEntity = { ...alpha, id: 'b', name: 'Beta', nif: 'X7654321L' };
const COUNTS = { income_count: 3, expense_count: 2, asset_count: 1, contact_count: 4, account_count: 2 };
const SUMMARY_URL = '/api/v1/entities/a/summary';

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('DeleteEntityDialog', () => {
  let backend: HttpTestingController;
  let fixture: ComponentFixture<DeleteEntityDialog>;
  let root: HTMLElement;
  let close: ReturnType<typeof vi.fn>;
  let context: EntityContext;

  /** Opens the dialog for `alpha`; answers the counts request with `counts`, or leaves it pending for the test. */
  async function open(counts: object | 'pending' = COUNTS): Promise<void> {
    close = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { entity: alpha } },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(TokenStore).set('tok');
    context = TestBed.inject(EntityContext);
    TestBed.tick();
    backend.expectOne('/api/v1/entities').flush([alpha, beta]);
    await settle();

    fixture = TestBed.createComponent(DeleteEntityDialog);
    root = fixture.nativeElement;
    // The counts are requested as the dialog opens, before anything is shown.
    if (counts !== 'pending') {
      backend.expectOne(SUMMARY_URL).flush(counts);
    }
    await settle();
    await fixture.whenStable();
  }

  const deleteButton = () => root.querySelector<HTMLButtonElement>('button[type=submit]')!;

  async function typeName(value: string): Promise<void> {
    const input = root.querySelector('input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
    await fixture.whenStable();
  }

  async function submitForm(): Promise<void> {
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
  });

  afterEach(() => backend.verify());

  describe('Deleting an entity needs a typed confirmation', () => {
    it('states how many of each will be deleted and that it cannot be undone', async () => {
      await open();

      const items = [...root.querySelectorAll('li')].map((item) => item.textContent?.trim());
      expect(items).toEqual(['3 incomes', '2 expenses', '1 investment asset', '4 contacts', '2 bank accounts']);
      expect(root.textContent).toContain('This cannot be undone.');
      expect(root.querySelector('h2')?.textContent).toContain('Delete "Alpha SL"');
    });

    it('asks the backend for the counts each time it opens, so they are current', async () => {
      await open();
      expect(root.textContent).toContain('3 incomes');

      // The user adds an income, then opens the confirmation again: a new dialog, a new request.
      const again = TestBed.createComponent(DeleteEntityDialog);
      backend.expectOne(SUMMARY_URL).flush({ ...COUNTS, income_count: 4 });
      await settle();
      await again.whenStable();

      expect(again.nativeElement.textContent).toContain('4 incomes');
    });

    it('uses the singular for one of something', async () => {
      await open({ income_count: 1, expense_count: 0, asset_count: 1, contact_count: 1, account_count: 1 });

      const items = [...root.querySelectorAll('li')].map((item) => item.textContent?.trim());
      expect(items).toEqual(['1 income', '0 expenses', '1 investment asset', '1 contact', '1 bank account']);
    });

    it.each([
      ['empty', ''],
      ['partial', 'Alpha'],
      ['a different letter case', 'alpha sl'],
      ['the name with something added', 'Alpha SL 2'],
    ])('keeps Delete disabled while the typed text is %s', async (_, typed) => {
      await open();
      await typeName(typed);

      expect(deleteButton().disabled).toBe(true);
    });

    it('enables Delete when the name is typed, ignoring surrounding spaces', async () => {
      await open();
      expect(deleteButton().disabled).toBe(true);

      await typeName('  Alpha SL ');

      expect(deleteButton().disabled).toBe(false);
    });

    it('does not delete when Enter submits a text that is not the name', async () => {
      await open();
      await typeName('Alpha');

      await submitForm();

      backend.expectNone({ method: 'DELETE', url: '/api/v1/entities/a' });
      expect(close).not.toHaveBeenCalled();
    });

    it('keeps Delete disabled until the counts are known, even with the right name', async () => {
      await open('pending');
      await typeName('Alpha SL');
      expect(root.querySelector('[role=status]')?.textContent).toContain('Checking');
      expect(deleteButton().disabled).toBe(true);

      backend.expectOne(SUMMARY_URL).flush(COUNTS);
      await settle();
      await fixture.whenStable();

      expect(deleteButton().disabled).toBe(false);
    });

    it('says the counts could not be checked, and offers to retry, when that request fails', async () => {
      await open('pending');
      backend.expectOne(SUMMARY_URL).flush({}, { status: 500, statusText: 'Server Error' });
      await settle();
      await fixture.whenStable();
      await typeName('Alpha SL');

      expect(root.querySelector('[role=alert]')?.textContent).toContain('could not be checked');
      expect(deleteButton().disabled).toBe(true);

      root.querySelector<HTMLButtonElement>('mat-dialog-content button')!.click();
      await settle();
      backend.expectOne(SUMMARY_URL).flush(COUNTS);
      await settle();
      await fixture.whenStable();

      expect(root.textContent).toContain('3 incomes');
      expect(deleteButton().disabled).toBe(false);
    });

    it('deletes the entity, removes it from the list and closes with true', async () => {
      await open();
      await typeName('Alpha SL');

      await submitForm();
      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a' }).flush(null, { status: 204, statusText: 'No Content' });
      await settle();

      expect(close).toHaveBeenCalledWith(true);
      expect(context.entities()).toEqual([beta]);
    });

    it('closes without deleting when cancelled', async () => {
      await open();
      await typeName('Alpha SL');

      const cancel = [...root.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Cancel');
      expect(cancel).toBeDefined();
      // MatDialogClose closes through the dialog reference with the value bound to it.
      cancel!.click();
      await settle();

      backend.expectNone({ method: 'DELETE', url: '/api/v1/entities/a' });
      expect(close).toHaveBeenCalledWith(false);
      expect(context.entities()).toEqual([alpha, beta]);
    });

    it('stays open with the failure shown, and the entity remains, when the backend rejects the deletion', async () => {
      await open();
      await typeName('Alpha SL');

      await submitForm();
      backend.expectOne({ method: 'DELETE', url: '/api/v1/entities/a' }).flush({ detail: 'Cannot delete' }, { status: 409, statusText: 'Conflict' });
      await settle();
      await fixture.whenStable();

      expect(close).not.toHaveBeenCalled();
      expect(root.querySelector('[role=alert]')?.textContent).toContain('Cannot delete');
      expect(context.entities()).toEqual([alpha, beta]);
      expect(root.querySelector('input')!.value).toBe('Alpha SL');
      expect(deleteButton().disabled).toBe(false);
    });
  });

  describe('in Spanish', () => {
    beforeEach(() => localStorage.removeItem(LOCALE_KEY));

    it('reads the title, counts, warning, field and buttons in Spanish', async () => {
      await open();

      expect(root.querySelector('h2')?.textContent).toContain('Eliminar «Alpha SL»');
      const items = [...root.querySelectorAll('li')].map((item) => item.textContent?.trim());
      expect(items).toEqual(['3 ingresos', '2 gastos', '1 bien de inversión', '4 contactos', '2 cuentas bancarias']);
      expect(root.textContent).toContain('Esta acción no se puede deshacer.');
      expect(root.querySelector('mat-label')?.textContent).toContain('Escribe «Alpha SL» para confirmar');
      expect(deleteButton().textContent?.trim()).toBe('Eliminar entidad');
      expect([...root.querySelectorAll('button')].some((button) => button.textContent?.trim() === 'Cancelar')).toBe(true);
    });
  });
});
