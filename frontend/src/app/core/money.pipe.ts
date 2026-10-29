import { Pipe, PipeTransform } from '@angular/core';
import { formatMoney } from './money';

/** Displays a backend money string to the cent without converting it to a number. */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(value: string): string {
    return formatMoney(value);
  }
}
