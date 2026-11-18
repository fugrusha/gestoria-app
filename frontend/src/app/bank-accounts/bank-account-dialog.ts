import { Component, inject, signal } from '@angular/core';
import { form, FormField, maxLength, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { DYNAMIC_SUBSCRIPT } from '../core/form-field-defaults';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { TranslatePipe } from '../core/translate.pipe';
import { BankAccount, BankAccountChanges, BankAccountInput, BankAccountsData } from './bank-accounts-data';

export interface BankAccountDialogData {
  entityId: string;
  /** Present when editing; absent when creating. */
  account?: BankAccount;
}

/** The backend's own limit on a label. */
const LABEL_MAX_LENGTH = 100;

/** What the backend says in words the user can act on: 409 is an IBAN the entity already has, 422 one that fails the checksum. */
const ERRORS_BY_STATUS = { 409: 'bankAccounts.error.duplicate', 422: 'bankAccounts.error.invalid' };

/** Closes with the saved account, or with nothing when cancelled. */
@Component({
  selector: 'app-bank-account-dialog',
  imports: [FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  providers: [DYNAMIC_SUBSCRIPT],
  templateUrl: './bank-account-dialog.html',
})
export class BankAccountDialog {
  private readonly data = inject<BankAccountDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<BankAccountDialog, BankAccount>>(MatDialogRef);
  private readonly accounts = inject(BankAccountsData);
  private readonly i18n = inject(I18n);

  protected readonly editing = this.data.account !== undefined;

  // The model holds what the user typed; the backend normalises the IBAN (spaces, case) and checks it.
  private readonly model = signal({ iban: this.data.account?.iban ?? '', label: this.data.account?.label ?? '' });
  protected readonly accountForm = form(this.model, (path) => {
    validate(path.iban, ({ value }) => (value().trim() === '' ? { kind: 'required', message: 'bankAccounts.error.iban' } : undefined));
    maxLength(path.label, LABEL_MAX_LENGTH, { message: 'bankAccounts.error.labelLength' });
  });

  protected readonly error = signal('');
  protected readonly submitting = signal(false);

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void submit(this.accountForm, async () => {
      this.error.set('');
      this.submitting.set(true);
      try {
        const saved = this.data.account
          ? await this.accounts.update(this.data.entityId, this.data.account.id, this.changes())
          : await this.accounts.create(this.data.entityId, this.input());
        this.dialogRef.close(saved);
      } catch (failure) {
        // stay open with the user's input intact
        this.error.set(httpErrorMessage(failure, this.i18n.t, ERRORS_BY_STATUS));
      } finally {
        this.submitting.set(false);
      }
    });
  }

  /** Create: the IBAN plus the label when one was typed. */
  private input(): BankAccountInput {
    const { iban, label } = this.model();
    return { iban: iban.trim(), ...(label.trim() && { label: label.trim() }) };
  }

  /** Edit: both fields, an emptied label as null so it is cleared. */
  private changes(): BankAccountChanges {
    const { iban, label } = this.model();
    return { iban: iban.trim(), label: label.trim() || null };
  }
}
