/**
 * Locale catalogues live in `locales/` at the repo root, outside `src`.
 *
 * Letting `resolveJsonModule` pull them into the TypeScript program would make
 * the repo root the common source directory, so declaration output would land in
 * `dist/src/` instead of `dist/`. Declaring the module shape instead keeps the
 * emit layout flat; `src/locales/index.ts` casts each import to `Catalog`, and
 * `test/catalogues.test.ts` checks the real shape at runtime.
 */
declare module '*.json' {
  const value: unknown;
  export default value;
}
