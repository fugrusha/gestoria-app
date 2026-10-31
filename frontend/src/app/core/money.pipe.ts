import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18n } from './i18n';
import { formatMoney } from './money';

/**
 * Displays a backend money string to the cent in the current language without converting it
 * to a number: `{{ amount | money }}` for table cells, `{{ amount | money: true }}` with the euro
 * sign. Impure so it follows a language change.
 */
@Pipe({ name: 'money', pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(value: string, currency = false): string {
    return formatMoney(value, this.i18n.locale(), currency);
  }
}
