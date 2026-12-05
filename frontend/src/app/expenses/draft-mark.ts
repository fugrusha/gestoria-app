import { Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { I18n } from '../core/i18n';
import { TranslatePipe } from '../core/translate.pipe';
import { DraftFieldState, FieldMark, warningAmount, warningText } from './expense-draft';

const ICONS: Record<DraftFieldState, string> = {
  found: 'check_circle',
  suggested: 'lightbulb',
  missing: 'edit',
  warning: 'warning',
};

/**
 * How an imported field was obtained: an icon and a word (read / suggested / to fill in / check), so the meaning never
 * rests on colour, and the reason when the draft gave one. Shown as the end hint of the field it belongs to.
 */
@Component({
  selector: 'app-draft-mark',
  imports: [MatIconModule, TranslatePipe],
  template: `
    <span class="mark" [class]="'mark ' + mark().state">
      <mat-icon aria-hidden="true">{{ icon() }}</mat-icon>
      <span>{{ 'import.mark.' + mark().state | t }}</span>
    </span>
    @if (reason(); as text) {
      <span class="reason">{{ text }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-direction: column;
      align-items: flex-end;
      text-align: end;
    }
    .mark {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-weight: 500;
      color: var(--gs-text-2);
    }
    .mark mat-icon {
      width: 16px;
      height: 16px;
      font-size: 16px;
    }
    .mark.warning {
      color: var(--gs-warning);
    }
    .mark.missing {
      color: var(--gs-text);
    }
    .mark.found {
      color: var(--gs-success);
    }
    .reason {
      color: var(--gs-text-2);
    }
  `,
})
export class DraftMark {
  private readonly i18n = inject(I18n);
  readonly mark = input.required<FieldMark>();

  protected readonly icon = computed(() => ICONS[this.mark().state]);
  protected readonly reason = computed(() => {
    const mark = this.mark();
    return mark.code
      ? warningText(this.i18n.t, mark.code, mark.message, warningAmount(this.i18n.locale(), mark))
      : '';
  });
}
