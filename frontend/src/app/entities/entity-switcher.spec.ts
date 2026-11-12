import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatMenuHarness } from '@angular/material/menu/testing';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { LegalEntity } from '../core/entity-context';
import { LOCALE_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { EntityGate } from './entity-gate';
import { EntitySettings } from './entity-settings';
import { EntitySwitcher } from './entity-switcher';

/** The shell, reduced to what matters here: the switcher beside the gated screens. */
@Component({ imports: [EntitySwitcher, RouterOutlet], template: '<app-entity-switcher /><router-outlet />' })
class Shell {}

const alpha: LegalEntity = {
  id: 'a',
  name: 'Alpha',
  nif: 'X1234567L',
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
};

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('EntitySwitcher settings link', () => {
  let backend: HttpTestingController;
  let harness: RouterTestingHarness;
  let loader: HarnessLoader;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            component: Shell,
            children: [{ path: '', component: EntityGate, children: [{ path: 'ajustes', component: EntitySettings }] }],
          },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(TokenStore).set('tok');
    harness = await RouterTestingHarness.create();
    loader = TestbedHarnessEnvironment.documentRootLoader(harness.fixture);
  });

  afterEach(() => backend.verify());

  it('opens the settings page of the selected entity from the menu', async () => {
    await harness.navigateByUrl('/ajustes');
    backend.expectOne('/api/v1/entities').flush([alpha]);
    await settle();
    // Already on the page, so go somewhere else first: the item must be what takes the user there.
    await TestBed.inject(Router).navigateByUrl('/');
    await settle();

    const menu = await loader.getHarness(MatMenuHarness);
    await menu.open();
    const items = await menu.getItems();
    const settings = items[items.length - 1];
    expect(await settings.getText()).toContain('Entity settings');
    await settings.click();
    await settle();

    expect(TestBed.inject(Router).url).toBe('/ajustes');
    const page: HTMLElement = harness.fixture.nativeElement;
    expect(page.querySelector('app-entity-settings')).not.toBeNull();
    expect((page.querySelector('input.mono') as HTMLInputElement).value).toBe('X1234567L');
  });

  it('shows the create-your-first-entity state instead of settings to a user with no entity', async () => {
    await harness.navigateByUrl('/ajustes');
    backend.expectOne('/api/v1/entities').flush([]);
    await settle();

    const page: HTMLElement = harness.fixture.nativeElement;
    expect(page.querySelector('app-entity-settings')).toBeNull();
    expect(page.querySelector('app-create-entity')).not.toBeNull();
    expect(page.textContent).toContain('Create your first legal entity');
  });
});
