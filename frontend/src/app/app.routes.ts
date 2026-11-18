import { EnvironmentInjector, inject, runInInjectionContext } from '@angular/core';
import { CanDeactivateFn, Routes } from '@angular/router';
import { Observable, firstValueFrom, isObservable } from 'rxjs';
import { authGuard } from './core/auth-guard';
import type { UnsavedChangesPage } from './core/unsaved-changes';

/**
 * The unsaved-changes guard, with its dialog code fetched only when a confirmation is actually needed: importing
 * it here would put Material's dialog in the initial bundle, which is already over its budget.
 */
export const leaveFormGuard: CanDeactivateFn<UnsavedChangesPage> = async (page, route, state, next) => {
  if (page.canLeave()) {
    return true;
  }
  const injector = inject(EnvironmentInjector);
  const { unsavedChangesGuard } = await import('./core/unsaved-changes');
  // the guard answers a boolean or an Observable of one
  const answer = runInInjectionContext(injector, () => unsavedChangesGuard(page, route, state, next)) as boolean | Observable<boolean>;
  return isObservable(answer) ? firstValueFrom(answer) : answer;
};

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./auth/login').then((m) => m.Login) },
  { path: 'register', loadComponent: () => import('./auth/register').then((m) => m.Register) },
  {
    // Everything below needs a session and a loaded, non-empty entity list (see EntityGate).
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./entities/entity-gate').then((m) => m.EntityGate),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'gastos' },
      { path: 'gastos', loadComponent: () => import('./expenses/expense-list').then((m) => m.ExpenseList) },
      // `nuevo` before `:id`, or "nuevo" would be read as an id
      {
        path: 'gastos/nuevo',
        canDeactivate: [leaveFormGuard],
        loadComponent: () => import('./expenses/expense-form-page').then((m) => m.ExpenseFormPage),
      },
      {
        path: 'gastos/:id',
        canDeactivate: [leaveFormGuard],
        loadComponent: () => import('./expenses/expense-form-page').then((m) => m.ExpenseFormPage),
      },
      { path: 'ingresos', loadComponent: () => import('./incomes/income-list').then((m) => m.IncomeList) },
      {
        path: 'ingresos/nuevo',
        canDeactivate: [leaveFormGuard],
        loadComponent: () => import('./incomes/income-form-page').then((m) => m.IncomeFormPage),
      },
      {
        path: 'ingresos/:id',
        canDeactivate: [leaveFormGuard],
        loadComponent: () => import('./incomes/income-form-page').then((m) => m.IncomeFormPage),
      },
      { path: 'contactos', loadComponent: () => import('./contacts/contact-list').then((m) => m.ContactList) },
      { path: 'cuentas', loadComponent: () => import('./bank-accounts/bank-account-list').then((m) => m.BankAccountList) },
      { path: 'bienes', loadComponent: () => import('./assets/asset-list').then((m) => m.AssetList) },
      { path: 'modelo-130', loadComponent: () => import('./reports/modelo-130-view').then((m) => m.Modelo130View) },
      { path: 'modelo-303', loadComponent: () => import('./reports/modelo-303-view').then((m) => m.Modelo303View) },
      { path: 'modelo-349', loadComponent: () => import('./reports/modelo-349-view').then((m) => m.Modelo349View) },
      { path: 'modelo-390', loadComponent: () => import('./reports/modelo-390-view').then((m) => m.Modelo390View) },
      {
        path: 'libro-registro',
        loadComponent: () => import('./libro-registro/libro-registro-view').then((m) => m.LibroRegistroView),
      },
      {
        path: 'importar',
        loadComponent: () =>
          import('./libro-registro/libro-registro-import-view').then((m) => m.LibroRegistroImportView),
      },
      { path: 'ajustes', loadComponent: () => import('./entities/entity-settings').then((m) => m.EntitySettings) },
      { path: 'entities/new', loadComponent: () => import('./entities/create-entity').then((m) => m.CreateEntity) },
    ],
  },
  { path: '**', redirectTo: '' },
];
