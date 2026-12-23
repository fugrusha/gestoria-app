import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { LedgerFormView } from './ledger-form-page';
import { TranslatePipe } from './translate.pipe';

/**
 * What every ledger form page has around its form: a link back to the list (the list's filter and sort stay in
 * the address, a `copy` does not), the heading, and the loading, not-found and error states. The form is projected and the page
 * puts it inside an `@if (view() === 'ready')`, so it is only created once the row it edits is there.
 */
@Component({
  selector: 'app-ledger-form-frame',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, RouterLink, TranslatePipe],
  template: `
    <a class="back-link" mat-button [routerLink]="listPath()" [queryParams]="withoutCopy" queryParamsHandling="merge">
      <mat-icon aria-hidden="true">arrow_back</mat-icon>{{ 'ledger.form.backToList' | t }}
    </a>
    <h1>{{ title() }}</h1>

    @switch (view()) {
      @case ('loading') {
        <div class="state"><mat-spinner diameter="40" /></div>
      }
      @case ('not-found') {
        <div class="state">
          <p role="alert">{{ 'ledger.form.notFound' | t }}</p>
          <a mat-flat-button [routerLink]="listPath()" [queryParams]="withoutCopy" queryParamsHandling="merge">{{ 'ledger.form.backToList' | t }}</a>
        </div>
      }
      @case ('error') {
        <div class="state">
          <p role="alert">{{ 'ledger.form.loadError' | t }}</p>
          <button mat-flat-button type="button" (click)="retry.emit()">{{ 'common.retry' | t }}</button>
        </div>
      }
    }

    <ng-content />
  `,
  styles: `
    :host {
      display: block;
      // a readable width for a two-column form; the field grid itself drops to one column on phones
      max-width: 880px;
    }

    .back-link {
      margin-left: -12px;
    }

    h1 {
      margin: 8px 0 16px;
    }
  `,
})
export class LedgerFormFrame {
  readonly title = input.required<string>();
  readonly view = input.required<LedgerFormView>();
  /** The ledger's list, e.g. `/ingresos`. */
  readonly listPath = input.required<string>();
  readonly retry = output<void>();
  /** The way back keeps the list's filter and sort but never `copy` (a `null` removes it from the merge). */
  protected readonly withoutCopy = { copy: null, rectify: null };
}
