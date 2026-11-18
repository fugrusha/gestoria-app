import { Service } from '@angular/core';
import type { components } from '../api/schema';
import { CrudData } from '../core/crud-data';

type BankAccountRead = components['schemas']['BankAccountRead'];
type BankAccountCreate = components['schemas']['BankAccountCreate'];

/** A bank account of an entity as the backend returns it: the IBAN stored compact and in upper case, a label or null. */
export type BankAccount = BankAccountRead;

/** What the app sends to create an account: the IBAN as typed (the backend normalises and checks it) and a label. */
export type BankAccountInput = BankAccountCreate;

export type BankAccountChanges = Partial<BankAccountInput>;

/** Bank accounts of one legal entity; the CRUD plumbing is shared with the other ledgers. */
@Service()
export class BankAccountsData extends CrudData<BankAccount, BankAccountInput, BankAccountChanges> {
  protected readonly path = 'bank-accounts';
}
