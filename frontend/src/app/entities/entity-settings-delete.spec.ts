import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EntityContext, LegalEntity } from '../core/entity-context';
import { LOCALE_KEY, SELECTED_ENTITY_KEY } from '../core/storage-keys';
import { TokenStore } from '../core/token-store';
import { EntityGate } from './entity-gate';
import { EntitySettings } from './entity-settings';

@Component({ template: '<p class="gastos">gastos</p>' })
class Gastos {}

const entity = (id: string, name: string): LegalEntity => ({
  id,
  name,
  nif: `NIF-${id}`,
  owner_id: 'u',
  iva_regime: 'general',
  irpf_regime: 'estimacion_directa_simplificada',
});
const alpha = entity('a', 'Alpha SL');
const beta = entity('b', 'Beta');
const COUNTS = { income_count: 3, expense_count: 2, asset_count: 1, contact_count: 4, account_count: 2 };

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('EntitySettings delete action', () => {
  let backend: HttpTestingController;
  let harness: RouterTestingHarness;
  let page: HTMLElement;

  /** Opens /ajustes for the user's `entities` (the first one is selected), as the app does. */
  async function open(entities: LegalEntity[]): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            component: EntityGate,
            children: [
              { path: 'ajustes', component: EntitySettings },
              { path: 'gastos', component: Gastos },
            ],
          },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    TestBed.inject(TokenStore).set('tok');
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/ajustes');
    backend.expectOne('/api/v1/entities').flush(entities);
    await settle();
    page = harness.fixture.nativeElement;
  }

  const dialog = () => document.querySelector('app-delete-entity-dialog') as HTMLElement | null;

  /** Chooses Delete entity, answers the counts, types `name` and confirms. */
  async function deleteEntity(id: string, name: string): Promise<void> {
    page.querySelector<HTMLButtonElement>('.danger-zone button')!.click();
    await settle();
    backend.expectOne(`/api/v1/entities/${id}/summary`).flush(COUNTS);
    await settle();

    const input = dialog()!.querySelector('input')!;
    input.value = name;
    input.dispatchEvent(new Event('input'));
    await settle();
    dialog()!.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    backend.expectOne({ method: 'DELETE', url: `/api/v1/entities/${id}` }).flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    await settle();
  }

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
  });

  afterEach(() => backend.verify());

  it('opens the confirmation for the selected entity without deleting anything', async () => {
    await open([alpha, beta]);

    page.querySelector<HTMLButtonElement>('.danger-zone button')!.click();
    await settle();
    backend.expectOne('/api/v1/entities/a/summary').flush(COUNTS);
    await settle();

    expect(dialog()?.textContent).toContain('Delete "Alpha SL"');
    expect([...dialog()!.querySelectorAll('li')].map((item) => item.textContent?.trim())).toEqual([
      '3 incomes',
      '2 expenses',
      '1 investment asset',
      '4 contacts',
      '2 bank accounts',
    ]);
    expect(TestBed.inject(Router).url).toBe('/ajustes');
    expect(TestBed.inject(EntityContext).entities()).toEqual([alpha, beta]);
  });

  describe('After a deletion the user lands on a usable screen', () => {
    it('goes to the gastos of the remaining entity, which is selected', async () => {
      await open([alpha, beta]);

      await deleteEntity('a', 'Alpha SL');

      const context = TestBed.inject(EntityContext);
      expect(TestBed.inject(Router).url).toBe('/gastos');
      expect(page.querySelector('.gastos')).not.toBeNull();
      expect(page.querySelector('app-entity-settings')).toBeNull();
      expect(context.entities()).toEqual([beta]);
      expect(context.selected()).toEqual(beta);
      expect(dialog()).toBeNull();
    });

    it('shows the create-your-first-entity state when the last entity is deleted', async () => {
      localStorage.setItem(SELECTED_ENTITY_KEY, 'a');
      await open([alpha]);

      await deleteEntity('a', 'Alpha SL');

      expect(TestBed.inject(EntityContext).state()).toBe('empty');
      expect(page.querySelector('app-create-entity')).not.toBeNull();
      expect(page.textContent).toContain('Create your first legal entity');
      expect(page.querySelector('app-entity-settings')).toBeNull();
      expect(localStorage.getItem(SELECTED_ENTITY_KEY)).toBeNull();
    });
  });

  it('stays on the settings page, with the entity, when the confirmation is cancelled', async () => {
    await open([alpha, beta]);
    page.querySelector<HTMLButtonElement>('.danger-zone button')!.click();
    await settle();
    backend.expectOne('/api/v1/entities/a/summary').flush(COUNTS);
    await settle();

    const cancel = [...dialog()!.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Cancel')!;
    cancel.click();
    await settle();
    await settle();

    expect(dialog()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/ajustes');
    expect(page.querySelector('app-entity-settings')).not.toBeNull();
    expect(TestBed.inject(EntityContext).entities()).toEqual([alpha, beta]);
  });
});
