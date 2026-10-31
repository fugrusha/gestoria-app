import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { Period } from './period';
import { PeriodSelector } from './period-selector';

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

  it('hides the quarter control when asked, leaving the year', async () => {
    host.showQuarter.set(false);
    const selects = await loader.getAllHarnesses(MatSelectHarness);
    expect(selects.length).toBe(1);
    expect(await selects[0].getValueText()).toBe('2026');
    expect(host.period()).toEqual({ year: 2026, quarter: 2 });
  });

  it('shows both controls by default', async () => {
    expect((await loader.getAllHarnesses(MatSelectHarness)).length).toBe(2);
  });

  it('shows the bound year and quarter', async () => {
    const [year, quarter] = await loader.getAllHarnesses(MatSelectHarness);
    expect(await year.getValueText()).toBe('2026');
    expect(await quarter.getValueText()).toBe('Q2');
  });

  it('offers quarters Q1 to Q4', async () => {
    const [, quarter] = await loader.getAllHarnesses(MatSelectHarness);
    await quarter.open();
    expect(await Promise.all((await quarter.getOptions()).map((o) => o.getText()))).toEqual(['Q1', 'Q2', 'Q3', 'Q4']);
  });

  it('writes a chosen quarter back, keeping the year', async () => {
    const [, quarter] = await loader.getAllHarnesses(MatSelectHarness);
    await quarter.open();
    await quarter.clickOptions({ text: 'Q4' });
    expect(host.period()).toEqual({ year: 2026, quarter: 4 });
  });

  it('writes a chosen year back, keeping the quarter', async () => {
    const [year] = await loader.getAllHarnesses(MatSelectHarness);
    await year.open();
    await year.clickOptions({ text: String(new Date().getFullYear() - 1) });
    expect(host.period()).toEqual({ year: new Date().getFullYear() - 1, quarter: 2 });
  });
});
