// Startup time and download size, measured the same way before and after every change.
// Run after `npm run build`:  node scripts/e2e/measure.mjs [--runs=7] [--device="Pixel 7"] [--field]
// Download size = what a first visit loads before the first screen shows (the start page, its script and
// style, and the pieces that script imports right away), zipped as the server sends it. Offline copy = the
// precache total. Startup = from opening the page until the Home screen (or any screen) replaces "Loading…",
// as the median of several runs: "first" is a brand-new device, "again" is a reopen with everything stored.
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, devices, dist as dodgyDist, fieldDist, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const runs = Number(arg('runs', 7));
const device = arg('device', '');
// --field measures Field Day (after `npm run build:field`) instead of Dodgy.
const dist = process.argv.includes('--field') ? fieldDist : dodgyDist;
const server = await serveDist(undefined, { dir: dist });
const url = server.url;

// Download size: the start page plus everything it pulls in before anything is tapped.
const kb = (n) => Math.round(n / 102.4) / 10;
const zipped = (f) => gzipSync(readFileSync(join(dist, f))).length;
const browser = await chromium.launch();
const loaded = new Set();
{
  const ctx = await browser.newContext({ ...(device ? devices[device] : {}), serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('requestfinished', (r) => {
    const p = new URL(r.url()).pathname.replace(/^\/+/, '');
    if (/\.(js|css|html)$/.test(p) || p === '') loaded.add(p || 'index.html');
  });
  await page.goto(url);
  await page.waitForSelector('.app-shell', { timeout: 30000 });
  await ctx.close();
}
const firstLoad = [...loaded].reduce((n, f) => n + zipped(f), 0);
const precache = (() => {
  const sw = readFileSync(join(dist, 'sw.js'), 'utf8');
  const urls = [...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1]);
  return urls.reduce((n, u) => n + statSync(join(dist, u)).size, 0);
})();

// Startup time.
async function open(ctx) {
  const page = await ctx.newPage();
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForSelector('.app-shell', { timeout: 30000 });
  const ms = Date.now() - t0;
  await page.close();
  return ms;
}
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const first = [];
const again = [];
for (let i = 0; i < runs; i++) {
  const ctx = await browser.newContext({ ...(device ? devices[device] : {}), serviceWorkers: 'block' });
  first.push(await open(ctx));
  again.push(await open(ctx));
  await ctx.close();
}
await browser.close();
server.close();

const files = readdirSync(join(dist, 'assets')).length;
console.log(JSON.stringify({
  device: device || 'desktop',
  firstLoadKB: kb(firstLoad),
  firstLoadFiles: loaded.size,
  offlineCopyKB: kb(precache),
  assetFiles: files,
  startupFirstMs: median(first),
  startupAgainMs: median(again),
}, null, 1));
