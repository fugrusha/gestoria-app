import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { EntityContext, LegalEntity, LegalEntitySummary } from '../core/entity-context';
import { DYNAMIC_SUBSCRIPT } from '../core/form-field-defaults';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { TranslatePipe } from '../core/translate.pipe';

export interface DeleteEntityDialogData {
  entity: LegalEntity;
}

/**
 * Confirms the deletion of a legal entity and everything it owns. It asks the backend what the entity
 * holds each time it opens, so the counts are current, and enables Delete only while the typed text is the
 * entity's name. It deletes through `EntityContext`, so the entity leaves the list as soon as it is gone.
 * Closes with `true` once deleted and `false` when cancelled; a failed deletion keeps it open.
 */
@Component({
  selector: 'app-delete-entity-dialog',
  imports: [FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatProgressSpinnerModule, TranslatePipe],
  providers: [DYNAMIC_SUBSCRIPT],
  template: `
    <h2 mat-dialog-title>{{ 'entityDelete.title' | t: { name: entity.name } }}</h2>

    <form (submit)="onSubmit($event)" novalidate>
      <mat-dialog-content>
        @if (summary(); as counts) {
          <p>{{ 'entityDelete.lede' | t }}</p>
          <ul class="counts">
            <li>{{ 'entityDelete.incomes' | t: { count: counts.income_count } }}</li>
            <li>{{ 'entityDelete.expenses' | t: { count: counts.expense_count } }}</li>
            <li>{{ 'entityDelete.assets' | t: { count: counts.asset_count } }}</li>
            <li>{{ 'entityDelete.contacts' | t: { count: counts.contact_count } }}</li>
            <li>{{ 'entityDelete.bankAccounts' | t: { count: counts.account_count } }}</li>
          </ul>
          <p class="irreversible">{{ 'entityDelete.irreversible' | t }}</p>
        } @else if (loadFailed()) {
          <p class="form-error" role="alert">{{ 'entityDelete.loadError' | t }}</p>
          <button mat-button type="button" (click)="load()">{{ 'common.retry' | t }}</button>
        } @else {
          <p class="checking" role="status"><mat-spinner diameter="20" />{{ 'entityDelete.checking' | t }}</p>
        }

        <mat-form-field appearance="outline">
          <mat-label>{{ 'entityDelete.confirmLabel' | t: { name: entity.name } }}</mat-label>
          <input matInput autocomplete="off" spellcheck="false" cdkFocusInitial [formField]="confirmForm.typed" />
        </mat-form-field>

        @if (error()) {
          <p class="form-error" role="alert">{{ error() }}</p>
        }
      </mat-dialog-content>

      <mat-dialog-actions align="end">
        <button mat-button type="button" [mat-dialog-close]="false">{{ 'common.cancel' | t }}</button>
        <button mat-flat-button type="submit" class="danger" [disabled]="!canDelete()">{{ 'entityDelete.confirm' | t }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .counts {
      margin: 0 0 12px;
      padding-inline-start: 20px;
    }
    .irreversible {
      font-weight: 600;
    }
    .checking {
      display: flex;
      align-items: center;
      gap: 12px;
      color: var(--gs-text-2);
    }
    mat-form-field {
      width: 100%;
    }
    .form-error {
      margin-bottom: 12px;
    }
  `,
})
export class DeleteEntityDialog {
  private readonly data = inject<DeleteEntityDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<DeleteEntityDialog, boolean>>(MatDialogRef);
  private readonly entities = inject(EntityContext);
  private readonly i18n = inject(I18n);

  protected readonly entity = this.data.entity;

  /** What the deletion would remove; unknown until the backend has answered. */
  protected readonly summary = signal<LegalEntitySummary | undefined>(undefined);
  protected readonly loadFailed = signal(false);

  private readonly model = signal({ typed: '' });
  protected readonly confirmForm = form(this.model);

  protected readonly error = signal('');
  protected readonly deleting = signal(false);

  /**
   * The typed text is the entity's name, exactly (letter case counts) apart from surrounding spaces. Not
   * before the counts are known: the user should see what goes before being able to delete it.
   */
  protected readonly canDelete = computed(
    () => this.summary() !== undefined && !this.deleting() && this.model().typed.trim() === this.entity.name.trim(),
  );

  constructor() {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loadFailed.set(false);
    try {
      this.summary.set(await this.entities.summary(this.entity.id));
    } catch {
      this.loadFailed.set(true);
    }
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    // Enter in the field submits the form, so the button's disabled state is not the only guard.
    if (!this.canDelete()) {
      return;
    }
    void submit(this.confirmForm, async () => {
      this.error.set('');
      this.deleting.set(true);
      try {
        await this.entities.delete(this.entity.id);
        this.dialogRef.close(true);
      } catch (failure) {
        // stay open: the entity is still there
        this.error.set(httpErrorMessage(failure, this.i18n.t));
      } finally {
        this.deleting.set(false);
      }
    });
  }
}
