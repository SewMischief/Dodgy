// Field Day has everything Dodgy's Fields has (Goldy, Dec 22), on the built app (run after `npm run build:field`):
//   node scripts/e2e/fieldday.mjs [--shots=/some/folder]
// Play, the Player tile, a default layout to pick, lanes that bend with the wind, and the same App settings. Play's large
// files load only when Play opens, but are stored for offline from the start, and nothing from Dodgy's teams, events, or scouting is in Field Day's files.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, fieldDist, gameIn, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist(undefined, { dir: fieldDist });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const PLAY_FILE = /\/play\.html$|\/(game|play)-[^/]+\.(js|css)$/;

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
  // The offline copy stores Play's files in the background; what counts is the page loading them.
  ctx.on('request', (r) => !r.serviceWorker() && PLAY_FILE.test(r.url()) && asked.push(r.url()));
  const menu = async () => {
    await page.click('.sandbox .dm-btn');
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
  await page.waitForSelector('.sandbox .dm-btn');
  await menu();
  ok((await page.locator('body').innerText()).includes(name), `the next visit opens on the default, ${name}`);

  // Play is there on a phone's width, clear of the screen's edge.
  const play = page.locator('.dm-bubble', { hasText: 'Play' });
  const box = await play.boundingBox();
  ok(!!box && box.x >= 0 && box.x + box.width <= page.viewportSize().width, 'the Play bubble is on screen');
  await shot('menu');
  ok(asked.length === 0, `none of Play's files load before Play (${asked.length})`);
  // App settings has what Dodgy's has, less what's only for a team, and its pages open and come back.
  if ((await page.locator('.dm-other').getAttribute('aria-expanded')) !== 'true') await page.click('.dm-other');
  const settings = (await page.locator('.dm-more .fm-li').allInnerTexts()).map((t) => t.trim());
  ok(settings.join() === 'Library,Rules,Profile,Theme,Controls,Guide,Refresh site', 'App settings: ' + settings.join(', '));
  for (const [tile, on, team] of [['Library', '.lib-card', /roster/i], ['Rules', '.reader', null], ['Profile', '.arc-backup', /team notes|events|voice|Dodgy|Jersey/i]]) {
    if (!(await page.locator('.dm-more').count())) {
      await page.click('.dm-btn:visible');
      await page.click('.dm-other');
    }
    await page.locator('.dm-more .fm-li', { hasText: tile }).click();
    await page.waitForSelector(on);
    await shot(tile.toLowerCase());
    if (team) ok(!team.test(await page.locator('.app-page').innerText()), `${tile} opens, with nothing about a team`);
    else ok(true, `${tile} opens`);
  }
  // A backup is stamped with this build and holds the settings kept under Field Day's own names.
  const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => { navigator.canShare = () => false; }).then(() => page.locator('.btn', { hasText: 'Back up everything' }).click())]);
  const backup = JSON.parse(readFileSync(await file.path(), 'utf8'));
  ok(file.suggestedFilename().startsWith('fieldday-backup') && backup.field === true && /^\d{4}\./.test(backup.made.app), `the backup is Field Day's own, made by ${backup.made.app}`);
  ok('dodgy:default-layout' in backup.local && backup.idb.some(([k]) => k.includes('example-world-cup-2026')), 'it holds the fields and the settings');
  await page.click('.dm-btn:visible');
  await page.locator('.dm-bubble', { hasText: 'Home' }).click();
  await page.waitForSelector('.fh-hero');
  ok(true, 'Home goes back to the fields');

  // Offline from the start: Play opens though it was never opened with internet.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await page.waitForSelector('.sandbox .dm-btn');
  ok(asked.length === 0, 'none of them on the settings pages either');
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.sandbox .dm-btn');
  await menu();
  await page.locator('.dm-bubble', { hasText: 'Play' }).click();
  const game = await gameIn(page);
  ok(asked.some((u) => /\/play\.html$/.test(u)) && asked.some((u) => /\/game-/.test(u)), 'Play opens offline');
  ok((await game.locator('#ln').innerText()) === name, `on the same field, ${name}`);
  await shot('play');
  await ctx.setOffline(false);
  await game.locator('#leave').click();
  await page.waitForSelector('.play-game', { state: 'detached' });
  await page.waitForTimeout(1200);
  ok(await page.getByText('3D', { exact: true }).isVisible(), 'Close goes back to the flat field it was opened from');
  await page.getByText('3D', { exact: true }).click();
  await page.waitForSelector('.view3d canvas');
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
  await page.click('.dm-btn:visible');
  const layers = page.locator('.fm-fold', { hasText: 'Show Layers' });
  if ((await layers.getAttribute('aria-expanded')) !== 'true') await layers.click();
  await page.locator('.fm-one button', { hasText: 'Shooting Lanes' }).click();
  if (await page.locator('.fm-one').count()) await page.click('.dm-btn:visible');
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
for (const word of ['Jungle Cats', 'jungleCats', 'worldcup-2021', 'worldcup-2025', 'Scan watcher'])
  check(!files.some((f) => readFileSync(join(fieldDist, f), 'utf8').includes(word)), `no "${word}" in Field Day's files`);

// One at a time: each draws in 3D, and three at once can leave a tap waiting past its limit.
await run('iPhone SE (3rd gen)');
await run('iPad Pro 11 landscape');
await wind('iPad Pro 11 landscape');
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All good');
process.exit(failures ? 1 : 0);
