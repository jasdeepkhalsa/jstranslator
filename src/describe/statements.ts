import type * as t from '@babel/types';
import { identifier, phrase, type Phrase, type PhraseValue } from '../phrase.js';
import {
  bindingNames,
  commentPhrase,
  DescribeContext,
  nameOf,
  typeClause,
} from './context.js';
import { describeExpression, paramShape } from './expressions.js';
import { describeTypeScript, isTypeScriptStatement } from './typescript.js';

/** Message keys the statement walker can emit, for the catalogue completeness test. */
export function statementMessageIds(): string[] {
  return [
    'program.empty',
    'comment.line',
    'comment.block',
    'declare.const',
    'declare.let',
    'declare.let.empty',
    'declare.var',
    'declare.var.empty',
    'declare.using',
    'declare.destructure.object',
    'declare.destructure.array',
    'declare.function',
    'declare.function.async',
    'declare.function.generator',
    'declare.function.asyncGenerator',
    'declare.class',
    'declare.class.extends',
    'class.constructor',
    'class.method',
    'class.method.async',
    'class.method.static',
    'class.getter',
    'class.setter',
    'class.field',
    'class.field.empty',
    'class.field.static',
    'class.staticBlock',
    'if',
    'if.else',
    'else',
    'switch',
    'switch.case',
    'switch.default',
    'for',
    'for.forever',
    'for.init',
    'for.binding',
    'for.test',
    'for.update',
    'for.of',
    'for.of.await',
    'for.in',
    'while',
    'do.while',
    'try',
    'catch',
    'catch.anonymous',
    'finally',
    'throw',
    'return',
    'return.empty',
    'break',
    'break.label',
    'continue',
    'continue.label',
    'label',
    'block',
    'statement',
    'debugger',
    ...[...STATEMENT_FORMS].map((id) => `${id}.statement`),
    'import.default',
    'import.named',
    'import.namespace',
    'import.mixed',
    'import.bare',
    'import.type',
    'export.default',
    'export.default.declaration',
    'export.named',
    'export.named.from',
    'export.all',
    'export.all.as',
    'export.declaration',
  ];
}

/**
 * Expressions that need different wording on their own line than they do nested
 * inside something else: a call is "the result of calling `f`" in the middle of
 * a sentence, but plain "Call `f`." when it is the whole statement.
 */
const STATEMENT_FORMS = new Set([
  'expr.call',
  'expr.call.noArgs',
  'expr.method',
  'expr.method.noArgs',
  'expr.new',
  'expr.new.noArgs',
  'expr.await',
]);

function asStatement(value: Phrase): Phrase {
  return STATEMENT_FORMS.has(value.id)
    ? { ...value, id: `${value.id}.statement` }
    : phrase('statement', { value });
}

export function describeStatements(
  nodes: readonly t.Node[],
  ctx: DescribeContext,
): Phrase[] {
  const phrases: Phrase[] = [];
  for (const node of nodes) {
    phrases.push(...describeComments(node, ctx));
    phrases.push(...describeStatement(node, ctx));
  }
  return phrases;
}

/** A statement body, whether it is a block or a lone statement. */
export function describeBody(node: t.Node | null | undefined, ctx: DescribeContext): Phrase[] {
  if (!node) return [];
  return node.type === 'BlockStatement'
    ? describeStatements(node.body, ctx)
    : describeStatements([node], ctx);
}

function describeComments(node: t.Node, ctx: DescribeContext): Phrase[] {
  return (node.leadingComments ?? [])
    .filter((comment) => ctx.claimComment(comment))
    .map(commentPhrase);
}

export function describeStatement(node: t.Node, ctx: DescribeContext): Phrase[] {
  switch (node.type) {
    case 'EmptyStatement':
      return [];

    case 'VariableDeclaration':
      return node.declarations.map((declarator) => describeDeclarator(node, declarator, ctx));

    case 'FunctionDeclaration':
    case 'TSDeclareFunction':
      return [describeFunction(node, ctx)];

    case 'ClassDeclaration':
      return [describeClass(node, ctx)];

    case 'ExpressionStatement':
      return [asStatement(describeExpression(node.expression, ctx))];

    case 'IfStatement':
      return describeIf(node, ctx, 'if');

    case 'ForStatement':
      return [describeFor(node, ctx)];

    case 'ForOfStatement':
      return [
        phrase(
          node.await ? 'for.of.await' : 'for.of',
          {
            item: describeForBinding(node.left, ctx),
            iterable: describeExpression(node.right, ctx),
          },
          describeBody(node.body, ctx),
        ),
      ];

    case 'ForInStatement':
      return [
        phrase(
          'for.in',
          {
            item: describeForBinding(node.left, ctx),
            object: describeExpression(node.right, ctx),
          },
          describeBody(node.body, ctx),
        ),
      ];

    case 'WhileStatement':
      return [
        phrase('while', { test: describeExpression(node.test, ctx) }, describeBody(node.body, ctx)),
      ];

    case 'DoWhileStatement':
      return [
        phrase(
          'do.while',
          { test: describeExpression(node.test, ctx) },
          describeBody(node.body, ctx),
        ),
      ];

    case 'SwitchStatement':
      return [
        phrase(
          'switch',
          { value: describeExpression(node.discriminant, ctx) },
          node.cases.map((clause) =>
            clause.test
              ? phrase(
                  'switch.case',
                  { value: describeExpression(clause.test, ctx) },
                  describeStatements(clause.consequent, ctx),
                )
              : phrase('switch.default', {}, describeStatements(clause.consequent, ctx)),
          ),
        ),
      ];

    case 'TryStatement':
      return describeTry(node, ctx);

    case 'ThrowStatement':
      return [phrase('throw', { value: describeExpression(node.argument, ctx) })];

    case 'ReturnStatement':
      return [
        node.argument
          ? phrase('return', { value: describeExpression(node.argument, ctx) })
          : phrase('return.empty'),
      ];

    case 'BreakStatement':
      return [
        node.label
          ? phrase('break.label', { label: identifier(node.label.name) })
          : phrase('break'),
      ];

    case 'ContinueStatement':
      return [
        node.label
          ? phrase('continue.label', { label: identifier(node.label.name) })
          : phrase('continue'),
      ];

    case 'LabeledStatement':
      return [
        phrase('label', { name: identifier(node.label.name) }, describeBody(node.body, ctx)),
      ];

    case 'BlockStatement':
      return [phrase('block', {}, describeStatements(node.body, ctx))];

    case 'DebuggerStatement':
      return [phrase('debugger')];

    case 'ImportDeclaration':
      return [describeImport(node, ctx)];

    case 'ExportNamedDeclaration':
    case 'ExportDefaultDeclaration':
    case 'ExportAllDeclaration':
      return describeExport(node, ctx);

    default:
      if (isTypeScriptStatement(node)) return describeTypeScript(node, ctx);
      return [phrase('statement', { value: ctx.fallback(node) })];
  }
}

function describeDeclarator(
  declaration: t.VariableDeclaration,
  declarator: t.VariableDeclarator,
  ctx: DescribeContext,
): Phrase {
  const { id, init } = declarator;

  if (id.type === 'ObjectPattern') {
    return phrase('declare.destructure.object', {
      names: bindingNames(id, ctx),
      value: describeExpression(init, ctx),
    });
  }

  if (id.type === 'ArrayPattern') {
    const names = bindingNames(id, ctx);
    return phrase('declare.destructure.array', {
      names,
      count: names.length,
      value: describeExpression(init, ctx),
    });
  }

  const values: Record<string, PhraseValue> = {
    name: nameOf(id, ctx),
    type: typeClause(id, 'typeAnnotation', ctx),
  };

  if (declaration.kind === 'using' || declaration.kind === 'await using') {
    return phrase('declare.using', { ...values, value: describeExpression(init, ctx) });
  }

  if (declaration.kind === 'const') {
    return phrase('declare.const', { ...values, value: describeExpression(init, ctx) });
  }

  const kind = declaration.kind === 'var' ? 'var' : 'let';
  return init
    ? phrase(`declare.${kind}`, { ...values, value: describeExpression(init, ctx) })
    : phrase(`declare.${kind}.empty`, values);
}

export function describeFunction(
  node: t.FunctionDeclaration | t.TSDeclareFunction,
  ctx: DescribeContext,
): Phrase {
  const id = node.async
    ? node.generator
      ? 'declare.function.asyncGenerator'
      : 'declare.function.async'
    : node.generator
      ? 'declare.function.generator'
      : 'declare.function';

  return phrase(
    id,
    {
      name: node.id ? identifier(node.id.name) : phrase('fmt.anonymous'),
      ...paramShape(node.params, ctx),
      returns: typeClause(node, 'returnType', ctx),
    },
    'body' in node && node.body ? describeBody(node.body, ctx) : [],
  );
}

function describeClass(node: t.ClassDeclaration, ctx: DescribeContext): Phrase {
  const name = node.id ? identifier(node.id.name) : phrase('fmt.anonymous');
  const members = node.body.body.flatMap((member) => describeClassMember(member, ctx));

  return node.superClass
    ? phrase(
        'declare.class.extends',
        { name, parent: describeExpression(node.superClass, ctx) },
        members,
      )
    : phrase('declare.class', { name }, members);
}

function describeClassMember(node: t.Node, ctx: DescribeContext): Phrase[] {
  switch (node.type) {
    case 'ClassMethod':
    case 'ClassPrivateMethod':
    case 'TSDeclareMethod': {
      const shape = paramShape(node.params, ctx);
      const body = node.type === 'TSDeclareMethod' ? [] : describeBody(node.body, ctx);

      if (node.kind === 'constructor') return [phrase('class.constructor', shape, body)];

      const name = nameOf(node.key, ctx);
      if (node.kind === 'get') return [phrase('class.getter', { name }, body)];
      if (node.kind === 'set') return [phrase('class.setter', { name, ...shape }, body)];

      const id = node.static
        ? 'class.method.static'
        : node.async
          ? 'class.method.async'
          : 'class.method';
      return [phrase(id, { name, ...shape, returns: typeClause(node, 'returnType', ctx) }, body)];
    }

    case 'ClassProperty':
    case 'ClassPrivateProperty':
    case 'ClassAccessorProperty': {
      const name = nameOf(node.key, ctx);
      const type = typeClause(node, 'typeAnnotation', ctx);
      if ('static' in node && node.static) {
        return [
          phrase('class.field.static', {
            name,
            type,
            value: describeExpression(node.value, ctx),
          }),
        ];
      }
      return [
        node.value
          ? phrase('class.field', { name, type, value: describeExpression(node.value, ctx) })
          : phrase('class.field.empty', { name, type }),
      ];
    }

    case 'StaticBlock':
      return [phrase('class.staticBlock', {}, describeStatements(node.body, ctx))];

    default:
      return [phrase('statement', { value: ctx.fallback(node) })];
  }
}

function describeIf(node: t.IfStatement, ctx: DescribeContext, id: 'if' | 'if.else'): Phrase[] {
  const phrases: Phrase[] = [
    phrase(
      id,
      { test: describeExpression(node.test, ctx) },
      describeBody(node.consequent, ctx),
    ),
  ];

  const alternate = node.alternate;
  if (!alternate) return phrases;

  // `else if` is an `if` nested in an `else`; flatten it so the output reads as
  // a chain rather than a staircase of indentation.
  if (alternate.type === 'IfStatement') {
    phrases.push(...describeIf(alternate, ctx, 'if.else'));
  } else {
    phrases.push(phrase('else', {}, describeBody(alternate, ctx)));
  }
  return phrases;
}

function describeFor(node: t.ForStatement, ctx: DescribeContext): Phrase {
  const clauses: Phrase[] = [];

  if (node.init) {
    // A declaration in the header is a binding, not a statement — "`i` at 0"
    // reads far better inside the sentence than "Make a variable `i`…".
    const init: PhraseValue =
      node.init.type === 'VariableDeclaration'
        ? node.init.declarations.map((declarator) =>
            phrase('for.binding', {
              name: nameOf(declarator.id, ctx),
              value: describeExpression(declarator.init, ctx),
            }),
          )
        : describeExpression(node.init, ctx);
    clauses.push(clause('for.init', init));
  }
  if (node.test) clauses.push(clause('for.test', describeExpression(node.test, ctx)));
  if (node.update) clauses.push(clause('for.update', describeExpression(node.update, ctx)));

  const body = describeBody(node.body, ctx);
  return clauses.length === 0
    ? phrase('for.forever', {}, body)
    : phrase('for', { clauses }, body);
}

/** A `for` header clause. Marked flat: each already opens with its own word. */
function clause(id: string, value: PhraseValue): Phrase {
  return { ...phrase(id, { value }), flat: true };
}

function describeForBinding(node: t.Node, ctx: DescribeContext): Phrase {
  if (node.type === 'VariableDeclaration') {
    const first = node.declarations[0];
    return first ? describeExpression(first.id, ctx) : phrase('fmt.anonymous');
  }
  return describeExpression(node, ctx);
}

function describeTry(node: t.TryStatement, ctx: DescribeContext): Phrase[] {
  const phrases: Phrase[] = [phrase('try', {}, describeStatements(node.block.body, ctx))];

  if (node.handler) {
    const body = describeStatements(node.handler.body.body, ctx);
    phrases.push(
      node.handler.param
        ? phrase('catch', { name: describeExpression(node.handler.param, ctx) }, body)
        : phrase('catch.anonymous', {}, body),
    );
  }
  if (node.finalizer) {
    phrases.push(phrase('finally', {}, describeStatements(node.finalizer.body, ctx)));
  }
  return phrases;
}

function describeImport(node: t.ImportDeclaration, ctx: DescribeContext): Phrase {
  const source = identifier(node.source.value);

  if (node.specifiers.length === 0) return phrase('import.bare', { source });

  const defaultImport = node.specifiers.find((s) => s.type === 'ImportDefaultSpecifier');
  const namespace = node.specifiers.find((s) => s.type === 'ImportNamespaceSpecifier');
  const named = node.specifiers.filter((s) => s.type === 'ImportSpecifier');

  if (namespace) {
    return phrase('import.namespace', { name: identifier(namespace.local.name), source });
  }

  const names = named.map((specifier) => nameOf(specifier.imported, ctx));
  const count = names.length;

  if (node.importKind === 'type') return phrase('import.type', { names, count, source });
  if (defaultImport && names.length > 0) {
    return phrase('import.mixed', {
      name: identifier(defaultImport.local.name),
      names,
      source,
    });
  }
  if (defaultImport) {
    return phrase('import.default', { name: identifier(defaultImport.local.name), source });
  }
  return phrase('import.named', { names, count, source });
}

function describeExport(
  node: t.ExportNamedDeclaration | t.ExportDefaultDeclaration | t.ExportAllDeclaration,
  ctx: DescribeContext,
): Phrase[] {
  if (node.type === 'ExportAllDeclaration') {
    const source = identifier(node.source.value);
    // `export * as name from '…'` carries an `exported` name; plain `export *` does not.
    const exported = (node as { exported?: t.Node | null }).exported ?? null;
    return [
      exported
        ? phrase('export.all.as', { name: nameOf(exported, ctx), source })
        : phrase('export.all', { source }),
    ];
  }

  if (node.type === 'ExportDefaultDeclaration') {
    const declaration = node.declaration;
    if (
      declaration.type === 'FunctionDeclaration' ||
      declaration.type === 'ClassDeclaration' ||
      declaration.type === 'TSDeclareFunction'
    ) {
      return [phrase('export.default.declaration', {}, describeStatement(declaration, ctx))];
    }
    return [phrase('export.default', { value: describeExpression(declaration, ctx) })];
  }

  if (node.declaration) {
    return [phrase('export.declaration', {}, describeStatement(node.declaration, ctx))];
  }

  const names = node.specifiers.map((specifier) =>
    specifier.type === 'ExportSpecifier'
      ? nameOf(specifier.exported, ctx)
      : nameOf(specifier as t.Node, ctx),
  );
  return [
    node.source
      ? phrase('export.named.from', { names, source: identifier(node.source.value) })
      : phrase('export.named', { names }),
  ];
}
