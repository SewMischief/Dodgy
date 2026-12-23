import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync, renameSync } from 'node:fs';
import type { Plugin } from 'vite';

// The app is served from https://sewmischief.github.io/Dodgy/ (the repo name, capital D).
// Relative paths keep it working whatever the folder name is.
// The build time, as the app version every saved copy carries (src/lib/version.ts). UTC, so it sorts.
const built = new Date().toISOString();
const APP_VERSION = `${built.slice(0, 10).replace(/-/g, '.')}.${built.slice(11, 16).replace(':', '')}`;

/**
 * Field Day, the public field program (Goldy, Dec 17): the same code, built a second time with only Fields switched
 * on (`npm run build:field`, into dist-field/). The SewMischief/fieldday repo builds it from this repo's main and
 * publishes it at https://sewmischief.github.io/fieldday/, with its own name, offline copy, and saved data.
 * Nothing from public/ goes with it except the icons, the banners, Play's player, and the 2026 NXL field pictures (the underlay's World Cup example
 * and NXL layouts; Goldy, Dec 20: they were missing, so they opened on no device). No team pictures, deck, or voice.
 */
const NXL_MAPS = readdirSync(new URL('./public/maps/nxl-2026/', import.meta.url)).map((f) => 'maps/nxl-2026/' + f);
const FIELD_FILES = ['favicon.svg', 'app-icon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'banners.webp', 'play/player.glb', ...NXL_MAPS];
function fieldFiles(): Plugin {
  return {
    name: 'dodgy-field-files',
    generateBundle() {
      for (const f of FIELD_FILES) this.emitFile({ type: 'asset', fileName: f, source: readFileSync(new URL('./public/' + f, import.meta.url)) });
    },
    // field.html is the program's front page.
    closeBundle() {
      renameSync(new URL('./dist-field/field.html', import.meta.url), new URL('./dist-field/index.html', import.meta.url));
    },
  };
}

/** Font files not in the offline copy (Lexend's accent letters, Public Sans): kept the first time they are used. */
const FONT_CACHE = { urlPattern: /\/assets\/[^/]+\.woff2$/, handler: 'CacheFirst' as const, options: { cacheName: 'fonts', expiration: { maxEntries: 8 } } };

/** Play's physics, animated player, and opponents: fetched the first time Play opens, then kept for offline. `own` keeps an app's copies apart from another's at the same address. */
const playCache = (own = '') => [
  { urlPattern: /\/assets\/(physics|avatar|opponents)-[^/]+\.js$/, handler: 'CacheFirst' as const, options: { cacheName: own + 'play-physics', expiration: { maxEntries: 6 } } },
  { urlPattern: /\/play\/[^/]+\.glb$/, handler: 'CacheFirst' as const, options: { cacheName: own + 'play-models', expiration: { maxEntries: 2 } } },
];

const field = defineConfig({
  base: './',
  publicDir: false,
  resolve: {
    // Every saved-data call goes to the field program's own database (src/field/idb.ts), never Dodgy's.
    alias: [{ find: /^idb-keyval$/, replacement: fileURLToPath(new URL('./src/field/idb.ts', import.meta.url)) }],
  },
  build: {
    outDir: 'dist-field',
    emptyOutDir: true,
    rolldownOptions: {
      input: { field: fileURLToPath(new URL('./field.html', import.meta.url)) },
      output: { chunkFileNames: (c) => (c.moduleIds.some((id) => /[\\/]node_modules[\\/]@?firebase[\\/]/.test(id)) ? 'assets/firebase-[hash].js' : 'assets/[name]-[hash].js') },
    },
  },
  plugins: [
    react(),
    fieldFiles(),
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
        // Online sync is parked, so its code is never fetched. Play's comes the first time Play opens (playCache).
        globIgnores: ['**/firebase-*.js', '**/physics-*.js', '**/avatar-*.js', '**/opponents-*.js'],
        // Lexend (the app font) is stored for offline; the accent-letter file and Public Sans are kept once first used.
        // So is the whole 2026 season of NXL underlays (Goldy, Dec 22), ~600 KB.
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}', 'assets/lexend-latin-wght-*.woff2', 'banners.webp', 'maps/nxl-2026/*.jpg'],
        runtimeCaching: [FONT_CACHE, ...playCache('fieldday-')],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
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
      // The watcher page (Plan B step 8) is its own small page, so fans don't load the whole app.
      input: { main: fileURLToPath(new URL('./index.html', import.meta.url)), watch: fileURLToPath(new URL('./watch.html', import.meta.url)) },
      output: {
        // Name the online-sync code so the offline copy can leave it out while online mode is parked.
        chunkFileNames: (c) => (c.moduleIds.some((id) => /[\\/]node_modules[\\/]@?firebase[\\/]/.test(id)) ? 'assets/firebase-[hash].js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  plugins: [
    react(),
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
        // Lexend (the app font) is stored for offline; the accent-letter file and Public Sans are kept once first used.
        globPatterns: ['**/*.{js,css,html,png,jpg,svg,webmanifest}', 'assets/lexend-latin-wght-*.woff2', 'banners.webp'],
        // Online sync is parked (PR 32): don't store its 600 KB on the iPad. It still loads from the web if switched on.
        // Play mode's physics (~1.6 MB zipped), animated player (code ~23 KB zipped, model ~220 KB), and opponents
        // are only fetched the first time Play (or opponents) opens, then kept for offline.
        // The physics deck (Library › Physics deck, ~4 MB of slides, clips, and shot data) is fetched only when opened.
        // Voice (Scout's hold to talk): its worker loads on first use; the model (~96 MB) sits in its own cache
        // ("dodgy-voice-v1", src/track/listen), never in the app's, so app updates don't fetch it again.
        // /Dodgy/field/ is only the moved-away notice for Field Day's old address (public/field/), never Dodgy.
        navigateFallbackDenylist: [/\/field\//],
        globIgnores: ['field/**', '**/firebase-*.js', '**/jungleCatsPhotos-*.js', '**/physics-*.js', '**/avatar-*.js', '**/opponents-*.js', '**/voiceWorker-*.js', 'deck/**', 'voice/**'],
        runtimeCaching: [
          FONT_CACHE,
          ...playCache(),
          {
            // Slide pictures carry the package version (?v=v5.1), so a new deck replaces them.
            urlPattern: /\/deck\/.+\.webp(\?.*)?$/,
            handler: 'CacheFirst',
            options: { cacheName: 'physics-deck', expiration: { maxEntries: 200 } },
          },
          {
            urlPattern: /\/deck\/.+\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'physics-deck-data', expiration: { maxEntries: 4 } },
          },
          {
            urlPattern: /\/assets\/voiceWorker-[^/]+\.js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'voice-worker', expiration: { maxEntries: 2 } },
          },
        ],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
});

export default defineConfig(({ mode }) => (mode === 'field' ? field : dodgy));
