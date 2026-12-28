// Plan B step 1 checks, on the built app (run after `npm run build`):
//   node scripts/e2e/startup.mjs [--device="Pixel 7"]
// 1. A startup step forced to fail still opens the app, with a plain message, and runs again next launch.
// 2. While an event is Live, a new version waits (no reload) and Your profile offers Update now; it goes in when tapped.
// 3. With no event Live, a new version goes in the next time Dodgy is out of sight.
// 4. Your profile › Undo a data move: undo the Library, then redo it, and it comes back the same.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, dist, openSettings, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const device = devices[arg('device', 'iPad Pro 11')];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};

// A server whose sw.js can be swapped for a "new version" on demand.
let swExtra = '';
const server = await serveDist((path) => (path === 'sw.js' ? readFileSync(join(dist, 'sw.js'), 'utf8') + swExtra : undefined));
const browser = await chromium.launch();

// 1. Forced failure: the 2026 NXL layouts step can't load its code on the first launch.
{
  const ctx = await browser.newContext({ ...device, serviceWorkers: 'block' });
  await ctx.route(/seedNxl2026-[^/]+\.js$/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForSelector('.app-shell', { timeout: 20000 });
  const msg = await page.locator('.startup-failed').textContent().catch(() => '');
  check(/couldn’t finish: Adding the 2026 NXL layouts/.test(msg), `app opens with a plain message: "${msg.trim().slice(0, 90)}…"`);
  check(await page.locator('.dm-btn:visible').first().isVisible(), 'the rest of the app works (its menu shows)');
  await ctx.unroute(/seedNxl2026-[^/]+\.js$/);
  await page.reload();
  await page.waitForSelector('.app-shell');
  check((await page.locator('.startup-failed').count()) === 0, 'next launch: the step runs again and the message is gone');
  await ctx.close();
}

/** Sets the first event Live, straight in storage, as Go live would. */
const goLive = (page) =>
  page.evaluate(
    () =>
      new Promise((done, fail) => {
        const open = indexedDB.open('keyval-store');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const store = open.result.transaction('keyval', 'readwrite').objectStore('keyval');
          const idx = store.get('events:index');
          idx.onsuccess = () => {
            const list = idx.result;
            list[0].status = 'live';
            store.put(list, 'events:index');
            const ev = store.get('event:' + list[0].id);
            ev.onsuccess = () => {
              store.put({ ...ev.result, status: 'live' }, 'event:' + list[0].id);
              store.transaction.oncomplete = () => done(list[0].name);
            };
          };
        };
      }),
  );

const openProfile = (page) => openSettings(page, 'Profile');

/** A fresh device with the service worker in charge. */
async function installed() {
  swExtra = '';
  const ctx = await browser.newContext({ ...device });
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForSelector('.app-shell');
  return { ctx, page };
}

/** Publishes a "new version" and has the page look for it, as a launch with signal would. */
async function newVersion(page) {
  swExtra = `\n// new version ${Date.now()}`;
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
}

// 2. Live: the update waits, then Update now puts it in.
{
  const { ctx, page } = await installed();
  const name = await goLive(page);
  await page.reload();
  await page.waitForSelector('.app-shell');
  await page.evaluate(() => (window.__sameLoad = true));
  await newVersion(page);
  await openProfile(page);
  const waiting = page.getByText('A new version is waiting until the Live event is closed.');
  await waiting.waitFor({ timeout: 15000 }).catch(() => {});
  check(await waiting.isVisible(), `with "${name}" Live, the new version waits and Your profile says so`);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(1500);
  check(await page.evaluate(() => window.__sameLoad === true), 'switching away while Live does not update');
  await Promise.all([page.waitForEvent('load', { timeout: 15000 }), page.getByRole('button', { name: 'Update now' }).click()]);
  await page.waitForSelector('.app-shell');
  check(await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => !r.waiting)), 'Update now puts the new version in');
  await ctx.close();
}

// 3. Not Live: the update goes in the next time Dodgy is out of sight.
{
  const { ctx, page } = await installed();
  await newVersion(page);
  await openProfile(page);
  const soon = page.getByText('A new version goes in the next time you switch away from Dodgy.');
  await soon.waitFor({ timeout: 15000 }).catch(() => {});
  check(await soon.isVisible(), 'with no event Live, Your profile says the new version goes in at the next switch away');
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  const reloaded = page.waitForEvent('load', { timeout: 15000 }).then(() => true, () => false);
  const noted = page.waitForRequest(/api\/usage/, { timeout: 25000 }).then(() => true, () => false);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(500);
  // A request at that moment can leave the new version waiting for good.
  check(!asked.some((u) => u.includes('api/usage')), 'the usage note waits while the new version goes in');
  check(await reloaded, 'with no event Live, the new version goes in once Dodgy is out of sight');
  check(await noted, 'and the usage note goes out after that');
  await ctx.close();
}

// 4. Your profile › Undo a data move: undo the Library, then redo it.
const teams = (page) =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const open = indexedDB.open('keyval-store');
        open.onsuccess = () => {
          const g = open.result.transaction('keyval').objectStore('keyval').get('library:teams');
          g.onsuccess = () => done(g.result?.length ?? 0);
        };
      }),
  );
{
  const ctx = await browser.newContext({ ...device, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  const before = await teams(page);
  const move = async (label, ok) => {
    await openProfile(page);
    await page.getByText('Undo a data move').click();
    await page.locator('.arc-move', { hasText: 'The Library team list' }).getByRole('button', { name: label }).click();
    await Promise.all([page.waitForEvent('load'), page.locator('.sheet').getByRole('button', { name: ok, exact: true }).click()]);
    await page.waitForSelector('.app-shell');
  };
  await move(/Undo/, 'Undo');
  check(before > 0 && (await teams(page)) === 0, `Undo takes the Library out (${before} teams, then none) and it stays out`);
  await move(/Redo/, 'Redo');
  const after = await teams(page);
  check(after === before, `Redo builds it again on reopen (${before} teams before, ${after} after)`);
  await ctx.close();
}

await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
