import { parse as babelParse, type ParserOptions } from '@babel/parser';
import type * as t from '@babel/types';

export type Syntax = 'js' | 'jsx' | 'ts' | 'tsx';

export interface ParseOptions {
  /** Used to pick the parser flavour when `syntax` is not given. */
  filename?: string;
  /** Force a syntax flavour instead of inferring it from `filename`. */
  syntax?: Syntax;
}

export interface ParseResult {
  ast: t.File;
  syntax: Syntax;
  /** Recovered syntax errors. The AST is still usable — Babel patches over them. */
  errors: string[];
}

/**
 * TypeScript and JSX cannot both be enabled for `.ts`: in a `.ts` file `<T>x` is
 * a type assertion, in `.tsx` it opens an element. Babel needs to be told which.
 */
export function detectSyntax(filename?: string): Syntax {
  const ext = filename?.toLowerCase().match(/\.([a-z]+)$/)?.[1];
  switch (ext) {
    case 'ts':
    case 'mts':
    case 'cts':
      return 'ts';
    case 'tsx':
      return 'tsx';
    case 'jsx':
      return 'jsx';
    default:
      return 'js';
  }
}

function pluginsFor(syntax: Syntax): ParserOptions['plugins'] {
  switch (syntax) {
    case 'ts':
      return ['typescript', 'decorators'];
    case 'tsx':
      return ['typescript', 'jsx', 'decorators'];
    case 'jsx':
    case 'js':
      return ['jsx', 'decorators'];
  }
}

export function parseSource(source: string, options: ParseOptions = {}): ParseResult {
  const syntax = options.syntax ?? detectSyntax(options.filename);

  const ast = babelParse(source, {
    sourceType: 'module',
    plugins: pluginsFor(syntax),
    // Keep going on bad input: a playground should describe what it understood
    // rather than blow up on a half-typed line.
    errorRecovery: true,
    // Top-level `await` and stray `return` are common in pasted snippets.
    allowAwaitOutsideFunction: true,
    allowReturnOutsideFunction: true,
    allowSuperOutsideMethod: true,
    allowUndeclaredExports: true,
    ranges: true,
    ...(options.filename ? { sourceFilename: options.filename } : {}),
  });

  return {
    ast,
    syntax,
    errors: (ast.errors ?? []).map((error) => String(error.reasonCode ?? error)),
  };
}

if (import.meta.vitest) {
  const { it, expect } = import.meta.vitest;

  it('infers syntax from the file extension', () => {
    expect(detectSyntax('a.ts')).toBe('ts');
    expect(detectSyntax('a.tsx')).toBe('tsx');
    expect(detectSyntax('a.jsx')).toBe('jsx');
    expect(detectSyntax('a.mjs')).toBe('js');
    expect(detectSyntax(undefined)).toBe('js');
  });

  it('parses TypeScript-only syntax', () => {
    const { ast } = parseSource('interface A { b: string }', { syntax: 'ts' });
    expect(ast.program.body[0]?.type).toBe('TSInterfaceDeclaration');
  });

  it('recovers from what it can rather than losing the whole file', () => {
    const { ast, errors } = parseSource('const a = 1 const b = 2');
    expect(errors.length).toBeGreaterThan(0);
    expect(ast.program.body).toHaveLength(2);
  });

  it('still throws on input it cannot make sense of', () => {
    expect(() => parseSource('if (x) {')).toThrow();
  });
}
