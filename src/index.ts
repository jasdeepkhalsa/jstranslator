import { BASE_LOCALE, resolveCatalog, type Catalog, type ResolvedCatalog } from './catalog.js';
import { describeProgram } from './describe/index.js';
import { parseSource, type ParseOptions, type Syntax } from './parse.js';
import type { Phrase } from './phrase.js';
import { renderPhrases, type RenderOptions } from './render.js';
import { catalogs, listLocales } from './locales/index.js';

export type { Catalog, ResolvedCatalog } from './catalog.js';
export type { ParseOptions, Syntax } from './parse.js';
export type { Phrase, PhraseValue } from './phrase.js';
export type { RenderOptions } from './render.js';
export type { LocaleSummary } from './locales/index.js';

export { BASE_LOCALE, resolveCatalog, UnknownLocaleError } from './catalog.js';
export { describeProgram, allMessageIds } from './describe/index.js';
export { detectSyntax, parseSource } from './parse.js';
export { phrase, walkPhrases } from './phrase.js';
export { MessageError, Renderer, renderPhrases } from './render.js';
export { catalogs, listLocales } from './locales/index.js';

export interface TranslateOptions extends ParseOptions, RenderOptions {
  /** Which catalogue to render with. Defaults to `en-GB`. */
  locale?: string;
  /** Extra catalogues, merged over the built-ins. Lets callers ship their own dialect. */
  extraCatalogs?: Readonly<Record<string, Catalog>>;
}

export interface DescribeResult {
  phrases: Phrase[];
  syntax: Syntax;
  /** Syntax errors Babel recovered from. The description is still produced. */
  errors: string[];
}

/**
 * Parses source and returns the language-neutral phrase tree.
 *
 * Useful on its own: the tree is stable, machine-readable output that other
 * tools can consume without caring which human language you wanted.
 */
export function describe(source: string, options: ParseOptions = {}): DescribeResult {
  const { ast, syntax, errors } = parseSource(source, options);
  return { phrases: describeProgram(ast, source), syntax, errors };
}

/** Parses source and renders it in the requested dialect. */
export function translate(source: string, options: TranslateOptions = {}): string {
  const { phrases } = describe(source, options);
  return renderPhrases(phrases, catalogFor(options), options);
}

/** Resolves a locale (including its inheritance chain) for repeated rendering. */
export function catalogFor(options: TranslateOptions = {}): ResolvedCatalog {
  const registry = options.extraCatalogs
    ? { ...catalogs, ...options.extraCatalogs }
    : catalogs;
  return resolveCatalog(options.locale ?? BASE_LOCALE, registry);
}

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;

  it('translates a variable declaration', () => {
    expect(translate('const total = 0;')).toBe('Fix `total` as 0.');
  });

  it('describes without picking a language', () => {
    const { phrases } = describe('const total = 0;');
    expect(phrases[0]?.id).toBe('declare.const');
  });

  it('lists the built-in locales', () => {
    expect(listLocales().map((l) => l.locale)).toContain(BASE_LOCALE);
  });
}
