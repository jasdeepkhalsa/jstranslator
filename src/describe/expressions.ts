import type * as t from '@babel/types';
import { identifier, phrase, type Phrase } from '../phrase.js';
import {
  GLOBAL_CALLS,
  MEMBER_ACCESS,
  METHOD_CALLS,
  METHOD_CALLS_NO_ARGS,
  NAMESPACE_CALLS,
  NAMESPACE_CALLS_NO_ARGS,
} from './builtins.js';
import { bindingNames, collapse, DescribeContext, nameOf, typeClause } from './context.js';

const BINARY_OPERATORS: Readonly<Record<string, string>> = {
  '===': 'op.strictEquals',
  '!==': 'op.strictNotEquals',
  '==': 'op.looseEquals',
  '!=': 'op.looseNotEquals',
  '<': 'op.lessThan',
  '<=': 'op.lessThanOrEqual',
  '>': 'op.greaterThan',
  '>=': 'op.greaterThanOrEqual',
  '+': 'op.add',
  '-': 'op.subtract',
  '*': 'op.multiply',
  '/': 'op.divide',
  '%': 'op.remainder',
  '**': 'op.power',
  in: 'op.in',
  instanceof: 'op.instanceof',
};

const LOGICAL_OPERATORS: Readonly<Record<string, string>> = {
  '&&': 'op.and',
  '||': 'op.or',
  '??': 'op.nullish',
};

const UNARY_OPERATORS: Readonly<Record<string, string>> = {
  '!': 'expr.not',
  typeof: 'expr.typeof',
  '-': 'expr.negative',
  '+': 'expr.positive',
  void: 'expr.void',
  delete: 'expr.delete',
  '~': 'expr.bitwiseNot',
};

const ASSIGN_OPERATORS: Readonly<Record<string, string>> = {
  '=': 'expr.assign',
  '+=': 'expr.assign.add',
  '-=': 'expr.assign.subtract',
  '*=': 'expr.assign.multiply',
  '/=': 'expr.assign.divide',
  '??=': 'expr.assign.default',
  '||=': 'expr.assign.or',
  '&&=': 'expr.assign.and',
};

/** Message keys the expression walker can emit, for the catalogue completeness test. */
export function expressionMessageIds(): string[] {
  return [
    ...Object.values(BINARY_OPERATORS),
    ...Object.values(LOGICAL_OPERATORS),
    ...Object.values(UNARY_OPERATORS),
    ...Object.values(ASSIGN_OPERATORS),
    'op.generic',
    'expr.assign.compound',
    'expr.this',
    'expr.super',
    'expr.jsx',
    'expr.tagged',
    'expr.array.empty',
    'expr.array',
    'expr.object.empty',
    'expr.object',
    'expr.member',
    'expr.member.optional',
    'expr.index',
    'expr.call',
    'expr.call.noArgs',
    'expr.method',
    'expr.method.noArgs',
    'expr.new',
    'expr.new.noArgs',
    'expr.await',
    'expr.yield',
    'expr.yield.empty',
    'expr.yield.delegate',
    'expr.arrow',
    'expr.arrow.block',
    'expr.function',
    'expr.function.anonymous',
    'expr.class',
    'expr.class.anonymous',
    'fmt.identifier',
    'fmt.private',
    'fmt.code',
    'fmt.type',
    'fmt.anonymous',
    'expr.update.increment',
    'expr.update.decrement',
    'expr.ternary',
    'expr.spread',
    'expr.sequence',
    'lit.string',
    'lit.number',
    'lit.bigint',
    'lit.true',
    'lit.false',
    'lit.null',
    'lit.undefined',
    'lit.regexp',
    'lit.template',
    'param',
    'param.typed',
    'param.optional',
    'param.default',
    'param.rest',
    'param.destructured',
  ];
}

/** Describes any expression as a single inline phrase. Never throws. */
export function describeExpression(node: t.Node | null | undefined, ctx: DescribeContext): Phrase {
  if (!node) return phrase('lit.undefined');

  switch (node.type) {
    // Wrappers that carry no meaning of their own.
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSNonNullExpression':
    case 'TSTypeAssertion':
    case 'TSInstantiationExpression':
      return describeExpression(node.expression, ctx);

    case 'Identifier':
      return node.name === 'undefined' ? phrase('lit.undefined') : identifier(node.name);
    case 'PrivateName':
      return phrase('fmt.private', { name: node.id.name });
    case 'ThisExpression':
      return phrase('expr.this');
    case 'Super':
      return phrase('expr.super');

    case 'StringLiteral':
      return phrase('lit.string', { value: JSON.stringify(node.value) });
    case 'NumericLiteral':
      return phrase('lit.number', { value: ctx.slice(node) || String(node.value) });
    case 'BigIntLiteral':
      return phrase('lit.bigint', { value: String(node.value) });
    case 'BooleanLiteral':
      return phrase(node.value ? 'lit.true' : 'lit.false');
    case 'NullLiteral':
      return phrase('lit.null');
    case 'RegExpLiteral':
      return phrase('lit.regexp', { value: `/${node.pattern}/${node.flags}` });

    case 'TemplateLiteral':
      return node.expressions.length === 0 && node.quasis.length === 1
        ? phrase('lit.string', { value: JSON.stringify(node.quasis[0]?.value.cooked ?? '') })
        : phrase('lit.template', { value: collapse(ctx.slice(node)) });
    case 'TaggedTemplateExpression':
      return phrase('expr.tagged', {
        tag: describeExpression(node.tag, ctx),
        value: collapse(ctx.slice(node.quasi)),
      });

    case 'ArrayExpression':
      return node.elements.length === 0
        ? phrase('expr.array.empty')
        : phrase('expr.array', {
            count: node.elements.length,
            items: node.elements.map((element) => describeExpression(element, ctx)),
          });

    case 'ObjectExpression':
      return node.properties.length === 0
        ? phrase('expr.object.empty')
        : phrase('expr.object', {
            count: node.properties.length,
            keys: node.properties.map((property) =>
              property.type === 'SpreadElement'
                ? describeExpression(property, ctx)
                : nameOf(property.key, ctx),
            ),
          });

    case 'MemberExpression':
    case 'OptionalMemberExpression':
      return describeMember(node, ctx);

    case 'CallExpression':
    case 'OptionalCallExpression':
    case 'NewExpression':
      return describeCall(node, ctx);

    case 'AwaitExpression':
      return phrase('expr.await', { value: describeExpression(node.argument, ctx) });
    case 'YieldExpression':
      if (!node.argument) return phrase('expr.yield.empty');
      return phrase(node.delegate ? 'expr.yield.delegate' : 'expr.yield', {
        value: describeExpression(node.argument, ctx),
      });

    case 'ArrowFunctionExpression': {
      const shape = paramShape(node.params, ctx);
      const async = node.async ? 'yes' : 'no';
      return node.body.type === 'BlockStatement'
        ? phrase('expr.arrow.block', { ...shape, async })
        : phrase('expr.arrow', { ...shape, async, body: describeExpression(node.body, ctx) });
    }

    case 'FunctionExpression':
      return node.id
        ? phrase('expr.function', { name: identifier(node.id.name) })
        : phrase('expr.function.anonymous');

    case 'ClassExpression':
      return node.id
        ? phrase('expr.class', { name: identifier(node.id.name) })
        : phrase('expr.class.anonymous');

    case 'UnaryExpression': {
      const id = UNARY_OPERATORS[node.operator];
      return id
        ? phrase(id, { value: describeExpression(node.argument, ctx) })
        : ctx.fallback(node);
    }

    case 'UpdateExpression':
      return phrase(node.operator === '++' ? 'expr.update.increment' : 'expr.update.decrement', {
        target: describeExpression(node.argument, ctx),
      });

    case 'BinaryExpression': {
      const left = describeExpression(node.left, ctx);
      const right = describeExpression(node.right, ctx);
      const id = BINARY_OPERATORS[node.operator];
      return id
        ? phrase(id, { left, right })
        : phrase('op.generic', { left, right, operator: node.operator });
    }

    case 'LogicalExpression': {
      const id = LOGICAL_OPERATORS[node.operator] ?? 'op.and';
      return phrase(id, {
        left: describeExpression(node.left, ctx),
        right: describeExpression(node.right, ctx),
      });
    }

    case 'AssignmentExpression': {
      const target = describeExpression(node.left, ctx);
      const value = describeExpression(node.right, ctx);
      const id = ASSIGN_OPERATORS[node.operator];
      return id
        ? phrase(id, { target, value })
        : phrase('expr.assign.compound', { target, value, operator: node.operator });
    }

    case 'ConditionalExpression':
      return phrase('expr.ternary', {
        test: describeExpression(node.test, ctx),
        yes: describeExpression(node.consequent, ctx),
        no: describeExpression(node.alternate, ctx),
      });

    case 'SpreadElement':
    case 'RestElement':
      return phrase('expr.spread', { value: describeExpression(node.argument, ctx) });

    case 'SequenceExpression':
      return phrase('expr.sequence', {
        items: node.expressions.map((expression) => describeExpression(expression, ctx)),
      });

    case 'JSXElement':
    case 'JSXFragment':
      return phrase('expr.jsx', { code: collapse(ctx.slice(node)) });

    default:
      return ctx.fallback(node);
  }
}

function describeMember(
  node: t.MemberExpression | t.OptionalMemberExpression,
  ctx: DescribeContext,
): Phrase {
  const object = describeExpression(node.object, ctx);

  if (node.computed) {
    // `a["b"]` reads better as a named field than as an index.
    if (node.property.type === 'StringLiteral') {
      return phrase('expr.member', { object, name: identifier(node.property.value) });
    }
    return phrase('expr.index', { object, index: describeExpression(node.property, ctx) });
  }

  if (node.property.type === 'Identifier') {
    const known = MEMBER_ACCESS.get(node.property.name);
    if (known) return phrase(known, { object });
  }

  const name = nameOf(node.property, ctx);
  return node.type === 'OptionalMemberExpression'
    ? phrase('expr.member.optional', { object, name })
    : phrase('expr.member', { object, name });
}

function describeCall(
  node: t.CallExpression | t.OptionalCallExpression | t.NewExpression,
  ctx: DescribeContext,
): Phrase {
  const args = node.arguments.map((argument) => describeExpression(argument, ctx));
  const callee = node.callee;

  if (node.type === 'NewExpression') {
    const target = describeExpression(callee, ctx);
    return args.length === 0
      ? phrase('expr.new.noArgs', { callee: target })
      : phrase('expr.new', { callee: target, args, count: args.length });
  }

  if (args.length > 0 && callee.type === 'Identifier') {
    const known = GLOBAL_CALLS.get(callee.name);
    if (known) return phrase(known, { args, count: args.length });
  }

  if (
    (callee.type === 'MemberExpression' || callee.type === 'OptionalMemberExpression') &&
    !callee.computed &&
    callee.property.type === 'Identifier'
  ) {
    const method = callee.property.name;
    const namespaced =
      callee.object.type === 'Identifier' ? `${callee.object.name}.${method}` : null;

    if (args.length > 0) {
      if (namespaced) {
        const known = NAMESPACE_CALLS.get(namespaced);
        if (known) return phrase(known, { args, count: args.length });
      }
      const known = METHOD_CALLS.get(method);
      if (known) {
        return phrase(known, {
          object: describeExpression(callee.object, ctx),
          args,
          count: args.length,
        });
      }
    } else {
      if (namespaced) {
        const known = NAMESPACE_CALLS_NO_ARGS.get(namespaced);
        if (known) return phrase(known);
      }
      const known = METHOD_CALLS_NO_ARGS.get(method);
      if (known) return phrase(known, { object: describeExpression(callee.object, ctx) });
    }

    const object = describeExpression(callee.object, ctx);
    const name = identifier(method);
    return args.length === 0
      ? phrase('expr.method.noArgs', { object, name })
      : phrase('expr.method', { object, name, args, count: args.length });
  }

  const target = describeExpression(callee, ctx);
  return args.length === 0
    ? phrase('expr.call.noArgs', { callee: target })
    : phrase('expr.call', { callee: target, args, count: args.length });
}

/** `{ count, params }` — the pair every function-shaped message expects. */
export function paramShape(
  params: readonly t.Node[] | null | undefined,
  ctx: DescribeContext,
): { count: number; params: Phrase[] } {
  const list = params ?? [];
  return { count: list.length, params: list.map((param) => describeParam(param, ctx)) };
}

export function describeParam(node: t.Node, ctx: DescribeContext): Phrase {
  switch (node.type) {
    case 'TSParameterProperty':
      return describeParam(node.parameter, ctx);

    case 'Identifier': {
      const name = identifier(node.name);
      if (!node.typeAnnotation) return phrase('param', { name });
      return phrase(node.optional ? 'param.optional' : 'param.typed', {
        name,
        type: typeClause(node, 'typeAnnotation', ctx),
      });
    }

    case 'AssignmentPattern':
      return phrase('param.default', {
        name: describeParam(node.left, ctx),
        value: describeExpression(node.right, ctx),
      });

    case 'RestElement':
      return phrase('param.rest', { name: bindingNames(node.argument, ctx) });

    case 'ObjectPattern':
    case 'ArrayPattern':
      return phrase('param.destructured', { names: bindingNames(node, ctx) });

    default:
      return ctx.fallback(node);
  }
}
