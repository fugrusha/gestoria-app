import { DOCUMENT } from '@angular/common';
import { Service, effect, inject, signal } from '@angular/core';
import { EN } from './i18n-en';
import { ES, TranslationKey } from './i18n-es';
import { LOCALE_KEY } from './storage-keys';

export type { TranslationKey } from './i18n-es';

/** The interface languages. Spanish is the default; fiscal terms stay in Spanish in both. */
export type Locale = 'es' | 'en';
export const LOCALES: readonly Locale[] = ['es', 'en'];

/** BCP 47 tags for `Intl` and `lang`: amounts follow Spain in Spanish and the UK in English. */
export const LOCALE_TAGS: Record<Locale, string> = { es: 'es-ES', en: 'en-GB' };

/** Each language named in itself, so it is recognisable whatever the current language is. */
export const LANGUAGE_NAMES: Record<Locale, string> = { es: 'Español', en: 'English' };

export type TranslationParams = Record<string, string | number>;

/** A translation lookup that can be passed around unbound (see {@link I18n.t}). */
export type Translate = (key: string, params?: TranslationParams) => string;

const CATALOGS: Record<Locale, Readonly<Record<TranslationKey, string>>> = { es: ES, en: EN };

/**
 * The interface language and its catalogue. Keys are flat dotted strings and `{{param}}`
 * placeholders, the same shape Transloco reads, so the catalogues can move to it unchanged.
 * Reading `t` inside a template, `computed` or validator tracks the language, so the screen
 * re-renders when it changes. The choice is a per-browser convenience kept in localStorage.
 */
@Service()
export class I18n {
  private readonly document = inject(DOCUMENT);
  private readonly current = signal<Locale>(this.read());

  readonly locale = this.current.asReadonly();

  constructor() {
    effect(() => {
      this.document.documentElement.lang = this.current();
    });
  }

  use(locale: Locale): void {
    this.current.set(locale);
    try {
      localStorage.setItem(LOCALE_KEY, locale);
    } catch {
      // the choice then lasts until the page is closed
    }
  }

  /**
   * The text for `key` in the current language, with `{{name}}` placeholders filled from
   * `params`. A numeric `count` picks the `key.one` / `key.other` form by the language's plural
   * rules. A key missing from English falls back to Spanish, and an unknown key is returned as is.
   */
  readonly t: Translate = (key, params) => {
    const locale = this.current();
    const catalog = CATALOGS[locale] as Readonly<Record<string, string>>;
    let text: string | undefined;
    const count = params?.['count'];
    if (typeof count === 'number') {
      const rule = new Intl.PluralRules(LOCALE_TAGS[locale]).select(count);
      text = catalog[`${key}.${rule}`] ?? catalog[`${key}.other`];
    }
    text ??= catalog[key] ?? (ES as Readonly<Record<string, string>>)[key] ?? key;
    return params ? interpolate(text, params) : text;
  };

  private read(): Locale {
    try {
      const stored = localStorage.getItem(LOCALE_KEY);
      return LOCALES.find((locale) => locale === stored) ?? 'es';
    } catch {
      return 'es';
    }
  }
}

function interpolate(text: string, params: TranslationParams): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (placeholder, name: string) =>
    name in params ? String(params[name]) : placeholder,
  );
}
