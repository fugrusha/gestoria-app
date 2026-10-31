import { Component, input, model } from '@angular/core';
import { MatButtonToggleChange, MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '../core/translate.pipe';
import { Period, QUARTERS, Quarter, yearOptions } from './period';

/**
 * Chooses a tax year (a select) and quarter (four toggles, all visible at once). Two-way bound
 * (`[(period)]`) so every Modelo screen can reuse it; a year-only report hides the quarter with
 * `[showQuarter]="false"` and reads only the year.
 */
@Component({
  selector: 'app-period-selector',
  imports: [MatButtonToggleModule, MatFormFieldModule, MatSelectModule, TranslatePipe],
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="year">
      <mat-label>{{ 'period.year' | t }}</mat-label>
      <mat-select [value]="period().year" (selectionChange)="setYear($event)">
        @for (year of years; track year) {
          <mat-option [value]="year">{{ year }}</mat-option>
        }
      </mat-select>
    </mat-form-field>
    @if (showQuarter()) {
      <mat-button-toggle-group
        [value]="period().quarter"
        (change)="setQuarter($event)"
        [hideSingleSelectionIndicator]="false"
        [attr.aria-label]="'period.quarter' | t: { year: period().year }"
      >
        @for (quarter of quarters; track quarter) {
          <mat-button-toggle [value]="quarter">{{ 'period.q' | t: { quarter } }}</mat-button-toggle>
        }
      </mat-button-toggle-group>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 16px;
    }
    .year {
      width: 160px;
    }
  `,
})
export class PeriodSelector {
  readonly period = model.required<Period>();
  readonly showQuarter = input(true);

  protected readonly years = yearOptions();
  protected readonly quarters = QUARTERS;

  protected setYear(event: MatSelectChange): void {
    this.period.update((period) => ({ ...period, year: event.value as number }));
  }

  protected setQuarter(event: MatButtonToggleChange): void {
    this.period.update((period) => ({ ...period, quarter: event.value as Quarter }));
  }
}
