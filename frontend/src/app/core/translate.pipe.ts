import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18n, TranslationParams } from './i18n';

/**
 * `{{ 'nav.expenses' | t }}` or `{{ 'ledger.add' | t: { singular } }}`. Impure so it re-reads
 * the current language; the lookup is a property read, so this costs next to nothing.
 */
@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  /** An absent key (such as a validation error without a message) renders nothing. */
  transform(key: string | undefined, params?: TranslationParams): string {
    return key === undefined ? '' : this.i18n.t(key, params);
  }
}
