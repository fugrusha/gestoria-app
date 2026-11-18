import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './core/auth';
import { LanguageSwitcher } from './core/language-switcher';
import { TranslatePipe } from './core/translate.pipe';
import { EntitySwitcher } from './entities/entity-switcher';

interface NavLink {
  path: string;
  label: string;
  icon: string;
}

/** The shell's groups, in the order an autónomo works: record, file by tax, then export the books for AEAT's import. */
const NAV: ReadonlyArray<{ heading: string; links: NavLink[] }> = [
  {
    heading: 'nav.books',
    links: [
      { path: '/gastos', label: 'nav.expenses', icon: 'receipt_long' },
      { path: '/ingresos', label: 'nav.incomes', icon: 'request_quote' },
      { path: '/bienes', label: 'nav.assets', icon: 'inventory_2' },
      { path: '/contactos', label: 'nav.contacts', icon: 'contacts' },
      { path: '/cuentas', label: 'nav.bankAccounts', icon: 'account_balance' },
    ],
  },
  {
    heading: 'nav.irpf',
    links: [{ path: '/modelo-130', label: 'nav.modelo130', icon: 'description' }],
  },
  {
    heading: 'nav.iva',
    links: [
      { path: '/modelo-303', label: 'nav.modelo303', icon: 'description' },
      { path: '/modelo-390', label: 'nav.modelo390', icon: 'description' },
    ],
  },
  {
    heading: 'nav.intraEu',
    links: [{ path: '/modelo-349', label: 'nav.modelo349', icon: 'description' }],
  },
  {
    heading: 'nav.export',
    links: [
      { path: '/libro-registro', label: 'nav.libroRegistro', icon: 'download' },
      { path: '/importar', label: 'nav.libroImport', icon: 'upload_file' },
    ],
  },
];

/**
 * The app shell. Signed in: a side navigation that is always open from 1024px and a drawer
 * behind a top bar below that. Signed out: a top bar with the name and the language only.
 */
@Component({
  imports: [
    EntitySwitcher,
    LanguageSwitcher,
    MatButtonModule,
    MatIconModule,
    MatSidenavModule,
    MatToolbarModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslatePipe,
  ],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly nav = NAV;

  /** Wide enough for the navigation to stay open beside the content. */
  protected readonly wide = toSignal(
    inject(BreakpointObserver)
      .observe('(min-width: 1024px)')
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
}
