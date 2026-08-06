import { defineConfig } from 'vite';

/** The web playground. `npm run dev` serves it; `npm run build:demo` bundles it. */
export default defineConfig({
  root: 'demo',
  // Relative base so the built site works from a GitHub Pages project subpath.
  base: './',
  build: {
    target: 'es2022',
    outDir: '../dist-demo',
    emptyOutDir: true,
  },
});
