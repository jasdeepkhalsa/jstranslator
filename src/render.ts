import IntlMessageFormat from 'intl-messageformat';
import type { ResolvedCatalog } from './catalog.js';
import { isPhrase, type Phrase, type PhraseValue } from './phrase.js';

export interface RenderOptions {
  /** One level of indentation. Defaults to two spaces. */
  indent?: string;
  /**
   * Throw when a message is missing or malformed instead of emitting a
   * `«message.id»` placeholder. Used by the catalogue tests.
   */
  strict?: boolean;
}

/** Messages the renderer itself emits, rather than the describe stage. */
export const RENDERER_MESSAGE_IDS = ['fmt.nested'] as const;

export class MessageError extends Error {
  constructor(
    readonly id: string,
    readonly locale: string,
    cause: unknown,
  ) {
    super(`Failed to render "${id}" for locale "${locale}": ${String(cause)}`);
    this.name = 'MessageError';
  }
}

export class Renderer {
  readonly #catalog: ResolvedCatalog;
  readonly #strict: boolean;
  readonly #indent: string;
  readonly #formats = new Map<string, IntlMessageFormat>();
  readonly #joinList: (items: string[]) => string;

  constructor(catalog: ResolvedCatalog, options: RenderOptions = {}) {
    this.#catalog = catalog;
    this.#strict = options.strict ?? false;
    this.#indent = options.indent ?? '  ';
    this.#joinList = catalog.conjunction
      ? joinWith(catalog.conjunction)
      : intlJoin(catalog.intlLocale);
  }

  /** Renders a statement tree as indented lines of text. */
  block(phrases: readonly Phrase[], depth = 0): string[] {
    const lines: string[] = [];
    for (const item of phrases) {
      const text = this.phrase(item, { sentence: true });
      // A multi-line value (rare, e.g. a quoted template literal) still has to
      // sit at the right depth.
      for (const line of text.split('\n')) {
        lines.push(this.#indent.repeat(depth) + line);
      }
      if (item.children) lines.push(...this.block(item.children, depth + 1));
    }
    return lines;
  }

  /** Renders a single phrase to a string, resolving nested phrases first. */
  phrase(item: Phrase, options: { sentence?: boolean } = {}): string {
    const template = this.#catalog.messages[item.id];

    if (template === undefined) {
      if (this.#strict) throw new MessageError(item.id, this.#catalog.locale, 'no such message');
      return `«${item.id}»`;
    }

    const values: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(item.values ?? {})) {
      values[key] = typeof value === 'number' || typeof value === 'boolean'
        ? value
        : this.value(value);
    }

    let text: string;
    try {
      text = String(this.#format(item.id, template).format(values));
    } catch (cause) {
      if (this.#strict) throw new MessageError(item.id, this.#catalog.locale, cause);
      return `«${item.id}»`;
    }

    return options.sentence && this.#catalog.sentenceCase ? sentenceCase(text) : text;
  }

  /** Resolves any phrase value — nested phrase, list, or plain scalar — to text. */
  value(value: PhraseValue): string {
    if (Array.isArray(value)) {
      return this.#joinList(value.map((item) => this.listItem(item)));
    }
    if (isPhrase(value)) return this.phrase(value);
    return String(value);
  }

  /**
   * A list item deep enough to contain its own sub-clauses gets bracketed.
   *
   * Without this, `reduce(fn, 0)` renders as "…using a short function that adds
   * `sum` and `item` and 0" — where the reader cannot tell that the `0` is a
   * separate argument. Brackets come from the catalogue, so a dialect can pick
   * its own punctuation.
   */
  listItem(value: PhraseValue): string {
    const text = this.value(value);
    if (!isPhrase(value) || value.flat || !isDeeplyComposite(value)) return text;
    return this.phrase({ id: 'fmt.nested', values: { value: text } });
  }

  #format(id: string, template: string): IntlMessageFormat {
    let compiled = this.#formats.get(id);
    if (!compiled) {
      compiled = new IntlMessageFormat(template, this.#catalog.intlLocale);
      this.#formats.set(id, compiled);
    }
    return compiled;
  }
}

export function renderPhrases(
  phrases: readonly Phrase[],
  catalog: ResolvedCatalog,
  options?: RenderOptions,
): string {
  return new Renderer(catalog, options).block(phrases).join('\n');
}

/** Joins with an explicit conjunction: "a", "a and b", "a, b and c". */
function joinWith(conjunction: string): (items: string[]) => string {
  return (items) => {
    if (items.length <= 1) return items[0] ?? '';
    const last = items[items.length - 1]!;
    return `${items.slice(0, -1).join(', ')} ${conjunction} ${last}`;
  };
}

/** Falls back to the runtime's CLDR list patterns when no conjunction is set. */
function intlJoin(locale: string): (items: string[]) => string {
  const format = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' });
  return (items) => format.format(items);
}

/**
 * True when a phrase has a value that itself has sub-values — in other words,
 * when rendering it produces more than one clause's worth of text.
 */
function isDeeplyComposite(item: Phrase): boolean {
  return Object.values(item.values ?? {}).some((value) => {
    if (Array.isArray(value)) return value.some(isPhrase);
    return isPhrase(value) && Object.values(value.values ?? {}).some(
      (inner) => Array.isArray(inner) || isPhrase(inner),
    );
  });
}

/**
 * Capitalises the opening letter — but only when the line actually starts with
 * one. Lines beginning with a marked-up identifier (`` `total` is 0 ``) must be
 * left alone, or the identifier itself would be rewritten.
 */
export function sentenceCase(text: string): string {
  const first = text[0];
  if (!first || first !== first.toLowerCase() || first === first.toUpperCase()) return text;
  return first.toUpperCase() + text.slice(1);
}

if (import.meta.vitest) {
  const { it, expect, describe } = import.meta.vitest;
  const { phrase, identifier } = await import('./phrase.js');

  const catalog: ResolvedCatalog = {
    locale: 'en-GB',
    name: 'Test',
    nativeName: 'Test',
    description: '',
    intlLocale: 'en-GB',
    sentenceCase: true,
    conjunction: 'and',
    chain: ['en-GB'],
    messages: {
      'fmt.identifier': '`{name}`',
      greet: 'hello {who}.',
      count: '{n, plural, =0 {nothing} one {one thing} other {# things}}',
      list: 'takes {items}.',
      parent: 'do this:',
      child: 'inner step.',
    },
  };

  describe('Renderer', () => {
    it('resolves nested phrases inside values', () => {
      expect(renderPhrases([phrase('greet', { who: identifier('ada') })], catalog)).toBe(
        'Hello `ada`.',
      );
    });

    it('leaves a leading marked-up identifier uncapitalised', () => {
      expect(new Renderer(catalog).phrase(phrase('fmt.identifier', { name: 'x' }), {
        sentence: true,
      })).toBe('`x`');
    });

    it('applies plural rules', () => {
      const r = new Renderer(catalog);
      expect(r.phrase(phrase('count', { n: 0 }))).toBe('nothing');
      expect(r.phrase(phrase('count', { n: 1 }))).toBe('one thing');
      expect(r.phrase(phrase('count', { n: 3 }))).toBe('3 things');
    });

    it('joins lists with the locale conjunction', () => {
      const value = [identifier('a'), identifier('b'), identifier('c')];
      expect(new Renderer(catalog).phrase(phrase('list', { items: value }))).toBe(
        'takes `a`, `b` and `c`.',
      );
    });

    it('indents children', () => {
      const tree = [phrase('parent', {}, [phrase('child')])];
      expect(renderPhrases(tree, catalog)).toBe('Do this:\n  Inner step.');
    });

    it('marks unknown messages rather than throwing, unless strict', () => {
      expect(renderPhrases([phrase('nope')], catalog)).toBe('«nope»');
      expect(() => renderPhrases([phrase('nope')], catalog, { strict: true })).toThrow(
        MessageError,
      );
    });
  });
}
