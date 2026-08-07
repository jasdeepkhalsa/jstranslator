/**
 * The language-neutral intermediate representation.
 *
 * `describe()` turns an AST into a tree of phrases. A phrase names *what was
 * said* (`id`) and supplies the moving parts (`values`) — never any prose. All
 * wording lives in the locale catalogues, which is why adding a new dialect is
 * a data change and never a code change.
 */
export interface Phrase {
  /** Message key, resolved against the catalogue at render time. */
  id: string;
  /** Placeholders for the message. Nested phrases are rendered depth-first. */
  values?: Record<string, PhraseValue>;
  /** Nested statements, rendered one indent level in. */
  children?: Phrase[];
  /**
   * Opt out of the brackets the renderer puts round complex list items.
   *
   * Set it when the items in a list are already self-delimiting — the clauses of
   * a `for` header each open with their own word, so bracketing them only adds
   * noise.
   */
  flat?: boolean;
}

export type PhraseValue = string | number | boolean | Phrase | PhraseValue[];

export function phrase(
  id: string,
  values?: Record<string, PhraseValue>,
  children?: Phrase[],
): Phrase {
  const node: Phrase = { id };
  if (values && Object.keys(values).length > 0) node.values = values;
  if (children && children.length > 0) node.children = children;
  return node;
}

export function isPhrase(value: unknown): value is Phrase {
  return typeof value === 'object' && value !== null && typeof (value as Phrase).id === 'string';
}

/** An identifier, so catalogues decide how names are marked up (backticks by default). */
export function identifier(name: string): Phrase {
  return phrase('fmt.identifier', { name });
}

/** A verbatim slice of the original source, used as the graceful fallback. */
export function code(source: string): Phrase {
  return phrase('fmt.code', { code: source });
}

/** Walks a phrase tree depth-first, yielding every phrase including nested values. */
export function* walkPhrases(phrases: readonly Phrase[]): Generator<Phrase> {
  for (const p of phrases) {
    yield p;
    for (const value of Object.values(p.values ?? {})) {
      yield* walkValue(value);
    }
    if (p.children) yield* walkPhrases(p.children);
  }
}

function* walkValue(value: PhraseValue): Generator<Phrase> {
  if (Array.isArray(value)) {
    for (const item of value) yield* walkValue(item);
  } else if (isPhrase(value)) {
    yield* walkPhrases([value]);
  }
}

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;

  it('omits empty values and children', () => {
    expect(phrase('a', {}, [])).toEqual({ id: 'a' });
  });

  it('walks nested values as well as children', () => {
    const tree = [phrase('root', { x: identifier('n') }, [phrase('child')])];
    expect([...walkPhrases(tree)].map((p) => p.id)).toEqual(['root', 'fmt.identifier', 'child']);
  });
}
