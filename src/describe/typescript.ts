import type * as t from '@babel/types';
import { identifier, phrase, type Phrase } from '../phrase.js';
import { DescribeContext, nameOf, typeClause } from './context.js';
import { describeExpression, paramShape } from './expressions.js';
import { describeStatements } from './statements.js';

const TYPESCRIPT_STATEMENTS = new Set([
  'TSInterfaceDeclaration',
  'TSTypeAliasDeclaration',
  'TSEnumDeclaration',
  'TSModuleDeclaration',
  'TSImportEqualsDeclaration',
  'TSExportAssignment',
]);

export function isTypeScriptStatement(node: t.Node): boolean {
  return TYPESCRIPT_STATEMENTS.has(node.type);
}

/** Message keys the TypeScript walker can emit, for the catalogue completeness test. */
export function typeScriptMessageIds(): string[] {
  return [
    'ts.interface',
    'ts.interface.extends',
    'ts.property',
    'ts.property.optional',
    'ts.method',
    'ts.index',
    'ts.typeAlias',
    'ts.enum',
    'ts.enum.member',
    'ts.enum.member.auto',
    'ts.module',
    'ts.importEquals',
    'ts.exportAssignment',
  ];
}

export function describeTypeScript(node: t.Node, ctx: DescribeContext): Phrase[] {
  switch (node.type) {
    case 'TSInterfaceDeclaration': {
      const name = identifier(node.id.name);
      const members = node.body.body.map((member) => describeTypeMember(member, ctx));
      const parents = (node.extends ?? []).map((parent) => ctx.type(parent.expression));

      return [
        parents.length > 0
          ? phrase('ts.interface.extends', { name, parents }, members)
          : phrase('ts.interface', { name }, members),
      ];
    }

    case 'TSTypeAliasDeclaration':
      return [
        phrase('ts.typeAlias', {
          name: identifier(node.id.name),
          type: ctx.type(node.typeAnnotation),
        }),
      ];

    case 'TSEnumDeclaration':
      return [
        phrase(
          'ts.enum',
          { name: identifier(node.id.name) },
          node.body.members.map((member) =>
            member.initializer
              ? phrase('ts.enum.member', {
                  name: nameOf(member.id, ctx),
                  value: describeExpression(member.initializer, ctx),
                })
              : phrase('ts.enum.member.auto', { name: nameOf(member.id, ctx) }),
          ),
        ),
      ];

    case 'TSModuleDeclaration': {
      const body = node.body;
      const children =
        body && body.type === 'TSModuleBlock' ? describeStatements(body.body, ctx) : [];
      return [phrase('ts.module', { name: nameOf(node.id, ctx) }, children)];
    }

    case 'TSImportEqualsDeclaration':
      return [
        phrase('ts.importEquals', {
          name: identifier(node.id.name),
          source: ctx.type(node.moduleReference),
        }),
      ];

    case 'TSExportAssignment':
      return [phrase('ts.exportAssignment', { value: describeExpression(node.expression, ctx) })];

    default:
      return [phrase('statement', { value: ctx.fallback(node) })];
  }
}

function describeTypeMember(node: t.TSTypeElement, ctx: DescribeContext): Phrase {
  switch (node.type) {
    case 'TSPropertySignature': {
      return phrase(node.optional ? 'ts.property.optional' : 'ts.property', {
        name: nameOf(node.key, ctx),
        type: typeClause(node, 'typeAnnotation', ctx),
      });
    }

    case 'TSMethodSignature':
      return phrase('ts.method', {
        name: nameOf(node.key, ctx),
        ...paramShape(node.params, ctx),
        returns: typeClause(node, 'returnType', ctx),
      });

    case 'TSIndexSignature': {
      const key = node.parameters[0];
      return phrase('ts.index', {
        key: key ? nameOf(key, ctx) : phrase('fmt.anonymous'),
        type: typeClause(node, 'typeAnnotation', ctx),
      });
    }

    default:
      return phrase('statement', { value: ctx.fallback(node) });
  }
}
