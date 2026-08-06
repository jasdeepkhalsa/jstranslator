import IntlMessageFormat from 'intl-messageformat';
import { describe, expect, it } from 'vitest';
import { BASE_LOCALE, resolveCatalog } from '../src/catalog.js';
import { allMessageIds } from '../src/describe/index.js';
import { catalogs } from '../src/locales/index.js';

const KNOWN_IDS = new Set(allMessageIds());
const LOCALES = Object.keys(catalogs);

describe('the base catalogue', () => {
  it('covers every message the describe stage can emit', () => {
    const base = catalogs[BASE_LOCALE]!;
    const missing = allMessageIds().filter((id) => !(id in base.messages));
    expect(missing).toEqual([]);
  });

  it('has no messages the describe stage never emits', () => {
    const base = catalogs[BASE_LOCALE]!;
    const unused = Object.keys(base.messages).filter((id) => !KNOWN_IDS.has(id));
    expect(unused).toEqual([]);
  });
});

describe.each(LOCALES)('catalogue %s', (locale) => {
  const catalog = catalogs[locale]!;

  it('declares a locale matching its registry key', () => {
    expect(catalog.locale).toBe(locale);
  });

  it('only overrides real message keys', () => {
    const unknown = Object.keys(catalog.messages).filter((id) => !KNOWN_IDS.has(id));
    expect(unknown).toEqual([]);
  });

  it('resolves to a complete message table through its inheritance chain', () => {
    const resolved = resolveCatalog(locale, catalogs);
    const missing = allMessageIds().filter((id) => !(id in resolved.messages));
    expect(missing).toEqual([]);
  });

  it('compiles every message as valid ICU', () => {
    const resolved = resolveCatalog(locale, catalogs);
    const broken: string[] = [];
    for (const [id, message] of Object.entries(resolved.messages)) {
      try {
        new IntlMessageFormat(message, resolved.intlLocale);
      } catch (error) {
        broken.push(`${id}: ${String(error)}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('sets its own conjunction rather than trusting the runtime CLDR data', () => {
    // Browsers ship varying ICU subsets; a locale without list patterns silently
    // falls back to English, which is very visible mid-Punjabi-sentence.
    expect(resolveCatalog(locale, catalogs).conjunction).toBeTruthy();
  });

  it('uses an Intl tag with real plural data', () => {
    const resolved = resolveCatalog(locale, catalogs);
    const rules = new Intl.PluralRules(resolved.intlLocale);
    // A locale that falls back to root only ever reports "other", which would
    // silently break every `{count, plural, one {…}}` message.
    expect(rules.select(1)).toBe('one');
  });
});
