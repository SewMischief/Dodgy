// Field Day has everything Dodgy's Fields has (Goldy, Dec 22), on the built app (run after `npm run build:field`):
//   node scripts/e2e/fieldday.mjs [--shots=/some/folder]
// Play, the Player tile, a default layout to pick, and lanes that bend with the wind. Play's large files load only when
// Play opens, then work offline, and nothing from Dodgy's teams, events, or scouting is in Field Day's files.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, fieldDist, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist(undefined, { dir: fieldDist });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const PLAY_FILE = /(physics|avatar|opponents)-[^/]+\.js$|\/play\/.+\.glb$/;

/** Changes the example field where it's saved: a lane to draw, and a match's wind. */
const windyLane = (page) =>
  page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('dodgy-field'); q.onsuccess = () => r(q.result); });
    const t = db.transaction('keyval', 'readwrite');
    const s = t.objectStore('keyval');
    const keys = await new Promise((r) => { const g = s.getAllKeys(); g.onsuccess = () => r(g.result); });
    const key = keys.find((k) => String(k).includes('example-world-cup-2026') && String(k).startsWith('layout'));
    const l = await new Promise((r) => { const g = s.get(key); g.onsuccess = () => r(g.result); });
    l.marks = [{ id: 'w1', layer: 'lane', points: [6, 60, 105, 20] }];
    l.site = { on: '2026-11-11T14:00', north: 0, air: { tempF: 70, rh: 0.5, elevFt: 50, windMph: 25, windFrom: 90 } };
    s.put(l, key);
    await new Promise((r) => { t.oncomplete = r; });
  });

async function run(device) {
  const ctx = await browser.newContext({ ...devices[device] });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => check(false, `${device} page error: ${e.message}`));
  const ok = (v, m) => check(v, `${device}: ${m}`);
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${device.replace(/\W+/g, '-')}-${n}.jpg`, type: 'jpeg', quality: 80 });
  const asked = [];
  ctx.on('request', (r) => PLAY_FILE.test(r.url()) && asked.push(r.url()));
  const menu = async () => {
    await page.click('.dm-btn');
    await page.waitForSelector('.dm-bubble');
    await page.waitForTimeout(400);
  };

  // The default layout: pick a copy on the shelf, and the next visit opens on it.
  await page.goto(server.url);
  await page.waitForSelector('.fh-hero');
  const pick = async (name) => {
    await page.locator('.fh-hero-dots').dispatchEvent('click');
    await page.locator('.menu-list .btn', { hasText: name }).click();
    await page.waitForTimeout(400);
  };
  await pick('Duplicate');
  await page.waitForSelector('.fh-card-pic');
  await pick('Make it the default');
  ok((await page.locator('.fh-hero-text small').innerText()).includes('Default layout'), 'a layout can be made the default');
  await shot('shelf');
  const name = await page.locator('.fh-hero-text b').innerText();
  await page.reload();
  await page.waitForSelector('.dm-btn');
  await menu();
  ok((await page.locator('body').innerText()).includes(name), `the next visit opens on the default, ${name}`);

  // Play is there on a phone's width, clear of the screen's edge.
  const play = page.locator('.dm-bubble', { hasText: 'Play' });
  const box = await play.boundingBox();
  ok(!!box && box.x >= 0 && box.x + box.width <= page.viewportSize().width, 'the Play bubble is on screen');
  await shot('menu');
  ok(asked.length === 0, `none of Play's files load before Play (${asked.length})`);
  // Let the offline copy finish and take over the page, so Play's files are kept as they arrive.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await page.waitForSelector('.dm-btn');
  await menu();
  await page.locator('.dm-bubble', { hasText: 'Play' }).click();
  await page.waitForSelector('.view3d.playing');
  await page.waitForTimeout(1500);
  ok(asked.some((u) => u.endsWith('.glb')) && asked.some((u) => /physics-/.test(u)) && asked.some((u) => /avatar-/.test(u)), 'Play loads its physics and player');
  await shot('play');
  const kept = await page.evaluate(async () => (await Promise.all(['fieldday-play-physics', 'fieldday-play-models'].map(async (c) => (await (await caches.open(c)).keys()).map((r) => r.url)))).flat());
  ok(kept.filter((u) => PLAY_FILE.test(u)).length >= 3, `Play's files are kept for offline (${kept.length})`);

  // Offline, Play still opens with its real player.
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.dm-btn');
  await menu();
  await page.locator('.dm-bubble', { hasText: 'Play' }).click();
  await page.waitForSelector('.view3d.playing');
  ok(true, 'Play opens offline');
  await ctx.setOffline(false);
  await menu();
  await page.locator('.dm-bubble', { hasText: 'Walk' }).click();
  await page.waitForSelector('.view3d:not(.playing)');
  await page.waitForTimeout(600);

  // The Player tile, in the menu's Options.
  await menu();
  // Options may already be the open fold.
  const options = page.locator('.fm-fold', { hasText: 'Options' });
  if ((await options.getAttribute('aria-expanded')) !== 'true') await options.click();
  await page.locator('.fm-one button', { hasText: 'Player' }).click();
  await page.locator('button', { hasText: /^(Show|Hide) player$/ }).first().waitFor();
  ok(true, 'the Player tile opens');
  await shot('player');
  await ctx.close();
}

/** The same lane with and without the field's wind: the blue wind path is drawn only with it. */
async function wind(device) {
  const ctx = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  await page.goto(server.url);
  await page.waitForSelector('.fh-hero');
  await windyLane(page);
  await page.reload();
  await page.waitForSelector('.fh-hero');
  await page.locator('.fh-modes .btn', { hasText: 'Plan' }).click();
  await page.waitForSelector('.fm-dim');
  if (await page.locator('.view3d').count()) await page.click('.fm-dim');
  await page.waitForSelector('.konvajs-content canvas');
  // Lanes start hidden: show them in the menu.
  await page.click('.dm-btn');
  const layers = page.locator('.fm-fold', { hasText: 'Show Layers' });
  if ((await layers.getAttribute('aria-expanded')) !== 'true') await layers.click();
  await page.locator('.fm-one button', { hasText: 'Shooting Lanes' }).click();
  if (await page.locator('.fm-one').count()) await page.click('.dm-btn');
  await page.waitForTimeout(1500);
  const blue = await page.evaluate(() => {
    let n = 0;
    for (const c of document.querySelectorAll('.konvajs-content canvas')) {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 29) < 12 && Math.abs(d[i + 1] - 111) < 12 && Math.abs(d[i + 2] - 216) < 12 && d[i + 3] > 200) n++;
    }
    return n;
  });
  check(blue > 50, `${device}: the lane bends with the wind (${blue} blue pixels)`);
  if (shots) await page.screenshot({ path: `${shots}/wind.jpg`, type: 'jpeg', quality: 80 });
  await ctx.close();
}

// Dodgy's private side stays out of the published files, not only off the screens.
const files = readdirSync(fieldDist, { recursive: true }).filter((f) => /\.(js|html|css|json|webmanifest)$/.test(f));
for (const word of ['Jungle Cats', 'jungleCats', 'worldcup-2021', 'worldcup-2025'])
  check(!files.some((f) => readFileSync(join(fieldDist, f), 'utf8').includes(word)), `no "${word}" in Field Day's files`);

await Promise.all([run('iPhone SE (3rd gen)'), run('iPad Pro 11 landscape'), wind('iPad Pro 11 landscape')]);
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All good');
process.exit(failures ? 1 : 0);
