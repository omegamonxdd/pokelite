import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

const sourceDir = (path: string): string => resolve(process.cwd(), path).replace(/\\/g, '/') + '/';

export default defineConfig({
  base: './',
  resolve: {
    alias: [
      { find: /^@back\//, replacement: sourceDir('src/back') },
      { find: /^@front\//, replacement: sourceDir('src/front') },
      { find: /^@content\//, replacement: sourceDir('content') },
    ],
  },
  build: {
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
      },
      output: {
        manualChunks: {
          phaser: ['phaser'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // La generación de pisos es pesada: con todos los archivos en paralelo cada
    // test puede superar los 5 s por defecto sin haber fallado.
    testTimeout: 60_000,
  },
});
