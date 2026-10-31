import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { I18n, LANGUAGE_NAMES, LOCALES } from './i18n';
import { TranslatePipe } from './translate.pipe';

/** Switches the interface language. Each option is named in its own language and marked with `lang`. */
@Component({
  selector: 'app-language-switcher',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, TranslatePipe],
  template: `
    <button
      mat-button
      type="button"
      class="language"
      [matMenuTriggerFor]="menu"
      [attr.aria-label]="'language.aria' | t: { name: names[i18n.locale()] }"
    >
      <mat-icon>language</mat-icon>{{ names[i18n.locale()] }}
    </button>
    <mat-menu #menu="matMenu">
      @for (locale of locales; track locale) {
        <button
          mat-menu-item
          type="button"
          role="menuitemradio"
          [attr.aria-checked]="locale === i18n.locale()"
          [attr.lang]="locale"
          (click)="i18n.use(locale)"
        >
          {{ names[locale] }}
        </button>
      }
    </mat-menu>
  `,
})
export class LanguageSwitcher {
  protected readonly i18n = inject(I18n);
  protected readonly locales = LOCALES;
  protected readonly names = LANGUAGE_NAMES;
}
