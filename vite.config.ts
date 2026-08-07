import { builtinModules } from 'node:module';
import { defineConfig } from 'vitest/config';

/**
 * Library build + test config.
 *
 * The playground has its own config (`vite.demo.config.ts`) so that building the
 * site never drags the Node-only CLI entry point into a browser bundle.
 */
export default defineConfig({
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
    lib: {
      entry: {
        index: 'src/index.ts',
        cli: 'src/cli.ts',
      },
      formats: ['es'],
    },
    rollupOptions: {
      external: [
        '@babel/parser',
        'intl-messageformat',
        ...builtinModules,
        ...builtinModules.map((m) => `node:${m}`),
      ],
      output: { banner: (chunk) => (chunk.name === 'cli' ? '#!/usr/bin/env node' : '') },
    },
  },
  define: {
    // Strips in-source `if (import.meta.vitest)` blocks from production builds.
    'import.meta.vitest': 'undefined',
  },
  test: {
    // In-source tests: write `if (import.meta.vitest) { ... }` right next to the
    // code it covers, no separate file needed. Standalone tests live in test/.
    includeSource: ['src/**/*.ts'],
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
