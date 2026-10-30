import { Service } from '@angular/core';
import type { components } from '../api/schema';
import { CrudData } from '../core/crud-data';

type AssetRead = components['schemas']['AssetRead'];
type AssetCreate = components['schemas']['AssetCreate'];

/**
 * An asset as the backend returns it. The generated type marks the defaulted
 * `amortization_method` optional, but the backend always sends it, so it is required here.
 * Money is a decimal string.
 */
export type Asset = AssetRead & Required<Pick<AssetRead, 'amortization_method'>>;

/**
 * What the app sends to create an asset. The generated type allows `number | string`
 * for money; the app only ever sends strings, so that is all this accepts.
 */
export type AssetInput = Omit<AssetCreate, 'acquisition_cost' | 'annual_amortization_amount'> & {
  acquisition_cost: string;
  annual_amortization_amount: string;
};

export type AssetChanges = Partial<AssetInput>;

/** Assets of one legal entity; the CRUD plumbing is shared with the other ledgers. */
@Service()
export class AssetsData extends CrudData<Asset, AssetInput, AssetChanges> {
  protected readonly path = 'assets';
}
