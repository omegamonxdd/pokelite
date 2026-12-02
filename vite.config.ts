import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';

/**
 * Endpoint exclusivo de desarrollo: el editor escribe el JSON directamente en
 * content/rooms/. No se incluye en el build de producción.
 */
function roomEditorSavePlugin(): Plugin {
  return {
    name: 'pokeisaac-room-editor-save',
    configureServer(server) {
      server.middlewares.use('/__room-editor/save', (request, response, next) => {
        if (request.method !== 'POST') {
          next();
          return;
        }

        let body = '';
        request.on('data', (chunk: Buffer | string) => {
          body += chunk.toString();
          if (body.length > 1_000_000) {
            request.destroy();
          }
        });
        request.on('end', async () => {
          try {
            const payload = JSON.parse(body) as { fileName?: unknown; content?: unknown };
            if (
              typeof payload.fileName !== 'string' ||
              !/^[a-z0-9-]+\.json$/.test(payload.fileName) ||
              typeof payload.content !== 'string'
            ) {
              response.statusCode = 400;
              response.end('Solicitud inválida');
              return;
            }

            const directory = resolve(process.cwd(), 'content/rooms');
            const id = (JSON.parse(payload.content) as { id?: unknown }).id;
            const files = await readdir(directory).catch(() => [] as string[]);
            for (const file of files.filter((name) => name.endsWith('.json') && name !== payload.fileName)) {
              const existing = JSON.parse(
                await readFile(resolve(directory, file), 'utf8'),
              ) as { id?: unknown };
              if (existing.id === id) {
                response.statusCode = 400;
                response.end(`ID repetido: ${String(id)} (${file})`);
                return;
              }
            }
            await mkdir(directory, { recursive: true });
            await writeFile(resolve(directory, payload.fileName), payload.content, 'utf8');
            response.setHeader('Content-Type', 'application/json');
            response.end(JSON.stringify({ ok: true, path: `content/rooms/${payload.fileName}` }));
          } catch (error) {
            response.statusCode = 500;
            response.end(JSON.stringify({ ok: false, error: String(error) }));
          }
        });
      });
    },
  };
}

const sourceDir = (path: string): string => resolve(process.cwd(), path).replace(/\\/g, '/') + '/';

export default defineConfig({
  base: './',
  plugins: [roomEditorSavePlugin()],
  resolve: {
    alias: [
      { find: /^@back\//, replacement: sourceDir('src/back') },
      { find: /^@front\//, replacement: sourceDir('src/front') },
      { find: /^@tools\//, replacement: sourceDir('tools') },
      { find: /^@content\//, replacement: sourceDir('content') },
    ],
  },
  build: {
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
        editor: resolve(process.cwd(), 'editor.html'),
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
  },
});
