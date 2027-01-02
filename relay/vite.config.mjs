// Builds the two-phone test page: `npx vite build -c relay/vite.config.mjs`, into relay/dist. Dodgy and Field Day have their own build (../vite.config.ts), and never include this one.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { defineConfig } from 'vite';
import { privateIn } from '../src/field/private.ts';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
let out;
/** Which build this is. The relay has to be set up with the same one. */
const BUILD = Date.now().toString(36);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.json': 'application/json' };
const ZIP = new Set(['.html', '.js', '.css', '.svg', '.glb', '.json']);

export default defineConfig({
  root: at('..'),
  base: './',
  publicDir: false,
  define: { __BUILD__: JSON.stringify(BUILD) },
  // It has no saved fields to read, and never Dodgy's own.
  resolve: { alias: [{ find: /^idb-keyval$/, replacement: at('../src/field/idb.ts') }] },
  build: { outDir: at('./dist'), emptyOutDir: true, rolldownOptions: { input: { play: at('../play.html') } } },
  plugins: [
    {
      name: 'two-phones',
      configResolved: (c) => void (out = c.build.outDir),
      transformIndexHtml: {
        order: 'pre',
        handler: (html) =>
          html
            .replace('<title>Play</title>', '<title>Two-phone test</title>\n<link rel="icon" href="./app-icon.svg" />\n<link rel="apple-touch-icon" href="./apple-touch-icon.png" />\n<meta name="mobile-web-app-capable" content="yes" />\n<meta name="apple-mobile-web-app-capable" content="yes" />\n<meta name="robots" content="noindex" />')
            .replace('viewport" content="', 'viewport" content="viewport-fit=cover, ')
            .replace('./src/play/main.ts', './src/play/online/main.ts'),
      },
      generateBundle() {
        for (const f of ['app-icon.svg', 'apple-touch-icon.png', 'banners.webp', 'bunker-wear.webp']) this.emitFile({ type: 'asset', fileName: f, source: readFileSync(at('../public/' + f)) });
      },
      // The relay hands out each file just as it is here, so the big ones are zipped already. list.json says what each one is, with a * for those.
      closeBundle() {
        const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)), list = {};
        for (const f of files) {
          const ext = extname(f), body = readFileSync(f), found = privateIn(body.toString('latin1'));
          if (found.length) throw new Error(`Anyone can read this page's files, and ${f} has ${found.join(', ')}`);
          if (!TYPES[ext]) throw new Error('What is ' + f + '?');
          if (ZIP.has(ext)) writeFileSync(f, gzipSync(body, { level: 9 }));
          list[f.slice(out.length)] = TYPES[ext] + (ZIP.has(ext) ? '*' : '');
        }
        writeFileSync(join(out, 'list.json'), JSON.stringify(list));
        writeFileSync(join(out, 'build.txt'), BUILD);
      },
    },
  ],
});
