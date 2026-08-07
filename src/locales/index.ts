import type { Catalog } from '../catalog.js';
import enGB from '../../locales/en-GB.json';
import enIE from '../../locales/en-IE.json';
import enPirate from '../../locales/en-x-pirate.json';
import pa from '../../locales/pa.json';
import paLatn from '../../locales/pa-Latn.json';
import pcm from '../../locales/pcm.json';
import sco from '../../locales/sco.json';

/**
 * The built-in catalogues.
 *
 * Files live in `locales/` at the repo root so they stay easy to find and edit
 * without reading any TypeScript. They are imported statically so the library
 * works unchanged in the browser, with no filesystem access.
 */
export const catalogs: Readonly<Record<string, Catalog>> = {
  'en-GB': enGB as Catalog,
  'en-IE': enIE as Catalog,
  'en-x-pirate': enPirate as Catalog,
  pa: pa as Catalog,
  'pa-Latn': paLatn as Catalog,
  pcm: pcm as Catalog,
  sco: sco as Catalog,
};

export interface LocaleSummary {
  locale: string;
  name: string;
  nativeName: string;
  description: string;
  extends: string | null;
}

export function listLocales(): LocaleSummary[] {
  return Object.values(catalogs)
    .map((catalog) => ({
      locale: catalog.locale,
      name: catalog.name,
      nativeName: catalog.nativeName ?? catalog.name,
      description: catalog.description ?? '',
      extends: catalog.extends ?? null,
    }))
    .sort((a, b) => a.locale.localeCompare(b.locale));
}
