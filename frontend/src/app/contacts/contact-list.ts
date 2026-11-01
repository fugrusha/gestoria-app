import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Sort } from '@angular/material/sort';
import { countryName } from '../core/countries';
import { EntityContext } from '../core/entity-context';
import { I18n } from '../core/i18n';
import { LedgerColumn, LedgerTable } from '../core/ledger-table';
import { TranslatePipe } from '../core/translate.pipe';
import { ContactDialog } from './contact-dialog';
import { Contact, ContactsData } from './contacts-data';

@Component({
  selector: 'app-contact-list',
  imports: [LedgerTable, TranslatePipe],
  templateUrl: './contact-list.html',
})
export class ContactList {
  private readonly entities = inject(EntityContext);
  private readonly i18n = inject(I18n);
  private readonly data = inject(ContactsData);
  private readonly dialog = inject(MatDialog);

  /** Reloads when the selected entity changes; a response for a previous entity is discarded. */
  protected readonly list = this.data.list(() => this.entities.selected()?.id);

  protected readonly columns: LedgerColumn<Contact>[] = [
    { key: 'name', header: 'contacts.col.name', value: (contact) => contact.name },
    { key: 'tax_id', header: 'contacts.col.taxId', value: (contact) => contact.tax_id ?? '' },
    {
      key: 'country',
      header: 'contacts.col.country',
      value: (contact) => (contact.country ? countryName(contact.country, this.i18n.locale()) : ''),
    },
    // Counts are informational; as text they sort as text.
    { key: 'income_count', header: 'contacts.col.incomes', value: (contact) => String(contact.income_count) },
    { key: 'expense_count', header: 'contacts.col.expenses', value: (contact) => String(contact.expense_count) },
  ];
  protected readonly defaultSort: Sort = { active: 'name', direction: 'asc' };
  protected readonly searchText = (contact: Contact) => [contact.name, contact.tax_id ?? ''];
  protected readonly rowLabel = (contact: Contact) => this.i18n.t('contacts.rowLabel', { name: contact.name });

  /** Warns, with the counts, when ingresos or gastos are linked: they keep their values but lose the link. */
  protected readonly deleteMessage = (contact: Contact) => {
    const t = this.i18n.t;
    const incomes = contact.income_count > 0 ? t('contacts.links.incomes', { count: contact.income_count }) : '';
    const expenses = contact.expense_count > 0 ? t('contacts.links.expenses', { count: contact.expense_count }) : '';
    const links = incomes && expenses ? t('contacts.links.both', { incomes, expenses }) : incomes || expenses;
    return links
      ? t('contacts.deleteMessage.linked', { name: contact.name, links })
      : t('contacts.deleteMessage', { name: contact.name });
  };

  protected readonly remove = (contact: Contact): Promise<void> => {
    const entityId = this.entities.selected()?.id;
    return entityId === undefined ? Promise.resolve() : this.data.remove(entityId, contact.id);
  };

  /** Opens the dialog to create a contact, or to edit `contact`; the list reloads if it was saved. */
  protected edit(contact?: Contact): void {
    const entityId = this.entities.selected()?.id;
    if (entityId === undefined) {
      return;
    }
    this.dialog
      .open<ContactDialog, unknown, Contact>(ContactDialog, { data: { entityId, contact }, width: '640px', maxWidth: '95vw' })
      .afterClosed()
      .subscribe((saved) => saved && this.list.reload());
  }
}
