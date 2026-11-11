import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { Login } from '../auth/login';
import { ExpenseDialog } from '../expenses/expense-dialog';
import { LOCALE_KEY } from './storage-keys';

// jsdom has no layout, so this cannot show that fields no longer overlap (the browser check in
// frontend/DESIGN.md does); it only pins the setting that makes a wrapped hint or error grow its
// field instead of spilling over the next one.
describe('DYNAMIC_SUBSCRIPT', () => {
  beforeEach(() => localStorage.setItem(LOCALE_KEY, 'en'));

  /** Material puts the sizing mode on each field's subscript wrapper (the area under the control). */
  function fixedSubscripts(root: HTMLElement): { total: number; fixed: number } {
    const wrappers = Array.from(root.querySelectorAll('mat-form-field .mat-mdc-form-field-subscript-wrapper'));
    return {
      total: wrappers.length,
      fixed: wrappers.filter((wrapper) => !wrapper.classList.contains('mat-mdc-form-field-subscript-dynamic-size')).length,
    };
  }

  it('applies to every field of a create dialog, the contact picker included', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { entityId: 'e1' } },
        { provide: MatDialogRef, useValue: { close: () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(ExpenseDialog);
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/entities/e1/contacts').flush([]);
    await fixture.whenStable();

    const { total, fixed } = fixedSubscripts(fixture.nativeElement);
    expect(total).toBeGreaterThan(5);
    expect(fixed).toBe(0);
  });

  it('applies to the fields of a stacked auth form', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const fixture = TestBed.createComponent(Login);
    await fixture.whenStable();

    const { total, fixed } = fixedSubscripts(fixture.nativeElement);
    expect(total).toBe(2);
    expect(fixed).toBe(0);
  });
});
