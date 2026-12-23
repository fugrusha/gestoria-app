import { Component, computed, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { LedgerFormFrame } from '../core/ledger-form-frame';
import { LedgerFormPage } from '../core/ledger-form-page';
import { TranslatePipe } from '../core/translate.pipe';
import { IncomeForm } from './income-form';
import { Income, IncomesData } from './incomes-data';

/**
 * `/ingresos/nuevo` and `/ingresos/:id`: the create and edit page of an income. It loads the income by its id
 * (so a deep link or a reload works), shows the form once it is there, and goes back to the list after a save or
 * a cancel. `/ingresos/nuevo?copy=<id>` is the create page prefilled from that income. Rendered under `EntityGate`, so an entity is always selected.
 */
@Component({
  selector: 'app-income-form-page',
  imports: [IncomeForm, LedgerFormFrame, TranslatePipe],
  templateUrl: './income-form-page.html',
})
export class IncomeFormPage extends LedgerFormPage<Income> {
  private readonly data = inject(IncomesData);

  protected readonly listPath = '/ingresos';
  protected readonly item = this.data.item(
    () => this.entityId(),
    () => this.sourceId(),
  );

  /** `?copy=<id>&rectify=1`: the create page makes a rectificativa of that invoice instead of a plain copy. */
  private readonly rectifyParam = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((params) => params.has('rectify'))), {
    initialValue: false,
  });
  protected readonly rectify = computed(() => this.rectifyParam() && this.copySource() !== undefined);

  /** The edit page of an issued invoice: the create page of its rectificativa. */
  protected rectifyThis(): void {
    const id = this.id();
    if (id !== undefined) {
      void this.router.navigate([this.listPath, 'nuevo'], { queryParams: { copy: id, rectify: 1 }, queryParamsHandling: 'merge' });
    }
  }

  private readonly form = viewChild(IncomeForm);
  protected readonly entityIdForForm = computed(() => this.entityId() ?? '');

  protected hasChanges(): boolean {
    return this.form()?.hasChanges() ?? false;
  }
}
