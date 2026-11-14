import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { expenseCategoryValues, incomeCategoryValues, operationTypeValues } from '../api/schema';
import { AccountLabelPipe, groupAccounts } from '../core/accounts';
import { DYNAMIC_SUBSCRIPT } from '../core/form-field-defaults';
import { countryOptions, vatPrefix } from '../core/countries';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { OPERATION_LABELS } from '../core/labels';
import { parsePercentageInput } from '../core/money';
import { validatePercentage } from '../core/money-validation';
import { TranslatePipe } from '../core/translate.pipe';
import { Contact, ContactChanges, ContactInput, ContactsData } from './contacts-data';

export interface ContactDialogData {
  entityId: string;
  /** Present when editing; absent when creating. */
  contact?: Contact;
}

type OperationType = NonNullable<ContactInput['default_operation_type']>;
type ExpenseCategory = NonNullable<ContactInput['default_category']>;
type IncomeCategory = NonNullable<ContactInput['default_income_category']>;

/** Closes with the saved contact, or with nothing when cancelled. */
@Component({
  selector: 'app-contact-dialog',
  imports: [AccountLabelPipe, FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, TranslatePipe],
  providers: [DYNAMIC_SUBSCRIPT],
  templateUrl: './contact-dialog.html',
  styleUrl: './contact-dialog.scss',
})
export class ContactDialog {
  private readonly data = inject<ContactDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<ContactDialog, Contact>>(MatDialogRef);
  private readonly contacts = inject(ContactsData);
  private readonly i18n = inject(I18n);

  protected readonly editing = this.data.contact !== undefined;
  /** The accounts offered as defaults for a gasto and for an income, each under its headings. */
  protected readonly categoryGroups = groupAccounts(expenseCategoryValues);
  protected readonly incomeCategoryGroups = groupAccounts(incomeCategoryValues);
  protected readonly operationTypes = operationTypeValues;
  protected readonly operationLabels = OPERATION_LABELS;

  /** Countries in the current language, EU members apart from the rest. */
  private readonly countries = computed(() => countryOptions(this.i18n.locale()));
  protected readonly euCountries = computed(() => this.countries().filter((country) => country.eu));
  protected readonly otherCountries = computed(() => this.countries().filter((country) => !country.eu));

  // The model holds what the user typed; percentages stay text until they are sent.
  private readonly model = signal(this.initial());
  protected readonly contactForm = form(this.model, (path) => {
    required(path.name, { message: 'contacts.error.name' });
    validatePercentage(path.defaultIvaRate);
    validatePercentage(path.defaultIrpfRate);
    validatePercentage(path.defaultDeductiblePercentage);
  });

  /** The VAT prefix to hint at while an EU country other than Spain is chosen. */
  protected readonly taxIdPrefix = computed(() => vatPrefix(this.model().country || undefined));

  protected readonly error = signal('');
  protected readonly submitting = signal(false);

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void submit(this.contactForm, async () => {
      this.error.set('');
      this.submitting.set(true);
      try {
        const saved = this.data.contact
          ? await this.contacts.update(this.data.entityId, this.data.contact.id, this.changes())
          : await this.contacts.create(this.data.entityId, this.input());
        this.dialogRef.close(saved);
      } catch (failure) {
        // stay open with the user's input intact
        this.error.set(httpErrorMessage(failure, this.i18n.t));
      } finally {
        this.submitting.set(false);
      }
    });
  }

  private initial() {
    const contact = this.data.contact;
    return {
      name: contact?.name ?? '',
      taxId: contact?.tax_id ?? '',
      country: contact?.country ?? '',
      address: contact?.address ?? '',
      defaultIvaRate: contact?.default_iva_rate ?? '',
      defaultOperationType: contact?.default_operation_type ?? '',
      defaultIrpfRate: contact?.default_irpf_rate ?? '',
      defaultDescription: contact?.default_description ?? '',
      defaultCategory: contact?.default_category ?? '',
      defaultIncomeCategory: contact?.default_income_category ?? '',
      defaultDeductiblePercentage: contact?.default_deductible_percentage ?? '',
    };
  }

  /** Create: the name plus whatever optional fields were filled in. */
  private input(): ContactInput {
    const form = this.model();
    return {
      name: form.name.trim(),
      ...(form.taxId.trim() && { tax_id: form.taxId.trim() }),
      ...(form.country && { country: form.country }),
      ...(form.address.trim() && { address: form.address.trim() }),
      ...(form.defaultIvaRate.trim() && { default_iva_rate: percentage(form.defaultIvaRate) }),
      ...(form.defaultOperationType && { default_operation_type: form.defaultOperationType as OperationType }),
      ...(form.defaultIrpfRate.trim() && { default_irpf_rate: percentage(form.defaultIrpfRate) }),
      ...(form.defaultDescription.trim() && { default_description: form.defaultDescription.trim() }),
      ...(form.defaultCategory && { default_category: form.defaultCategory as ExpenseCategory }),
      ...(form.defaultIncomeCategory && { default_income_category: form.defaultIncomeCategory as IncomeCategory }),
      ...(form.defaultDeductiblePercentage.trim() && {
        default_deductible_percentage: percentage(form.defaultDeductiblePercentage),
      }),
    };
  }

  /** Edit: every field, with emptied optional ones sent as null so they are cleared. */
  private changes(): ContactChanges {
    const form = this.model();
    return {
      name: form.name.trim(),
      tax_id: form.taxId.trim() || null,
      country: form.country || null,
      address: form.address.trim() || null,
      default_iva_rate: form.defaultIvaRate.trim() ? percentage(form.defaultIvaRate) : null,
      default_operation_type: (form.defaultOperationType as OperationType) || null,
      default_irpf_rate: form.defaultIrpfRate.trim() ? percentage(form.defaultIrpfRate) : null,
      default_description: form.defaultDescription.trim() || null,
      default_category: (form.defaultCategory as ExpenseCategory) || null,
      default_income_category: (form.defaultIncomeCategory as IncomeCategory) || null,
      default_deductible_percentage: form.defaultDeductiblePercentage.trim()
        ? percentage(form.defaultDeductiblePercentage)
        : null,
    };
  }
}

/** Percentages reaching here passed validation, so a missing value is a programming error, not user input. */
function percentage(text: string): string {
  const value = parsePercentageInput(text);
  if (value === undefined) {
    throw new Error('Expected a validated percentage');
  }
  return value;
}
