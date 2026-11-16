import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { Observable, firstValueFrom, isObservable } from 'rxjs';
import { LOCALE_KEY } from './storage-keys';
import { UnsavedChangesPage, unsavedChangesGuard } from './unsaved-changes';

@Component({ template: '' })
class Host {}

describe('unsavedChangesGuard', () => {
  let fixture: ComponentFixture<Host>;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(LOCALE_KEY, 'en');
    TestBed.configureTestingModule({
      // jsdom never fires animation events, so dialogs would otherwise not report "closed"
      providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }],
    });
    fixture = TestBed.createComponent(Host);
  });

  const overlay = () => TestbedHarnessEnvironment.documentRootLoader(fixture);

  /** Runs the guard the way the router does, for a page that reports `leavable`. */
  function run(leavable: boolean): boolean | Observable<boolean> {
    const page: UnsavedChangesPage = { canLeave: () => leavable };
    const route = {} as ActivatedRouteSnapshot;
    const state = {} as RouterStateSnapshot;
    return TestBed.runInInjectionContext(() => unsavedChangesGuard(page, route, state, state)) as boolean | Observable<boolean>;
  }

  it('lets the page go without asking when there is nothing to lose', async () => {
    expect(run(true)).toBe(true);
    expect(document.querySelector('app-confirm-dialog')).toBeNull();
  });

  it('asks first when the page has changes, with Cancel focused and "Leave" as the confirm label', async () => {
    const answer = run(false);
    expect(isObservable(answer)).toBe(true);
    const result = firstValueFrom(answer as Observable<boolean>);

    const dialog = await overlay().getHarness(MatDialogHarness);
    const text = await dialog.getText();
    expect(text).toContain('Leave without saving?');
    expect(text).toContain('You have changed data that has not been saved');
    // jsdom does not run the focus trap, so check that Cancel, not Leave, is the one marked for initial focus
    expect(document.querySelector('app-confirm-dialog [cdkFocusInitial]')?.textContent?.trim()).toBe('Cancel');

    await (await dialog.getHarness(MatButtonHarness.with({ text: 'Cancel' }))).click();
    await expect(result).resolves.toBe(false);
  });

  it('leaves when the user confirms', async () => {
    const result = firstValueFrom(run(false) as Observable<boolean>);

    await (await (await overlay().getHarness(MatDialogHarness)).getHarness(MatButtonHarness.with({ text: 'Leave' }))).click();
    await expect(result).resolves.toBe(true);
  });

  it('asks in Spanish when the language is Spanish', async () => {
    localStorage.removeItem(LOCALE_KEY);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } }] });
    fixture = TestBed.createComponent(Host);

    const result = firstValueFrom(run(false) as Observable<boolean>);
    const dialog = await overlay().getHarness(MatDialogHarness);
    expect(await dialog.getText()).toContain('¿Salir sin guardar?');
    await (await dialog.getHarness(MatButtonHarness.with({ text: 'Salir' }))).click();
    await expect(result).resolves.toBe(true);
  });
});
