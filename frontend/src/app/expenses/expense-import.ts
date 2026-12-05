import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { EntityContext } from '../core/entity-context';
import { I18n } from '../core/i18n';
import { TranslatePipe } from '../core/translate.pipe';
import { ExpenseForm } from './expense-form';
import { RECOGNIZER_NAMES, isKnownErrorCode, rejection, warningAmount, warningText } from './expense-draft';
import { ExpenseDraft, ExpensesData } from './expenses-data';

type ImportState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  /** The draft was written into the form. */
  | { kind: 'applied'; draft: ExpenseDraft }
  /** The document is an invoice the entity issued: warned, nothing filled. */
  | { kind: 'issued'; draft: ExpenseDraft }
  | { kind: 'refused'; code: string; message: string }
  /** Network or server failure: the same file can be sent again. */
  | { kind: 'failed' };

/**
 * "Import from PDF" on the create gasto page: a visually hidden file input behind a button, the request, and what the
 * page says about it (which layout was read, the warning list, the reason of a refusal, a retry). The draft is written by
 * `ExpenseForm.applyDraft`; nothing here saves anything, and nothing here checks the file (the backend is authoritative).
 */
@Component({
  selector: 'app-expense-import',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, TranslatePipe],
  templateUrl: './expense-import.html',
  styleUrl: './expense-import.scss',
})
export class ExpenseImport {
  /** The entity the page was opened under; a response that arrives once another is selected is dropped. */
  readonly entityId = input.required<string>();
  readonly form = input.required<ExpenseForm>();

  private readonly expenses = inject(ExpensesData);
  private readonly entities = inject(EntityContext);
  private readonly i18n = inject(I18n);
  private destroyed = false;

  protected readonly state = signal<ImportState>({ kind: 'idle' });
  private lastFile: File | undefined;

  protected readonly loading = computed(() => this.state().kind === 'loading');

  /** The draft whose notice and warnings are shown above the form. */
  protected readonly draft = computed(() => {
    const state = this.state();
    return state.kind === 'applied' || state.kind === 'issued' ? state.draft : undefined;
  });
  protected readonly issued = computed(() => this.state().kind === 'issued');
  protected readonly refusal = computed(() => {
    const state = this.state();
    if (state.kind !== 'refused') {
      return undefined;
    }
    return isKnownErrorCode(state.code) ? this.i18n.t(`import.error.${state.code}`) : state.message;
  });

  /** Which layout was read; the provider's own name where it is known, otherwise a generic wording. */
  protected readonly recognizer = computed((): { key: string; params: Record<string, string> } | undefined => {
    const draft = this.draft();
    if (draft === undefined || this.issued()) {
      return undefined;
    }
    const id = draft.recognized;
    if (id == null || id === 'generic') {
      return { key: 'import.recognized.generic', params: {} };
    }
    const name = RECOGNIZER_NAMES[id];
    return name === undefined
      ? { key: 'import.recognized.layout', params: {} }
      : { key: 'import.recognized.provider', params: { name } };
  });

  protected readonly warnings = computed(() =>
    (this.draft()?.warnings ?? []).map((warning) =>
      warningText(this.i18n.t, warning.code, warning.message, warningAmount(this.i18n.locale(), warning)),
    ),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
  }

  protected async onChosen(event: Event): Promise<void> {
    const picker = event.target as HTMLInputElement;
    const file = picker.files?.[0];
    // reset, or choosing the same file again (after a fix) would not fire `change`
    picker.value = '';
    if (file) {
      await this.run(file);
    }
  }

  protected retry(): void {
    if (this.lastFile) {
      void this.run(this.lastFile);
    }
  }

  private async run(file: File): Promise<void> {
    const entityId = this.entityId();
    this.lastFile = file;
    this.state.set({ kind: 'loading' });
    let draft: ExpenseDraft;
    try {
      draft = await this.expenses.importPdf(entityId, file);
    } catch (failure) {
      if (!this.current(entityId)) {
        return;
      }
      this.state.set(this.refused(failure) ?? { kind: 'failed' });
      return;
    }
    if (!this.current(entityId)) {
      return;
    }
    if (draft.document_kind === 'issued_invoice') {
      this.state.set({ kind: 'issued', draft });
      return;
    }
    const applied = await this.form().applyDraft(draft);
    if (this.current(entityId)) {
      this.state.set(applied ? { kind: 'applied', draft } : { kind: 'idle' });
    }
  }

  /** Still the entity the request was sent for, and the page still open. */
  private current(entityId: string): boolean {
    return !this.destroyed && this.entities.selected()?.id === entityId;
  }

  private refused(failure: unknown): ImportState | undefined {
    const reason = rejection(failure);
    if (reason === undefined) {
      return undefined;
    }
    // a code this app does not know shows the backend's own text, so a refusal with neither is a plain failure
    return isKnownErrorCode(reason.code) || reason.message !== '' ? { kind: 'refused', ...reason } : undefined;
  }
}
