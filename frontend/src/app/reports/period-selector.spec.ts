import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonToggleGroupHarness } from '@angular/material/button-toggle/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { Period } from './period';
import { PeriodSelector } from './period-selector';
import { LOCALE_KEY } from '../core/storage-keys';

// The specs read the English copy; Spanish, the default, is covered where it matters.
beforeEach(() => localStorage.setItem(LOCALE_KEY, 'en'));

@Component({
  imports: [PeriodSelector],
  template: '<app-period-selector [(period)]="period" [showQuarter]="showQuarter()" />',
})
class Host {
  readonly period = signal<Period>({ year: 2026, quarter: 2 });
  readonly showQuarter = signal(true);
}

describe('PeriodSelector', () => {
  let host: Host;
  let fixture: ComponentFixture<Host>;
  let loader: HarnessLoader;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
  });

  const quarters = async () => (await loader.getHarness(MatButtonToggleGroupHarness)).getToggles();

  it('hides the quarter control when asked, leaving the year', async () => {
    host.showQuarter.set(false);
    const selects = await loader.getAllHarnesses(MatSelectHarness);
    expect(selects.length).toBe(1);
    expect(await selects[0].getValueText()).toBe('2026');
    expect(await loader.getAllHarnesses(MatButtonToggleGroupHarness)).toEqual([]);
    expect(host.period()).toEqual({ year: 2026, quarter: 2 });
  });

  it('shows a year select and a quarter toggle group by default', async () => {
    expect((await loader.getAllHarnesses(MatSelectHarness)).length).toBe(1);
    expect((await loader.getAllHarnesses(MatButtonToggleGroupHarness)).length).toBe(1);
  });

  it('shows the bound year and quarter', async () => {
    expect(await (await loader.getHarness(MatSelectHarness)).getValueText()).toBe('2026');
    const checked = await Promise.all((await quarters()).map((toggle) => toggle.isChecked()));
    expect(checked).toEqual([false, true, false, false]);
  });

  it('offers quarters Q1 to Q4, all visible at once', async () => {
    expect(await Promise.all((await quarters()).map((toggle) => toggle.getText()))).toEqual(['Q1', 'Q2', 'Q3', 'Q4']);
  });

  it('names the quarter group with its year for assistive tech', async () => {
    const group = (fixture.nativeElement as HTMLElement).querySelector('mat-button-toggle-group');
    expect(group?.getAttribute('aria-label')).toBe('Quarter of 2026');
  });

  it('writes a chosen quarter back, keeping the year', async () => {
    await (await quarters())[3].check();
    expect(host.period()).toEqual({ year: 2026, quarter: 4 });
  });

  it('writes a chosen year back, keeping the quarter', async () => {
    const [year] = await loader.getAllHarnesses(MatSelectHarness);
    await year.open();
    await year.clickOptions({ text: String(new Date().getFullYear() - 1) });
    expect(host.period()).toEqual({ year: new Date().getFullYear() - 1, quarter: 2 });
  });

  it('is labelled in Spanish by default: year, quarters and the group name', async () => {
    localStorage.removeItem(LOCALE_KEY);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    fixture = TestBed.createComponent(Host);
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('mat-label')?.textContent).toContain('Ejercicio');
    expect(await Promise.all((await quarters()).map((toggle) => toggle.getText()))).toEqual(['1T', '2T', '3T', '4T']);
    expect(root.querySelector('mat-button-toggle-group')?.getAttribute('aria-label')).toBe('Trimestre de 2026');
  });
});
