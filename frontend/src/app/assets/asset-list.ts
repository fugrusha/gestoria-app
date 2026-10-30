import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Sort } from '@angular/material/sort';
import { EntityContext } from '../core/entity-context';
import { AMORTIZATION_LABELS } from '../core/labels';
import { LedgerColumn, LedgerTable } from '../core/ledger-table';
import { AssetDialog } from './asset-dialog';
import { Asset, AssetsData } from './assets-data';

@Component({
  selector: 'app-asset-list',
  imports: [LedgerTable],
  templateUrl: './asset-list.html',
  styleUrl: './asset-list.scss',
})
export class AssetList {
  private readonly entities = inject(EntityContext);
  private readonly data = inject(AssetsData);
  private readonly dialog = inject(MatDialog);

  /** Reloads when the selected entity changes; a response for a previous entity is discarded. */
  protected readonly list = this.data.list(() => this.entities.selected()?.id);

  protected readonly columns: LedgerColumn<Asset>[] = [
    { key: 'acquisition_date', header: 'Date', value: (asset) => asset.acquisition_date },
    { key: 'description', header: 'Description', value: (asset) => asset.description },
    { key: 'acquisition_cost', header: 'Cost', value: (asset) => asset.acquisition_cost, kind: 'money' },
    { key: 'annual_amortization_amount', header: 'Annual amortization', value: (asset) => asset.annual_amortization_amount, kind: 'money' },
    { key: 'amortization_method', header: 'Method', value: (asset) => AMORTIZATION_LABELS[asset.amortization_method] },
  ];
  protected readonly defaultSort: Sort = { active: 'acquisition_date', direction: 'desc' };
  protected readonly searchText = (asset: Asset) => [asset.description];
  protected readonly rowLabel = (asset: Asset) => `bien ${asset.description}`;
  protected readonly deleteMessage = (asset: Asset) =>
    `Delete the ${asset.acquisition_date} bien ${asset.description}? Its amortization will no longer count in Modelo 130 for any quarter. This cannot be undone.`;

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
