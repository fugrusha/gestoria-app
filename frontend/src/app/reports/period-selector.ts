import { Component, model } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { Period, QUARTERS, Quarter, yearOptions } from './period';

/**
 * Chooses a calendar year and quarter. Two-way bound (`[(period)]`) so the Modelo 303
 * and 390 screens can reuse it; a year-only report would use only the year.
 */
@Component({
  selector: 'app-period-selector',
  imports: [MatFormFieldModule, MatSelectModule],
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic">
      <mat-label>Year</mat-label>
      <mat-select [value]="period().year" (selectionChange)="setYear($event)">
        @for (year of years; track year) {
          <mat-option [value]="year">{{ year }}</mat-option>
        }
      </mat-select>
    </mat-form-field>
    <mat-form-field appearance="outline" subscriptSizing="dynamic">
      <mat-label>Quarter</mat-label>
      <mat-select [value]="period().quarter" (selectionChange)="setQuarter($event)">
        @for (quarter of quarters; track quarter) {
          <mat-option [value]="quarter">Q{{ quarter }}</mat-option>
        }
      </mat-select>
    </mat-form-field>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
    }
  `,
})
export class PeriodSelector {
  readonly period = model.required<Period>();

  protected readonly years = yearOptions();
  protected readonly quarters = QUARTERS;

  protected setYear(event: MatSelectChange): void {
    this.period.update((period) => ({ ...period, year: event.value as number }));
  }

  protected setQuarter(event: MatSelectChange): void {
    this.period.update((period) => ({ ...period, quarter: event.value as Quarter }));
  }
}
