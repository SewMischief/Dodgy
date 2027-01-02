import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync, renameSync } from 'node:fs';
import type { Plugin } from 'vite';
import { privateIn } from './src/field/private.ts';
import { DECK_CACHE, DECK_DATA_CACHE } from './src/lib/offlineCaches.ts';
import { RELEASE } from './src/lib/version.ts';

// The app is served from https://sewmischief.github.io/Dodgy/ (the repo name, capital D).
// Relative paths keep it working whatever the folder name is.
// When this code was committed, as the app version every saved copy carries (src/lib/version.ts). UTC, so it sorts. Not
// the time it's built: then building the same code again would be a new version for everyone.
const built = new Date(execFileSync('git', ['log', '-1', '--format=%cI'], { encoding: 'utf8' }).trim()).toISOString();
const APP_VERSION = `${built.slice(0, 10).replace(/-/g, '.')}.${built.slice(11, 16).replace(':', '')}`;

/**
 * Field Day, the public field program (Goldy, Dec 17): the same code, built a second time with only Fields switched
 * on (`npm run build:field`, into dist-field/). The SewMischief/fieldday repo builds it from this repo's main and
 * publishes it at https://sewmischief.github.io/fieldday/, with its own name, offline copy, and saved data.
 * Nothing from public/ goes with it except the icons, the banners, the bunkers' wear, the bunker logos, and the 2026 NXL field pictures (the underlay's World Cup example
 * and NXL layouts; Goldy, Dec 20: they were missing, so they opened on no device). No team pictures, deck, or voice.
 */
const NXL_MAPS = readdirSync(new URL('./public/maps/nxl-2026/', import.meta.url)).map((f) => 'maps/nxl-2026/' + f);
const LOGOS = readdirSync(new URL('./public/logos/', import.meta.url)).map((f) => 'logos/' + f);
const FIELD_FILES = ['favicon.svg', 'app-icon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'banners.webp', 'bunker-wear.webp', ...LOGOS, ...NXL_MAPS];
function fieldFiles(): Plugin {
  return {
    name: 'dodgy-field-files',
    generateBundle() {
      for (const f of FIELD_FILES) this.emitFile({ type: 'asset', fileName: f, source: readFileSync(new URL('./public/' + f, import.meta.url)) });
    },
    // field.html is the program's front page. A build that stopped has none, and says why itself.
    writeBundle() {
      renameSync(new URL('./dist-field/field.html', import.meta.url), new URL('./dist-field/index.html', import.meta.url));
    },
  };
}

/** Stops Field Day's build when anything private is in its files (src/field/private.ts). */
function nothingPrivate(): Plugin {
  return {
    name: 'dodgy-nothing-private',
    generateBundle: {
      // Last, so the pages themselves are in there.
      order: 'post',
      handler(_options, files) {
        const found = Object.values(files).flatMap((f) => privateIn(f.type === 'chunk' ? f.code : Buffer.from(f.source).toString('latin1')).map((w) => `${w} (${f.fileName})`));
        if (found.length) this.error(`Anyone can read Field Day's files, and these are in them: ${found.join(', ')}`);
      },
    },
  };
}

/** Font files not in the offline copy (Lexend's accent letters, Public Sans): kept the first time they are used. */
const FONT_CACHE = { urlPattern: /\/assets\/[^/]+\.woff2$/, handler: 'CacheFirst' as const, options: { cacheName: 'fonts', expiration: { maxEntries: 8 } } };

/**
 * A first visit's offline copy of Field Day comes in one file at a time, while the visitor is already looking around. So it comes in the order
 * things get opened, and whatever is opened next is often here already. The rulebooks and the field pictures, which few people open, are last.
 */
const FIRST = [
  /^index\.html$|\/(field|fonts|layout|invert)-/,
  /\/(Editor|BunkerIcon|breakoutPlay|drill|scene3d|View3D|realBlockers|fogGround|sound)-|^(banners|bunker-wear)\./, // a field, in 2D and 3D
  /^play\.html$|\/(play|game|model|players)-/,
  /\.glb$/, // Play's players
];
const LAST = /\/(w?nxl-|RulesScreen|jsQR)|\.jpg$/;
function inOrder<T extends { url: string }>(files: T[]) {
  const place = ({ url }: T) => {
    const i = FIRST.findIndex((r) => r.test(url));
    return LAST.test(url) ? FIRST.length + 1 : i < 0 ? FIRST.length : i;
  };
  return { manifest: [...files].sort((a, b) => place(a) - place(b)), warnings: [] };
}

/** The release number on its own, so a device with a new version waiting can say which (src/lib/update.ts). */
function releaseFile(): Plugin {
  return {
    name: 'dodgy-release',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'release.txt', source: RELEASE });
    },
  };
}

/** Play's page asks for the whole game at once. Without this, each file was asked for only after the one before it had come in and run. */
function gameAtOnce(): Plugin {
  return {
    name: 'dodgy-game-at-once',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle, path }) {
        if (!bundle || !path.endsWith('play.html')) return;
        const files = new Set<string>();
        const add = (name: string) => {
          const c = bundle[name];
          if (c?.type !== 'chunk' || files.has(name)) return;
          files.add(name);
          c.imports.forEach(add);
        };
        for (const c of Object.values(bundle)) if (c.type === 'chunk' && /\/src\/play\/(game\.js|model\.ts)$/.test(c.facadeModuleId ?? '')) add(c.fileName);
        return [...files].filter((f) => !html.includes(f)).map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: './' + f }, injectTo: 'head' as const }));
      },
    },
  };
}

const field = defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  publicDir: false,
  resolve: {
    // Every saved-data call goes to the field program's own database (src/field/idb.ts), never Dodgy's.
    alias: [{ find: /^idb-keyval$/, replacement: fileURLToPath(new URL('./src/field/idb.ts', import.meta.url)) }],
  },
  build: {
    outDir: 'dist-field',
    emptyOutDir: true,
    rolldownOptions: {
      // Play is its own page too, so its three.js and bunker shapes are the same files the field uses.
      input: { field: fileURLToPath(new URL('./field.html', import.meta.url)), play: fileURLToPath(new URL('./play.html', import.meta.url)) },
      output: { chunkFileNames: (c) => (c.moduleIds.some((id) => /[\\/]node_modules[\\/]@?firebase[\\/]/.test(id)) ? 'assets/firebase-[hash].js' : 'assets/[name]-[hash].js') },
    },
  },
  plugins: [
    react(),
    fieldFiles(),
    releaseFile(),
    gameAtOnce(),
    nothingPrivate(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Field Day',
        short_name: 'Field Day',
        description: 'Build a paintball layout, walk it in 3D, and plan it.',
        theme_color: '#f3ede1',
        background_color: '#f3ede1',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        cacheId: 'fieldday',
        clientsClaim: true, // as in Dodgy, below
        // Online sync is parked, so its code is never fetched. Play's files are stored too, so Play works offline
        // without being opened first, as in Dodgy (Goldy, Dec 24); they load into memory only when Play opens.
        globIgnores: ['**/firebase-*.js'],
        // Lexend (the app font) is stored for offline; the accent-letter file and Public Sans are kept once first used.
        // So is the whole 2026 season of NXL underlays (Goldy, Dec 22), ~600 KB.
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}', 'assets/*.glb', 'assets/lexend-latin-wght-*.woff2', 'banners.webp', 'bunker-wear.webp', 'logos/*.webp', 'maps/nxl-2026/*.jpg'],
        manifestTransforms: [inOrder],
        runtimeCaching: [FONT_CACHE],
      },
    }),
  ],
});

const dodgy = defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  // The voice worker (src/track/listen) is its own module file, fetched only the first time the mic is used.
  worker: { format: 'es' },
  build: {
    rolldownOptions: {
      // The watcher page (Plan B step 8) is its own small page, so fans don't load the whole app. So is Play (src/play).
      input: { main: fileURLToPath(new URL('./index.html', import.meta.url)), watch: fileURLToPath(new URL('./watch.html', import.meta.url)), play: fileURLToPath(new URL('./play.html', import.meta.url)) },
      output: {
        // Name the online-sync code so the offline copy can leave it out while online mode is parked.
        // The same goes for the PDF reader (rules/upload.ts).
        chunkFileNames: (c) => (c.moduleIds.some((id) => /[\\/]node_modules[\\/]@?firebase[\\/]/.test(id)) ? 'assets/firebase-[hash].js' : c.moduleIds.some((id) => id.includes('pdfjs-dist')) ? 'assets/pdf-reader-[hash].js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  plugins: [
    react(),
    releaseFile(),
    gameAtOnce(),
    VitePWA({
      // A new version waits until the app says it may update (src/lib/update.ts): never mid-event.
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png', 'favicon.svg', 'app-icon.svg'],
      manifest: {
        name: 'Dodgy',
        short_name: 'Dodgy',
        description: 'Coaching app for the Seattle Uprising',
        theme_color: '#0b1d2a',
        background_color: '#0b1d2a',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The first visit uses the offline copy too, as soon as it's in. Without this, a part not opened yet came from the
        // web until the next visit, so with no signal, or the old files gone after an update, it couldn't open (Dec 29).
        clientsClaim: true,
        // Lexend (the app font) is stored for offline; the accent-letter file and Public Sans are kept once first used.
        globPatterns: ['**/*.{js,css,html,png,jpg,svg,webmanifest}', 'assets/*.glb', 'assets/lexend-latin-wght-*.woff2', 'banners.webp', 'bunker-wear.webp', 'logos/*.webp', 'teams/*.webp'],
        // Online sync is parked (PR 32): don't store its 600 KB on the iPad. It still loads from the web if switched on.
        // Play's files are stored, so it works offline without being opened first (Goldy, Dec 23). They still load into
        // memory only when Play opens.
        // The physics deck (~24 MB of slides and films) and the voice model (~93 MB) are fetched when used, or all at
        // once by Your profile › Save everything for offline (src/lib/offline.ts). Each has its own cache, never the
        // app's, so app updates don't fetch them again.
        // /Dodgy/field/ is only the moved-away notice for Field Day's old address (public/field/), never Dodgy.
        navigateFallbackDenylist: [/\/field\//],
        globIgnores: ['field/**', '**/firebase-*.js', '**/pdf-reader-*.js', '**/jungleCatsPhotos-*.js', 'deck/**', 'voice/**'],
        runtimeCaching: [
          FONT_CACHE,
          {
            // Slides and films carry the package version (?v=v5.1), so a new deck replaces them. Safari asks for films in pieces.
            urlPattern: /\/deck\/.+\.(webp|mp4)(\?.*)?$/,
            handler: 'CacheFirst',
            options: { cacheName: DECK_CACHE, rangeRequests: true, expiration: { maxEntries: 200 } },
          },
          {
            urlPattern: /\/deck\/.+\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: DECK_DATA_CACHE, expiration: { maxEntries: 4 } },
          },
        ],
      },
    }),
  ],
});

export default defineConfig(({ mode }) => (mode === 'field' ? field : dodgy));
