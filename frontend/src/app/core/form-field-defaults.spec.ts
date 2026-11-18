import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Login } from '../auth/login';
import { ExpenseForm } from '../expenses/expense-form';
import { IncomeForm } from '../incomes/income-form';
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

  it('applies to every field of the create gasto form, the contact picker included', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(ExpenseForm);
    fixture.componentRef.setInput('entityId', 'e1');
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/entities/e1/contacts').flush([]);
    await fixture.whenStable();

    const { total, fixed } = fixedSubscripts(fixture.nativeElement);
    expect(total).toBeGreaterThan(5);
    expect(fixed).toBe(0);
  });

  it('applies to every field of the create ingreso form, the contact picker included', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(IncomeForm);
    fixture.componentRef.setInput('entityId', 'e1');
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    const backend = TestBed.inject(HttpTestingController);
    backend.expectOne('/api/v1/entities/e1/contacts').flush([]);
    backend.expectOne((request) => request.url === '/api/v1/entities/e1/incomes/next-number').flush({ invoice_number: '260001' });
    backend.expectOne('/api/v1/entities/e1/bank-accounts').flush([]);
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
