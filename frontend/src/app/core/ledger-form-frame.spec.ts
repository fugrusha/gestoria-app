import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LedgerFormFrame } from './ledger-form-frame';
import { LedgerFormView } from './ledger-form-page';
import { LOCALE_KEY } from './storage-keys';

@Component({
  imports: [LedgerFormFrame],
  template: `<app-ledger-form-frame title="Copy income" [view]="view()" listPath="/ingresos" />`,
})
class Host {
  readonly view = signal<LedgerFormView>('not-found');
}

describe('LedgerFormFrame', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'ingresos/nuevo', component: Host }])] });
  });

  const hrefs = (root: HTMLElement) => [...root.querySelectorAll('a')].map((a) => a.getAttribute('href'));

  it('links back to the list keeping its filter and sort, but not copy, from the back link and the not-found state', async () => {
    const harness = await RouterTestingHarness.create('/ingresos/nuevo?q=x&sort=client_name&dir=desc&copy=1');
    const links = hrefs(harness.routeNativeElement as HTMLElement);

    // the back link and the not-found state's link to the list
    expect(links).toEqual(['/ingresos?q=x&sort=client_name&dir=desc', '/ingresos?q=x&sort=client_name&dir=desc']);
  });

  it('links to the bare list when the address has no query', async () => {
    const harness = await RouterTestingHarness.create('/ingresos/nuevo');

    expect(hrefs(harness.routeNativeElement as HTMLElement)).toEqual(['/ingresos', '/ingresos']);
  });
});
