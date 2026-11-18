import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Sort } from '@angular/material/sort';
import { EntityContext } from '../core/entity-context';
import { I18n } from '../core/i18n';
import { compactIban, formatIban } from '../core/iban';
import { LedgerColumn, LedgerTable } from '../core/ledger-table';
import { TranslatePipe } from '../core/translate.pipe';
import { BankAccountDialog } from './bank-account-dialog';
import { BankAccount, BankAccountsData } from './bank-accounts-data';

@Component({
  selector: 'app-bank-account-list',
  imports: [LedgerTable, TranslatePipe],
  templateUrl: './bank-account-list.html',
})
export class BankAccountList {
  private readonly entities = inject(EntityContext);
  private readonly i18n = inject(I18n);
  private readonly data = inject(BankAccountsData);
  private readonly dialog = inject(MatDialog);

  /** Reloads when the selected entity changes; a response for a previous entity is discarded. */
  protected readonly list = this.data.list(() => this.entities.selected()?.id);

  protected readonly columns: LedgerColumn<BankAccount>[] = [
    { key: 'label', header: 'bankAccounts.col.label', value: (account) => account.label ?? '' },
    { key: 'iban', header: 'bankAccounts.col.iban', value: (account) => formatIban(account.iban) },
  ];
  protected readonly defaultSort: Sort = { active: 'label', direction: 'asc' };
  /** The filter box lowercases and compares the text as typed, so the IBAN is offered grouped and compact. */
  protected readonly searchText = (account: BankAccount) => [account.label ?? '', formatIban(account.iban), compactIban(account.iban)];
  protected readonly rowLabel = (account: BankAccount) => this.i18n.t('bankAccounts.rowLabel', { name: this.name(account) });
  protected readonly deleteMessage = (account: BankAccount) => this.i18n.t('bankAccounts.deleteMessage', { name: this.name(account) });

  protected readonly remove = (account: BankAccount): Promise<void> => {
    const entityId = this.entities.selected()?.id;
    return entityId === undefined ? Promise.resolve() : this.data.remove(entityId, account.id);
  };

  /** Opens the dialog to create an account, or to edit `account`; the list reloads if it was saved. */
  protected edit(account?: BankAccount): void {
    const entityId = this.entities.selected()?.id;
    if (entityId === undefined) {
      return;
    }
    this.dialog
      .open<BankAccountDialog, unknown, BankAccount>(BankAccountDialog, { data: { entityId, account }, width: '480px', maxWidth: '95vw' })
      .afterClosed()
      .subscribe((saved) => saved && this.list.reload());
  }

  /** What names an account to a person: its label when it has one, otherwise its IBAN in groups of four. */
  private name(account: BankAccount): string {
    return account.label ? `${account.label} (${formatIban(account.iban)})` : formatIban(account.iban);
  }
}
