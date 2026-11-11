import { Component, computed, inject, input, output, signal } from '@angular/core';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '../core/translate.pipe';
import { Contact, ContactsData } from './contacts-data';

/**
 * Search box over the entity's contacts, for the dialogs that create an ingreso or a gasto. It only
 * reports the choice: the dialog decides which of its fields the contact fills in. Emptying the box
 * reports `cleared` (the dialog drops the link, keeps what was filled in).
 */
@Component({
  selector: 'app-contact-picker',
  imports: [MatAutocompleteModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  templateUrl: './contact-picker.html',
  // The field is not itself a grid item, so it must fill the picker's cell on its own (an inline-flex
  // field shrinks to its content and wraps its hint).
  styles: `
    mat-form-field { display: flex; }
    .pick-tax-id { color: var(--gs-text-3); }
  `,
  // a grid item of the dialogs' .field-grid, across both columns
  host: { class: 'wide' },
})
export class ContactPicker {
  private readonly data = inject(ContactsData);

  readonly entityId = input.required<string>();
  readonly picked = output<Contact>();
  readonly cleared = output<void>();

  private readonly contacts = this.data.list(() => this.entityId());
  protected readonly text = signal('');
  private readonly hasPick = signal(false);

  /** The contacts loaded for the entity, none while loading or after a failure. */
  private readonly all = computed(() => (this.contacts.hasValue() ? this.contacts.value() : []));
  protected readonly noContacts = computed(() => this.contacts.status() === 'resolved' && this.all().length === 0);

  /** Contacts whose name or tax id contains what was typed. */
  protected readonly matches = computed(() => {
    const needle = this.text().trim().toLowerCase();
    return needle
      ? this.all().filter((contact) => `${contact.name} ${contact.tax_id ?? ''}`.toLowerCase().includes(needle))
      : this.all();
  });

  protected readonly display = (contact: Contact | string | null): string =>
    typeof contact === 'string' ? contact : (contact?.name ?? '');

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.text.set(value);
    if (value === '' && this.hasPick()) {
      this.hasPick.set(false);
      this.cleared.emit();
    }
  }

  protected onSelected(event: MatAutocompleteSelectedEvent): void {
    const contact = event.option.value as Contact;
    this.text.set(contact.name);
    this.hasPick.set(true);
    this.picked.emit(contact);
  }
}
