import { Component, inject, signal } from '@angular/core';
import { disabled, form, FormField, required, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { amortizationMethodValues } from '../api/schema';
import { DYNAMIC_SUBSCRIPT } from '../core/form-field-defaults';
import { httpErrorMessage } from '../core/http-error';
import { I18n } from '../core/i18n';
import { AMORTIZATION_DESCRIPTIONS, AMORTIZATION_LABELS } from '../core/labels';
import { parseDecimalInput } from '../core/money';
import { validateMoney, validateNotAbove, validatePositiveMoney } from '../core/money-validation';
import { TranslatePipe } from '../core/translate.pipe';
import { Asset, AssetChanges, AssetInput, AssetsData } from './assets-data';

export interface AssetDialogData {
  entityId: string;
  /** Present when editing; absent when creating. */
  asset?: Asset;
}

type AmortizationMethod = AssetInput['amortization_method'] & string;

/** Closes with the saved asset, or with nothing when cancelled. */
@Component({
  selector: 'app-asset-dialog',
  imports: [FormField, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, RouterLink, TranslatePipe],
  providers: [DYNAMIC_SUBSCRIPT],
  templateUrl: './asset-dialog.html',
  styleUrl: './asset-dialog.scss',
})
export class AssetDialog {
  private readonly data = inject<AssetDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<AssetDialog, Asset>>(MatDialogRef);
  private readonly assets = inject(AssetsData);
  private readonly i18n = inject(I18n);

  protected readonly editing = this.data.asset !== undefined;
  /** The asset comes from a gasto: its cost is that gasto's base, so it is shown but never edited here. */
  protected readonly linked = this.data.asset?.expense_id != null;
  protected readonly methods = amortizationMethodValues;
  protected readonly methodLabels = AMORTIZATION_LABELS;
  protected readonly methodDescriptions = AMORTIZATION_DESCRIPTIONS;

  // The model holds what the user typed; money stays text until it is sent.
  private readonly model = signal(this.initial());
  protected readonly assetForm = form(this.model, (path) => {
    required(path.description, { message: 'assets.error.description' });
    required(path.acquisitionDate, { message: 'field.error.date' });
    disabled(path.acquisitionCost, () => this.linked);
    required(path.acquisitionCost, { message: 'assets.error.cost' });
    validateMoney(path.acquisitionCost);
    validatePositiveMoney(path.acquisitionCost, 'assets.error.costPositive');
    required(path.annualAmortization, { message: 'assets.error.annual' });
    validateMoney(path.annualAmortization);
    validateNotAbove(path.annualAmortization, path.acquisitionCost, 'assets.error.annualAbove');
  });

  protected readonly error = signal('');
  protected readonly submitting = signal(false);

  protected onSubmit(event: Event): void {
    event.preventDefault();
    void submit(this.assetForm, async () => {
      this.error.set('');
      this.submitting.set(true);
      try {
        const saved = this.data.asset
          ? await this.assets.update(this.data.entityId, this.data.asset.id, this.changes())
          : await this.assets.create(this.data.entityId, this.input());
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
    const asset = this.data.asset;
    return {
      description: asset?.description ?? '',
      acquisitionDate: asset?.acquisition_date ?? '',
      acquisitionCost: asset?.acquisition_cost ?? '',
      annualAmortization: asset?.annual_amortization_amount ?? '',
      amortizationMethod: (asset?.amortization_method ?? 'monthly') as AmortizationMethod,
    };
  }

  /** Every field is sent, on create and on edit: none of them is optional or clearable. */
  private input(): AssetInput {
    const form = this.model();
    return {
      description: form.description.trim(),
      acquisition_date: form.acquisitionDate,
      acquisition_cost: decimal(parseDecimalInput(form.acquisitionCost)),
      annual_amortization_amount: decimal(parseDecimalInput(form.annualAmortization)),
      amortization_method: form.amortizationMethod,
    };
  }

  /** An edit sends the same, except for the cost of a linked asset, which follows its gasto. */
  private changes(): AssetChanges {
    const { acquisition_cost, ...rest } = this.input();
    return this.linked ? rest : { ...rest, acquisition_cost };
  }
}

/** Amounts reaching here passed validation, so a missing value is a programming error, not user input. */
function decimal(value: string | undefined): string {
  if (value === undefined) {
    throw new Error('Expected a validated decimal');
  }
  return value;
}
