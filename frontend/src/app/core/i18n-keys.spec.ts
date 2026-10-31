import { ES } from './i18n-es';

/** The two bits of `node:fs` this guard needs; the project has no Node typings. */
interface Fs {
  readdirSync(dir: string, options: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
  readFileSync(path: string, encoding: 'utf8'): string;
}

async function sources(dir = 'src/app'): Promise<{ path: string; text: string }[]> {
  const fs = (await import('node:fs' as string)) as unknown as Fs;
  const found: { path: string; text: string }[] = [];
  const walk = (current: string) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const path = `${current}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(path);
      } else if (/\.(ts|html)$/.test(entry.name) && !/\.spec\.ts$/.test(entry.name) && !/i18n-(es|en)\.ts$/.test(entry.name) && !path.includes('/api/')) {
        found.push({ path, text: fs.readFileSync(path, 'utf8') });
      }
    }
  };
  walk(dir);
  return found;
}

const CATALOGUE_KEYS = Object.keys(ES);
const NAMESPACES = new Set(CATALOGUE_KEYS.map((key) => key.split('.')[0]));
const exists = (key: string) => key in ES || `${key}.other` in ES;

/** Quoted strings that read like a translation key of this catalogue, e.g. 'm303.copy'. */
const KEY_LITERAL = /['"`]([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_]+)+)['"`]/g;
/** Strings that open a key built at runtime: 'm303.result.' + outcome, or `m130.${field}`. */
const KEY_PREFIX = /(?:['"`]([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_]+)*\.)['"`]\s*\+|`([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_]+)*\.)\$\{)/g;

describe('translation keys used by the app', () => {
  it('all exist in the Spanish catalogue, so no screen ever shows a raw key', async () => {
    const missing: string[] = [];
    for (const { path, text } of await sources()) {
      for (const [, key] of text.matchAll(KEY_LITERAL)) {
        if (NAMESPACES.has(key.split('.')[0]) && !exists(key)) {
          missing.push(`${path}: ${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('are all used: no key lingers in the catalogues after its screen is gone', async () => {
    const files = await sources();
    const literals = new Set<string>();
    const prefixes = new Set<string>();
    for (const { text } of files) {
      for (const [, key] of text.matchAll(KEY_LITERAL)) literals.add(key);
      for (const [, quoted, template] of text.matchAll(KEY_PREFIX)) prefixes.add(quoted ?? template);
    }
    const base = (key: string) => key.replace(/\.(one|other)$/, '');
    const unused = CATALOGUE_KEYS.filter(
      (key) => !literals.has(key) && !literals.has(base(key)) && ![...prefixes].some((prefix) => key.startsWith(prefix)),
    );
    expect(unused).toEqual([]);
  });

  it('has a one and an other form wherever a key is plural', () => {
    const plural = CATALOGUE_KEYS.filter((key) => /\.(one|other)$/.test(key));
    for (const key of plural) {
      const base = key.replace(/\.(one|other)$/, '');
      expect(`${base}.one` in ES && `${base}.other` in ES, base).toBe(true);
    }
  });
});
