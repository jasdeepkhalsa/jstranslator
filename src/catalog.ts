/** The locale every other catalogue ultimately inherits from. */
export const BASE_LOCALE = 'en-GB';

/** The on-disk shape of a file in `locales/`. */
export interface Catalog {
  /** BCP-47 tag. Must match the filename. */
  locale: string;
  /** English name, e.g. "Scots". */
  name: string;
  /** Name in the language itself, shown in the playground picker. */
  nativeName?: string;
  description?: string;
  /**
   * Locale to inherit missing messages from. `null` marks the base catalogue,
   * which is the only one that has to be complete.
   */
  extends?: string | null;
  /**
   * Tag handed to `Intl` for plural rules, lists and number formatting. Dialects
   * that CLDR has no data for (`sco`, `pcm`, private-use tags) must point at a
   * language it does know, or every plural would collapse to the "other" form.
   */
  intlLocale?: string;
  /** Capitalise the first letter of each rendered line. Off for scripts without case. */
  sentenceCase?: boolean;
  /**
   * Word placed before the final item of a list ("a, b and c").
   *
   * Set it rather than relying on `Intl.ListFormat`: runtimes ship varying
   * amounts of CLDR data, and a runtime without patterns for the locale falls
   * back to English — which puts an "and" in the middle of a Punjabi sentence.
   * Leave it unset to use `Intl.ListFormat` for `intlLocale`.
   */
  conjunction?: string;
  messages: Record<string, string>;
}

export interface ResolvedCatalog {
  locale: string;
  name: string;
  nativeName: string;
  description: string;
  intlLocale: string;
  sentenceCase: boolean;
  conjunction: string | null;
  /** Own messages merged over every ancestor's, nearest wins. */
  messages: Record<string, string>;
  /** Inheritance chain, nearest first, e.g. `['sco', 'en-GB']`. */
  chain: string[];
}

export class UnknownLocaleError extends Error {
  constructor(locale: string, available: string[]) {
    super(`Unknown locale "${locale}". Available: ${available.join(', ')}`);
    this.name = 'UnknownLocaleError';
  }
}

/**
 * Flattens a catalogue and its ancestors into a single message table.
 *
 * This is what keeps dialect files small: `sco.json` overrides the handful of
 * messages that should sound Scottish and silently inherits the other hundred.
 */
export function resolveCatalog(
  locale: string,
  registry: Readonly<Record<string, Catalog>>,
): ResolvedCatalog {
  const own = registry[locale];
  if (!own) throw new UnknownLocaleError(locale, Object.keys(registry));

  const chain: string[] = [];
  const layers: Catalog[] = [];

  let current: Catalog | undefined = own;
  while (current) {
    if (chain.includes(current.locale)) {
      throw new Error(
        `Circular locale inheritance: ${[...chain, current.locale].join(' -> ')}`,
      );
    }
    chain.push(current.locale);
    layers.push(current);

    const parent: string | null | undefined = current.extends;
    if (!parent) break;
    const next: Catalog | undefined = registry[parent];
    if (!next) throw new UnknownLocaleError(parent, Object.keys(registry));
    current = next;
  }

  // Furthest ancestor first so nearer layers overwrite it.
  const messages: Record<string, string> = {};
  for (const layer of layers.slice().reverse()) {
    Object.assign(messages, layer.messages);
  }

  return {
    locale: own.locale,
    name: own.name,
    nativeName: own.nativeName ?? own.name,
    description: own.description ?? '',
    intlLocale: own.intlLocale ?? own.locale,
    sentenceCase: own.sentenceCase ?? true,
    conjunction: layers.find((layer) => layer.conjunction != null)?.conjunction ?? null,
    messages,
    chain,
  };
}

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;

  const registry: Record<string, Catalog> = {
    base: { locale: 'base', name: 'Base', extends: null, messages: { a: 'A', b: 'B' } },
    kid: { locale: 'kid', name: 'Kid', extends: 'base', messages: { b: 'b!' } },
    loop: { locale: 'loop', name: 'Loop', extends: 'loop', messages: {} },
  };

  it('merges ancestors with the nearest layer winning', () => {
    const resolved = resolveCatalog('kid', registry);
    expect(resolved.messages).toEqual({ a: 'A', b: 'b!' });
    expect(resolved.chain).toEqual(['kid', 'base']);
  });

  it('defaults the Intl tag to the locale itself', () => {
    expect(resolveCatalog('base', registry).intlLocale).toBe('base');
  });

  it('rejects unknown locales and inheritance loops', () => {
    expect(() => resolveCatalog('nope', registry)).toThrow(UnknownLocaleError);
    expect(() => resolveCatalog('loop', registry)).toThrow(/Circular/);
  });
}
