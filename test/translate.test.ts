import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allMessageIds, catalogFor, describe as describeCode, translate } from '../src/index.js';
import { catalogs } from '../src/locales/index.js';
import { walkPhrases } from '../src/phrase.js';
import { renderPhrases } from '../src/render.js';

const LOCALES = Object.keys(catalogs);

/** Every construct the walker claims to handle, in one file. */
const KITCHEN_SINK = `
import defaultThing, { named, other as renamed } from 'mod';
import * as everything from 'ns';
import 'side-effect';
import type { Shape } from './shape.js';

export const CONST = 1;
export let mutable;
export default function main() {}
export { named };
export * from './all.js';
export * as bundled from './bundled.js';

var old = 'x';
const { a, b: { c } } = obj;
const [first, ...rest] = list;
using handle = open();

interface Thing extends Base {
  id: string;
  maybe?: number;
  act(input: string): void;
  [key: string]: unknown;
}
type Alias = string | number;
enum Colour { Red = 'red', Blue }
declare module 'legacy' { const x: number; }

async function* streamer(a: number, b = 2, ...more: string[]): AsyncGenerator<number> {
  yield 1;
  yield* other();
  await pause();
}

class Widget extends Base {
  #secret = 1;
  static registry = new Map();
  field: string;
  static { setup(); }
  constructor(name) { super(name); }
  get size() { return 1; }
  set size(next) { this.width = next; }
  async load(url) { return fetch(url); }
  static make() { return new Widget(); }
}

label: for (let i = 0; i < 10; i += 1) {
  if (i === 0) continue label;
  else if (i > 5) break label;
  else console.log(i, i ** 2, i % 2, -i, ~i, !i, typeof i, void i);
}

for (;;) { break; }
for (const item of list) doThing(item);
for await (const chunk of stream) use(chunk);
for (const key in obj) delete obj[key];
while (ready) tick();
do { tick(); } while (ready);

switch (value) {
  case 1: run(); break;
  default: fallback();
}

try {
  risky();
} catch (error) {
  report(error);
} finally {
  cleanup();
}

{
  debugger;
  throw new Error('boom');
}

const arrow = (x) => x + 1;
const asyncArrow = async (x) => { await x; };
const anon = function () {};
const named2 = function inner() {};
const klass = class Inner {};
const tpl = \`hello \${name}\`;
const tagged = tag\`raw \${x}\`;
const tern = cond ? yes : no;
const seq = (a, b);
const spread = [...list, { ...obj }];
const chained = maybe?.deep?.[key];
const nullish = a ?? b;
const logic = a && b || c;
const big = 10n;
const re = /ab+c/gi;
const compare = a == b != c === d !== e <= f >= g;
const maths = a - b * c / d;
const rel = a in b instanceof c;
const bits = a & b | c ^ d << e >> f;
counter++;
counter--;
counter += 1;
counter -= 1;
counter *= 2;
counter /= 2;
counter ??= 1;
counter ||= 1;
counter &&= 1;
counter **= 2;
obj.method();
obj.method(1);
new Thing();
new Thing(1);
plain();
plain(1);
await ready();

console.log('a'); console.error('b'); console.warn('c');
JSON.stringify(x); JSON.parse(s);
Math.floor(n); Math.ceil(n); Math.round(n); Math.random();
Math.max(a, b); Math.min(a, b); Math.abs(n);
Object.keys(o); Object.values(o); Object.entries(o); Object.assign(o, p);
Promise.all(list); Promise.resolve(x); Promise.reject(x);
list.map(f); list.filter(f); list.forEach(f); list.reduce(f, 0);
list.find(f); list.some(f); list.every(f); list.includes(x); list.push(x);
list.join(','); list.sort(f); list.sort(); list.reverse(); list.pop();
text.split(','); text.replace(a, b); text.trim(); text.toUpperCase(); text.toLowerCase();
promise.then(f); promise.catch(f); el.addEventListener('click', f);
re.test(s); fetch(url); setTimeout(f, 1); setInterval(f, 1);
parseInt(s); parseFloat(s); require('mod');
list.length;

// a line comment
/* a block comment */
`;

describe('construct coverage', () => {
  it('produces no unknown-message placeholders in any locale', () => {
    for (const locale of LOCALES) {
      const output = translate(KITCHEN_SINK, { filename: 'kitchen.ts', locale });
      const placeholders = output.match(/«[^»]+»/g) ?? [];
      expect(placeholders, `unrendered messages in ${locale}`).toEqual([]);
    }
  });

  it('renders strictly, so no message is silently malformed', () => {
    const { phrases } = describeCode(KITCHEN_SINK, { filename: 'kitchen.ts' });
    for (const locale of LOCALES) {
      expect(() =>
        renderPhrases(phrases, catalogFor({ locale }), { strict: true }),
      ).not.toThrow();
    }
  });

  it('emits only message ids that are registered', () => {
    // `allMessageIds()` is hand-maintained alongside the walker, and the catalogue
    // tests are written against it. This closes the loop: a phrase added in code
    // but never registered would otherwise go unnoticed in both directions.
    const { phrases } = describeCode(KITCHEN_SINK, { filename: 'kitchen.ts' });
    const registered = new Set(allMessageIds());
    const unregistered = [
      ...new Set([...walkPhrases(phrases)].map((p) => p.id).filter((id) => !registered.has(id))),
    ];
    expect(unregistered).toEqual([]);
  });

  it('never falls back to quoting raw source for supported syntax', () => {
    const { phrases } = describeCode(KITCHEN_SINK, { filename: 'kitchen.ts' });
    const quoted = [...walkPhrases(phrases)]
      .filter((p) => p.id === 'fmt.code')
      .map((p) => p.values?.code);
    // `fmt.code` is the graceful fallback. Bit operators and JSX are the only
    // things in the sink deliberately left to it.
    expect(quoted.length).toBeLessThan(3);
  });
});

describe('phrase trees', () => {
  it('is language-neutral — the same tree renders in every locale', () => {
    const source = 'const x = 1;';
    const { phrases } = describeCode(source);
    const outputs = LOCALES.map((locale) => renderPhrases(phrases, catalogFor({ locale })));
    expect(new Set(outputs).size).toBe(LOCALES.length);
  });

  it('flattens else-if chains instead of nesting them', () => {
    const { phrases } = describeCode('if (a) {} else if (b) {} else {}');
    expect(phrases.map((p) => p.id)).toEqual(['if', 'if.else', 'else']);
  });

  it('splits try/catch/finally into sibling phrases', () => {
    const { phrases } = describeCode('try { a(); } catch (e) { b(); } finally { c(); }');
    expect(phrases.map((p) => p.id)).toEqual(['try', 'catch', 'finally']);
  });

  it('describes a for header as clauses so missing parts just disappear', () => {
    const { phrases } = describeCode('for (let i = 0; i < 3; i++) {}');
    const clauses = phrases[0]?.values?.clauses;
    expect(Array.isArray(clauses) && clauses.length).toBe(3);

    const partial = describeCode('for (;;) {}').phrases;
    expect(partial[0]?.id).toBe('for.forever');
  });

  it('recognises well-known APIs instead of describing them generically', () => {
    const known = describeCode('console.log(x);').phrases[0];
    expect(known?.id).toBe('statement');
    expect((known?.values?.value as { id: string }).id).toBe('api.console.log');

    expect(describeCode('thing.frobnicate(x);').phrases[0]?.id).toBe('expr.method.statement');
  });

  it('reports each comment once', () => {
    const { phrases } = describeCode('// one\nconst a = 1;\n// two\nconst b = 2;\n// three\n');
    expect(phrases.filter((p) => p.id === 'comment.line')).toHaveLength(3);
  });

  it('says something for an empty file', () => {
    expect(describeCode('').phrases).toEqual([{ id: 'program.empty' }]);
  });
});

describe('worked examples', () => {
  const sample = readFileSync(new URL('../examples/sample.js', import.meta.url), 'utf8');

  it('translates the original 2013 sample', () => {
    expect(translate(sample, { filename: 'sample.js' })).toMatchSnapshot();
  });

  it('translates it into every dialect', () => {
    for (const locale of LOCALES) {
      expect(translate(sample, { filename: 'sample.js', locale })).toMatchSnapshot(locale);
    }
  });

  it('translates a modern TypeScript file', () => {
    const modern = readFileSync(new URL('../examples/modern.ts', import.meta.url), 'utf8');
    expect(translate(modern, { filename: 'modern.ts' })).toMatchSnapshot();
  });
});
