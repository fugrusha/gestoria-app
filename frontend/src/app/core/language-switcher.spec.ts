import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { TestBed } from '@angular/core/testing';
import { MatMenuHarness } from '@angular/material/menu/testing';
import { I18n } from './i18n';
import { LanguageSwitcher } from './language-switcher';
import { LOCALE_KEY } from './storage-keys';

describe('LanguageSwitcher', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<LanguageSwitcher>>;
  let loader: HarnessLoader;
  const trigger = () => (fixture.nativeElement as HTMLElement).querySelector('button.language')!;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({ imports: [LanguageSwitcher] }).compileComponents();
    fixture = TestBed.createComponent(LanguageSwitcher);
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
  });

  it('names the current language in itself, and says what the button does', () => {
    expect(trigger().textContent).toContain('Español');
    expect(trigger().getAttribute('aria-label')).toBe('Idioma: Español. Cambiar idioma');
  });

  it('offers both languages, each named in itself, marked with lang, the current one checked', async () => {
    const menu = await loader.getHarness(MatMenuHarness);
    await menu.open();

    const items = await menu.getItems();
    expect(await Promise.all(items.map((item) => item.getText()))).toEqual(['Español', 'English']);
    const hosts = await Promise.all(items.map(async (item) => await (await item.host()).getAttribute('lang')));
    expect(hosts).toEqual(['es', 'en']);
    const checked = await Promise.all(items.map(async (item) => await (await item.host()).getAttribute('aria-checked')));
    expect(checked).toEqual(['true', 'false']);
  });

  it('switches the language, relabels itself and remembers the choice', async () => {
    const menu = await loader.getHarness(MatMenuHarness);
    await menu.clickItem({ text: 'English' });
    await fixture.whenStable();

    expect(TestBed.inject(I18n).locale()).toBe('en');
    expect(localStorage.getItem(LOCALE_KEY)).toBe('en');
    expect(trigger().textContent).toContain('English');
    expect(trigger().getAttribute('aria-label')).toBe('Language: English. Change language');
  });
});
