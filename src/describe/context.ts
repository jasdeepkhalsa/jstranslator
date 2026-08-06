import type * as t from '@babel/types';
import { code, identifier, phrase, type Phrase, type PhraseValue } from '../phrase.js';

/**
 * Sentinel for "this optional clause is absent".
 *
 * Catalogue messages switch on it with `{type, select, none {} other {…}}`, which
 * lets one message cover both shapes instead of needing two keys.
 */
export const NONE = 'none';

/**
 * Shared state for a describe pass. Mostly it exists so any node we do not have
 * a dedicated phrase for can still be quoted verbatim from the original source.
 */
export class DescribeContext {
  /** Babel attaches one comment to several nodes; this keeps it printed once. */
  readonly #claimedComments = new Set<string>();

  constructor(readonly source: string) {}

  /** True the first time a given comment is seen. */
  claimComment(comment: t.Comment): boolean {
    const key = `${comment.start ?? -1}:${comment.end ?? -1}:${comment.value}`;
    if (this.#claimedComments.has(key)) return false;
    this.#claimedComments.add(key);
    return true;
  }

  /** The exact source text a node came from. */
  slice(node: t.Node | null | undefined): string {
    if (!node || node.start == null || node.end == null) return '';
    return this.source.slice(node.start, node.end);
  }

  /** Graceful fallback: quote the code rather than lose it. */
  fallback(node: t.Node | null | undefined): Phrase {
    return code(collapse(this.slice(node)));
  }

  /** A TypeScript type annotation, quoted as written. */
  type(node: t.Node | null | undefined): Phrase {
    return phrase('fmt.type', { text: collapse(this.slice(node)) });
  }
}

/**
 * A node's type annotation as an optional clause value, or `NONE` if it has none.
 *
 * `field` is `typeAnnotation` for values and parameters, `returnType` for anything
 * function-shaped. Babel wraps most annotations in a `TSTypeAnnotation`, but not
 * all of them, so both shapes are unwrapped here rather than at every call site.
 */
export function typeClause(
  node: t.Node | null | undefined,
  field: 'typeAnnotation' | 'returnType',
  ctx: DescribeContext,
): PhraseValue {
  const annotation = node ? (node as unknown as Record<string, unknown>)[field] : null;
  if (!annotation || typeof annotation !== 'object') return NONE;
  const inner = annotation as t.Node;
  return ctx.type(inner.type === 'TSTypeAnnotation' ? inner.typeAnnotation : inner);
}

/** Turns a Babel comment into its phrase. Comments reach the walker from two places. */
export function commentPhrase(comment: t.Comment): Phrase {
  return phrase(comment.type === 'CommentLine' ? 'comment.line' : 'comment.block', {
    text: collapse(comment.value),
  });
}

/** Squashes a multi-line snippet onto one line so it can sit inside a sentence. */
export function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** The name of anything that can label a declaration, member or property. */
export function nameOf(node: t.Node | null | undefined, ctx: DescribeContext): Phrase {
  if (!node) return phrase('fmt.anonymous');
  switch (node.type) {
    case 'Identifier':
      return identifier(node.name);
    case 'PrivateName':
      return phrase('fmt.private', { name: node.id.name });
    case 'StringLiteral':
      return identifier(node.value);
    case 'NumericLiteral':
      return identifier(String(node.value));
    default:
      return ctx.fallback(node);
  }
}

/** Every binding name introduced by a pattern, flattened. */
export function bindingNames(node: t.Node | null | undefined, ctx: DescribeContext): Phrase[] {
  if (!node) return [];
  switch (node.type) {
    case 'Identifier':
      return [identifier(node.name)];
    case 'ObjectPattern':
      return node.properties.flatMap((property) =>
        property.type === 'RestElement'
          ? bindingNames(property.argument, ctx)
          : bindingNames(property.value, ctx),
      );
    case 'ArrayPattern':
      return node.elements.flatMap((element) => bindingNames(element, ctx));
    case 'AssignmentPattern':
      return bindingNames(node.left, ctx);
    case 'RestElement':
      return bindingNames(node.argument, ctx);
    default:
      return [ctx.fallback(node)];
  }
}

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;

  it('collapses whitespace in quoted source', () => {
    expect(collapse('a\n  b\tc ')).toBe('a b c');
  });

  it('flattens every binding out of a nested pattern', () => {
    const ctx = new DescribeContext('');
    const pattern = {
      type: 'ObjectPattern',
      properties: [
        {
          type: 'ObjectProperty',
          value: {
            type: 'ArrayPattern',
            elements: [
              { type: 'Identifier', name: 'a' },
              { type: 'AssignmentPattern', left: { type: 'Identifier', name: 'b' } },
            ],
          },
        },
        { type: 'RestElement', argument: { type: 'Identifier', name: 'rest' } },
      ],
    } as unknown as t.ObjectPattern;

    expect(bindingNames(pattern, ctx).map((p) => p.values?.name)).toEqual(['a', 'b', 'rest']);
  });
}
