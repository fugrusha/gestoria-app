import { Routes } from '@angular/router';
import { authGuard } from './core/auth-guard';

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
      { path: 'ingresos', loadComponent: () => import('./incomes/income-list').then((m) => m.IncomeList) },
      { path: 'contactos', loadComponent: () => import('./contacts/contact-list').then((m) => m.ContactList) },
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
