import type * as t from '@babel/types';
import { phrase, type Phrase } from '../phrase.js';
import { builtinMessageIds } from './builtins.js';
import { commentPhrase, DescribeContext } from './context.js';
import { expressionMessageIds } from './expressions.js';
import { RENDERER_MESSAGE_IDS } from '../render.js';
import { describeStatements, statementMessageIds } from './statements.js';
import { typeScriptMessageIds } from './typescript.js';

export { DescribeContext } from './context.js';
export { describeExpression } from './expressions.js';
export { describeStatement, describeStatements } from './statements.js';

/**
 * Turns a parsed file into a language-neutral phrase tree.
 *
 * Nothing in here knows any human language — that is the whole point. Swap the
 * catalogue at render time and the same tree comes out as Punjabi or Scots.
 */
export function describeProgram(ast: t.File, source: string): Phrase[] {
  const ctx = new DescribeContext(source);
  const phrases = describeStatements(ast.program.body, ctx);

  // Comments after the final statement are attached to it as trailing comments
  // and would otherwise be silently dropped.
  const lastStatement = ast.program.body.at(-1);
  const cutoff = lastStatement?.end ?? -1;
  for (const comment of ast.comments ?? []) {
    if ((comment.start ?? 0) < cutoff) continue;
    if (!ctx.claimComment(comment)) continue;
    phrases.push(commentPhrase(comment));
  }

  return phrases.length > 0 ? phrases : [phrase('program.empty')];
}

/**
 * Every message key the describe stage can produce.
 *
 * The catalogue tests assert that the base locale covers all of these, so a new
 * phrase can never ship without wording to go with it.
 */
export function allMessageIds(): string[] {
  return [
    ...new Set([
      ...statementMessageIds(),
      ...expressionMessageIds(),
      ...typeScriptMessageIds(),
      ...builtinMessageIds(),
      ...RENDERER_MESSAGE_IDS,
    ]),
  ].sort();
}
