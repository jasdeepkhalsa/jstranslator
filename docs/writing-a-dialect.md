# Writing a dialect

One JSON file. No code.

## The short version

1. Copy an existing small one — `locales/en-x-pirate.json` is the shortest.
2. Rename it to your BCP-47 tag, e.g. `locales/cy.json` for Welsh.
3. Register it in `src/locales/index.ts` (two lines).
4. `npm test` tells you if anything is wrong.
5. `npm run dev` to see it live.

## The file

```jsonc
{
  "locale": "cy",                  // must match the filename
  "name": "Welsh",                 // English name
  "nativeName": "Cymraeg",         // shown in the playground picker
  "description": "…",
  "extends": "en-GB",              // where unlisted messages come from
  "intlLocale": "cy",              // tag used for plural rules
  "sentenceCase": true,            // capitalise the first letter of each line
  "conjunction": "a",              // word before the last list item
  "messages": {
    "declare.const": "Gosod {name} yn {value}."
  }
}
```

Only `en-GB` sets `"extends": null` and has to be complete. Everything else inherits, so
your file only needs the messages you actually want to change.

### `intlLocale`

The tag handed to `Intl` for plural rules. Point it at a language the runtime has CLDR
data for. `sco`, `pcm` and `en-x-pirate` all use `en-GB`, because a tag the runtime does
not know falls back to root — where every plural collapses to the `other` form and
`{count, plural, one {…}}` silently stops working. A test catches this.

### `conjunction`

The word before the final item of a list: "a, b **and** c". Set it. Relying on
`Intl.ListFormat` means a runtime with a trimmed ICU build puts an English "and" in the
middle of your sentence.

## Writing messages

Messages are [ICU MessageFormat](https://formatjs.io/docs/core-concepts/icu-syntax/).
Placeholders are already-rendered text — you never see the AST.

### Plurals

```jsonc
"expr.array": "a list of {count, plural, one {one thing: {items}} other {# things: {items}}}"
```

`#` is the count. Nested placeholders inside a plural branch are fine.

### Optional clauses

Several messages get a value that is either real text or the literal string `none`. Switch
on it to make a clause appear or disappear, instead of needing two message keys:

```jsonc
"declare.const": "Fix {name} as {value}{type, select, none {} other {, of type {type}}}."
```

- `const x = 1` → "Fix `x` as 1."
- `const x: number = 1` → "Fix `x` as 1, of type `number`."

`{type}` is used both as the selector and as the value inside the branch. That is normal
ICU. The same pattern applies to `{returns}` on function and method messages, and to
`{async}`, which is the literal `yes` or `no`.

### Word order is yours

Placeholders can go anywhere. Punjabi puts the source before the verb:

```jsonc
"import.default": "{source} ਵਿੱਚੋਂ {name} ਲਿਆਓ।"
```

Full stops, colons and brackets are part of the message too. Messages ending in `:`
introduce an indented block; keep that punctuation or the output stops reading as an
outline.

### Apostrophes

ICU treats `'` as an escape only before `{`, `}` or `#`. `"{object}'s {name}"` is fine.
If you ever need a literal brace, write `'{'`.

## Choosing what to override

Ordered by how often they show up in real code. Around forty messages gets you a dialect
that feels complete:

| Group | Keys |
| --- | --- |
| Declarations | `declare.const`, `declare.let`, `declare.var`, `declare.let.empty` |
| Functions | `declare.function`, `declare.function.async`, `class.method` |
| Control flow | `if`, `if.else`, `else`, `for.of`, `for.in`, `while`, `try`, `catch` |
| Flow out | `return`, `return.empty`, `break`, `continue`, `throw` |
| Console | `api.console.log`, `api.console.error`, `api.console.warn` |
| Literals | `lit.true`, `lit.false`, `lit.null`, `lit.string`, `expr.array` |
| Comparisons | `op.strictEquals`, `op.lessThan`, `op.greaterThan` |
| Calls | `expr.call.statement`, `expr.method.statement`, `expr.call` |
| Comments | `comment.line`, `comment.block` |

[docs/message-keys.md](message-keys.md) lists all of them.

## Statement form versus value form

Some expressions have two messages, because English (and probably your language) wants
different grammar depending on position:

| Key | Used when | Example wording |
| --- | --- | --- |
| `expr.call` | nested in something else | "the result of calling `f` with `x`" |
| `expr.call.statement` | the whole statement | "Call `f` with `x`." |

The same pairing exists for `expr.method`, `expr.new` and `expr.await`. Note that the
`.statement` forms carry their own full stop; the nested forms do not.

The same idea applies to the API messages. Ones that produce a value read best as noun
phrases ("the parts of `list` that match …"), while side-effecting ones read best as verbs
("add `x` to the end of `list`"). Follow whichever your language prefers — nothing in the
code depends on it.

## What the tests check

- Every key you write must be a real message key. Typos fail rather than silently doing
  nothing.
- Every message must compile as ICU.
- Your chain must resolve to a complete table.
- Your `intlLocale` must have real plural data.
- Your catalogue must set a `conjunction`.

Run `npm test`. If you added a locale, `npx vitest run -u` refreshes the example snapshots.
