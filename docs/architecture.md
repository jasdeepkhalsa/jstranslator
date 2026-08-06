# Architecture

Three stages. Each one is independently testable, and only the last knows any human
language.

```
source ──parse──► syntax tree ──describe──► phrase tree ──render──► text
```

## 1. Parse — `src/parse.ts`

A thin wrapper over `@babel/parser`. Two things worth knowing:

**Syntax flavour is chosen, not guessed at parse time.** TypeScript and JSX cannot both
be enabled for a `.ts` file: `<T>x` is a type assertion there and an opening element in
`.tsx`. `detectSyntax()` picks from the filename; `--syntax` and the `syntax` option
override it.

**Errors are recovered from where possible.** `errorRecovery: true` means a stray extra
token still produces a usable tree, and `parseSource()` reports what it recovered from in
`errors`. Input that Babel genuinely cannot make sense of still throws — the playground
shows the message rather than pretending.

Top-level `await` and stray `return` are allowed, because people paste fragments.

## 2. Describe — `src/describe/`

Walks the tree and emits **phrases**. A phrase names what was said and supplies the
moving parts. It contains no prose:

```ts
interface Phrase {
  id: string;                            // message key
  values?: Record<string, PhraseValue>;  // placeholders, possibly nested phrases
  children?: Phrase[];                   // nested statements, indented when rendered
  flat?: boolean;                        // opt out of list bracketing
}
```

Split across four files:

| File | Handles |
| --- | --- |
| `statements.ts` | declarations, control flow, classes, modules |
| `expressions.ts` | everything that produces a value, plus operator tables |
| `typescript.ts` | `interface`, `type`, `enum`, `declare module` |
| `builtins.ts` | the lookup tables for well-known APIs |

### Two rules that shape the output

**Statement position versus value position.** The same call reads differently depending on
where it sits. `f()` on its own line is "Call `f`."; nested in `const x = f()` it is "the
result of calling `f`". `STATEMENT_FORMS` in `statements.ts` lists the phrase ids that
have a `.statement` sibling, and `asStatement()` swaps the id when the expression is the
whole statement.

**Known APIs beat generic descriptions.** `builtins.ts` maps `console.log` to
`api.console.log`, `.filter(…)` to `api.method.filter`, and so on. The tables are split by
arity, because `sort()` and `sort(byName)` need different sentences. Anything unlisted
falls through to `expr.call` / `expr.method`.

### It never throws

Any node type without a case falls back to `ctx.fallback(node)`, which quotes the original
source through `fmt.code`. Worst case the tool says "here is the code I could not describe"
rather than crashing on a file it has not seen before.

## 3. Render — `src/render.ts`

Walks the phrase tree with a resolved catalogue.

- Values resolve depth-first: nested phrases become strings before the parent's message is
  formatted.
- Messages are ICU, compiled with `intl-messageformat` and cached per key.
- `children` render one indent level deeper.
- Lists join with the catalogue's `conjunction` (see below).

### Bracketing

A list item that is deep enough to contain its own sub-clauses gets wrapped in the
`fmt.nested` message — brackets by default. Without it, `reduce(fn, 0)` renders as
"…using a short function that adds `sum` and `item` and 0", where the reader cannot tell
that the `0` is a separate argument.

Items that are already self-delimiting set `flat: true` and skip this — the clauses of a
`for` header each open with their own word, so bracketing them only adds noise.

### Sentence case

Only applied when the line starts with a lowercase letter. A line opening with a marked-up
identifier (`` `total` is 0 ``) starts with a backtick, so it is left alone rather than
having the identifier itself rewritten. Catalogues for scripts without case set
`"sentenceCase": false`.

### Why the catalogue owns the conjunction

`Intl.ListFormat` looks like the right answer, and it is — when the runtime has CLDR data
for the locale. Runtimes ship varying ICU subsets, and one without list patterns for `pa`
silently returns English "and", which is very visible in the middle of a Punjabi sentence.
Every built-in catalogue therefore sets `conjunction` explicitly, and a test enforces it.
`intlLocale` still drives plural rules, where the fallback behaviour is safe.

## Catalogues — `src/catalog.ts`, `locales/`

`resolveCatalog()` walks the `extends` chain and flattens it into one message table,
nearest layer winning. That is what keeps dialect files small: `sco.json` restates ~70
messages and inherits the other ~160.

The JSON lives in `locales/` at the repo root rather than under `src/`, so it is easy to
find and edit without reading any TypeScript. `src/json.d.ts` declares the module shape
instead of using `resolveJsonModule`, which keeps the declaration output flat — the note
in that file explains why.

Catalogues are imported statically, so the whole library works in a browser with no
filesystem access. Vite inlines them at build time.

## Testing

- **In-source tests** (`if (import.meta.vitest)`) sit next to the code they cover and are
  stripped from the build by a `define` in `vite.config.ts`.
- **`test/catalogues.test.ts`** checks completeness in both directions — every emittable
  message exists in `en-GB`, and every message in every dialect is a real key — plus that
  each message compiles as ICU and each locale has working plural rules.
- **`test/translate.test.ts`** runs a kitchen-sink file containing every supported
  construct through every locale and asserts there are no unrendered placeholders, then
  snapshots the worked examples.

Describe-stage tests assert phrase-tree *shape*, not wording, so rewording a message never
breaks them.
