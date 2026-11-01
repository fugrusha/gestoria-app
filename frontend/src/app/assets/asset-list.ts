import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Sort } from '@angular/material/sort';
import { formatDate } from '../core/dates';
import { EntityContext } from '../core/entity-context';
import { I18n } from '../core/i18n';
import { AMORTIZATION_LABELS } from '../core/labels';
import { LedgerColumn, LedgerTable } from '../core/ledger-table';
import { TranslatePipe } from '../core/translate.pipe';
import { AssetDialog } from './asset-dialog';
import { Asset, AssetsData } from './assets-data';

@Component({
  selector: 'app-asset-list',
  imports: [LedgerTable, TranslatePipe],
  templateUrl: './asset-list.html',
  styleUrl: './asset-list.scss',
})
export class AssetList {
  private readonly entities = inject(EntityContext);
  private readonly i18n = inject(I18n);
  private readonly data = inject(AssetsData);
  private readonly dialog = inject(MatDialog);

  /** Reloads when the selected entity changes; a response for a previous entity is discarded. */
  protected readonly list = this.data.list(() => this.entities.selected()?.id);

  protected readonly columns: LedgerColumn<Asset>[] = [
    { key: 'acquisition_date', header: 'assets.col.date', value: (asset) => asset.acquisition_date, kind: 'date' },
    { key: 'description', header: 'assets.col.description', value: (asset) => this.description(asset) },
    { key: 'acquisition_cost', header: 'assets.col.cost', value: (asset) => asset.acquisition_cost, kind: 'money' },
    {
      key: 'annual_amortization_amount',
      header: 'assets.col.annual',
      value: (asset) => asset.annual_amortization_amount,
      kind: 'money',
    },
    { key: 'amortization_method', header: 'assets.col.method', value: (asset) => this.i18n.t(AMORTIZATION_LABELS[asset.amortization_method]) },
  ];
  protected readonly defaultSort: Sort = { active: 'acquisition_date', direction: 'desc' };
  protected readonly searchText = (asset: Asset) => [asset.description];
  protected readonly rowLabel = (asset: Asset) => this.i18n.t('assets.rowLabel', { description: asset.description });
  protected readonly deleteMessage = (asset: Asset) =>
    this.i18n.t(asset.expense_id ? 'assets.deleteMessageLinked' : 'assets.deleteMessage', {
      date: formatDate(asset.acquisition_date),
      description: asset.description,
    });

  /** The description, marked when the asset comes from a gasto so the row says its cost is the invoice's. */
  private description(asset: Asset): string {
    return asset.expense_id ? `${asset.description} · ${this.i18n.t('assets.fromExpenseMark')}` : asset.description;
  }

  protected readonly remove = (asset: Asset): Promise<void> => {
    const entityId = this.entities.selected()?.id;
    return entityId === undefined ? Promise.resolve() : this.data.remove(entityId, asset.id);
  };

  /** Opens the dialog to create an asset, or to edit `asset`; the list reloads if it was saved. */
  protected edit(asset?: Asset): void {
    const entityId = this.entities.selected()?.id;
    if (entityId === undefined) {
      return;
    }
    this.dialog
      .open<AssetDialog, unknown, Asset>(AssetDialog, { data: { entityId, asset }, width: '640px', maxWidth: '95vw' })
      .afterClosed()
      .subscribe((saved) => saved && this.list.reload());
  }
}
