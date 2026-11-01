import { Service } from '@angular/core';
import type { components } from '../api/schema';
import { CrudData } from '../core/crud-data';

type ContactRead = components['schemas']['ContactRead'];
type ContactCreate = components['schemas']['ContactCreate'];

/** A client or proveedor as the backend returns it, with how many ingresos and gastos link to it. */
export type Contact = ContactRead;

type Percentage = 'default_iva_rate' | 'default_irpf_rate' | 'default_deductible_percentage';

/**
 * What the app sends to create a contact. The generated type allows `number | string` for the
 * default percentages; the app only ever sends strings, so that is all this accepts. Every field
 * but the name may be left out.
 */
export type ContactInput = Omit<ContactCreate, Percentage> & {
  default_iva_rate?: string | null;
  default_irpf_rate?: string | null;
  default_deductible_percentage?: string | null;
};

export type ContactChanges = Partial<ContactInput>;

/** Contacts of one legal entity; the CRUD plumbing is shared with the other ledgers. */
@Service()
export class ContactsData extends CrudData<Contact, ContactInput, ContactChanges> {
  protected readonly path = 'contacts';
}
