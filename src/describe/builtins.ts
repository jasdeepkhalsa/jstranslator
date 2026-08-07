/**
 * Well-known APIs get their own message keys.
 *
 * This is where most of the accuracy comes from. A generic description of
 * `console.log(x)` ("ask `console` to `log` with `x`") is technically right and
 * useless; `api.console.log` lets every dialect say "log `x` in the console" —
 * or "shout `x` intae the console" — in its own words.
 *
 * Anything not listed here still works, it just falls back to the generic call
 * and member phrasing. Tables are split by arity because `sort()` and
 * `sort(byName)` need different sentences.
 */

/** `Namespace.method(args)` for a global we recognise. Message takes `{args}`. */
export const NAMESPACE_CALLS: ReadonlyMap<string, string> = new Map([
  ['console.log', 'api.console.log'],
  ['console.info', 'api.console.log'],
  ['console.debug', 'api.console.log'],
  ['console.error', 'api.console.error'],
  ['console.warn', 'api.console.warn'],
  ['JSON.stringify', 'api.json.stringify'],
  ['JSON.parse', 'api.json.parse'],
  ['Math.floor', 'api.math.floor'],
  ['Math.ceil', 'api.math.ceil'],
  ['Math.round', 'api.math.round'],
  ['Math.max', 'api.math.max'],
  ['Math.min', 'api.math.min'],
  ['Math.abs', 'api.math.abs'],
  ['Object.keys', 'api.object.keys'],
  ['Object.values', 'api.object.values'],
  ['Object.entries', 'api.object.entries'],
  ['Object.assign', 'api.object.assign'],
  ['Promise.all', 'api.promise.all'],
  ['Promise.resolve', 'api.promise.resolve'],
  ['Promise.reject', 'api.promise.reject'],
]);

/** `Namespace.method()` with no arguments. Message takes nothing. */
export const NAMESPACE_CALLS_NO_ARGS: ReadonlyMap<string, string> = new Map([
  ['Math.random', 'api.math.random'],
]);

/** `anything.method(args)`, matched on method name. Message takes `{object}` and `{args}`. */
export const METHOD_CALLS: ReadonlyMap<string, string> = new Map([
  ['map', 'api.method.map'],
  ['filter', 'api.method.filter'],
  ['forEach', 'api.method.forEach'],
  ['reduce', 'api.method.reduce'],
  ['find', 'api.method.find'],
  ['some', 'api.method.some'],
  ['every', 'api.method.every'],
  ['includes', 'api.method.includes'],
  ['push', 'api.method.push'],
  ['join', 'api.method.join'],
  ['split', 'api.method.split'],
  ['replace', 'api.method.replace'],
  ['replaceAll', 'api.method.replace'],
  ['sort', 'api.method.sortBy'],
  ['then', 'api.method.then'],
  ['catch', 'api.method.catch'],
  ['addEventListener', 'api.method.addEventListener'],
  ['test', 'api.method.test'],
]);

/** `anything.method()` with no arguments. Message takes `{object}`. */
export const METHOD_CALLS_NO_ARGS: ReadonlyMap<string, string> = new Map([
  ['trim', 'api.method.trim'],
  ['toUpperCase', 'api.method.toUpperCase'],
  ['toLowerCase', 'api.method.toLowerCase'],
  ['sort', 'api.method.sort'],
  ['reverse', 'api.method.reverse'],
  ['pop', 'api.method.pop'],
]);

/** Bare global calls. Message takes `{args}`. */
export const GLOBAL_CALLS: ReadonlyMap<string, string> = new Map([
  ['fetch', 'api.fetch'],
  ['setTimeout', 'api.setTimeout'],
  ['setInterval', 'api.setInterval'],
  ['parseInt', 'api.parseInt'],
  ['parseFloat', 'api.parseFloat'],
  ['require', 'api.require'],
]);

/** `anything.name` reads worth naming. Message takes `{object}`. */
export const MEMBER_ACCESS: ReadonlyMap<string, string> = new Map([
  ['length', 'api.member.length'],
]);

/** Every message key the builtin tables can emit — used by the catalogue tests. */
export function builtinMessageIds(): string[] {
  return [
    ...new Set([
      ...NAMESPACE_CALLS.values(),
      ...NAMESPACE_CALLS_NO_ARGS.values(),
      ...METHOD_CALLS.values(),
      ...METHOD_CALLS_NO_ARGS.values(),
      ...GLOBAL_CALLS.values(),
      ...MEMBER_ACCESS.values(),
    ]),
  ].sort();
}
