// A new version turns the Dodgy red, and Update is first in its menu, and waits for what isn't saved (run after `npm run build`, and `npm run build:field` for Field Day):
//   node scripts/e2e/newversion.mjs [--app="Field Day"|Dodgy] [--device="iPhone 15"] [--shots=/some/folder]
// Then a first visit, with the old version's files gone from the server: the rest of the app still opens, and a match in
// Play stays when you look at another app. The new version goes in once Play is closed. The same for a scouted game.
import { readFileSync } from 'node:fs';
import { chromium, devices, dist, fieldDist, gameIn, noRoom, openRunningPoint, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const APPS = [['Dodgy', dist], ['Field Day', fieldDist]].filter(([app]) => app === arg('app', app));
const open = async () => {
  const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')] });
  // The team's app is never told about a check.
  await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  return { ctx, page };
};
/** Another app, or the lock button. */
const putAway = async (page) => {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
  });
  await page.waitForTimeout(1500);
};
for (const [app, dir] of APPS) {
  let fresh = false;
  const server = await serveDist((path) => (!fresh ? undefined : path === 'sw.js' ? readFileSync(dir + 'sw.js', 'utf8') + '\n// new' : path === 'release.txt' ? 'v99.1' : undefined), { dir });
  const { ctx, page } = await open();
  const face = page.locator('.dm-btn:visible');
  await page.goto(server.url);
  await face.first().waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === 'activated'));
  await page.reload();
  await face.first().waitFor();
  check((await page.locator('.dm-btn.red').count()) === 0, `${app}: purple with the newest version`);
  if (app === 'Dodgy') {
    // A Live event: the update waits, however often Dodgy is put away.
    await page.evaluate(() => new Promise((ok) => {
      const o = indexedDB.open('keyval-store');
      o.onsuccess = () => {
        const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
        const g = st.get('events:index');
        g.onsuccess = () => (st.put(g.result.map((e, i) => ({ ...e, status: i ? e.status : 'live' })), 'events:index').onsuccess = ok);
      };
    }));
    await page.reload();
    await face.first().waitFor();
    await page.waitForTimeout(800);
  }
  const loads = () => page.evaluate(() => performance.timeOrigin);
  const before = await loads();
  fresh = true;
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await page.locator('.dm-btn.red:visible').first().waitFor();
  check(/new version/.test(await face.first().getAttribute('aria-label')), `${app}: a new version turns it red, and it says so aloud`);
  if (app === 'Dodgy') {
    await putAway(page);
    check((await loads()) === before, 'during a Live event it never goes in by itself');
    await noRoom(page, true);
    await page.getByRole('button', { name: 'New note' }).tap();
    await page.getByLabel('Your note', { exact: true }).fill('Loud side');
    await page.locator('.not-saved').waitFor();
    await page.getByRole('button', { name: 'Done' }).tap();
  }
  await face.first().click();
  const row = page.locator('.fm-sheet > :first-child');
  if (app === 'Dodgy') {
    await row.click();
    await page.waitForTimeout(500);
    check((await loads()) === before && /isn’t saved yet/.test(await row.innerText()), 'on a device with no room, a tap waits for a note that isn’t saved, and says so');
    await noRoom(page, false);
  }
  await page.getByText('v99.1 is ready').waitFor();
  check((await row.innerText()).startsWith('Update ' + app), `${app}: Update ${app} is first in the menu, with the version`);
  await page.waitForTimeout(400);
  if (shots) await page.screenshot({ path: `${shots}/${app.replace(' ', '')}.png` });
  // No signal: it's already downloaded. And a tap that doesn't restart says so, once.
  if (app === 'Dodgy') {
    await page.evaluate(() => {
      const p = ServiceWorker.prototype;
      p.real = p.postMessage;
      p.postMessage = () => {};
    });
    await row.click();
    await page.getByText('It didn’t restart').waitFor();
    check((await loads()) === before, 'a tap that doesn’t restart says so');
    await page.evaluate(() => (ServiceWorker.prototype.postMessage = ServiceWorker.prototype.real));
    await ctx.setOffline(true);
    server.cut();
  }
  await row.click();
  await page.waitForFunction((t) => performance.timeOrigin !== t, before);
  await face.first().waitFor();
  await page.waitForTimeout(1000);
  check((await page.locator('.dm-btn.red').count()) === 0, `${app}: one tap updates it${app === 'Dodgy' ? ' with no signal' : ''}, and it’s purple again`);
  await ctx.close();
  if (app !== 'Dodgy') server.close();
}
for (const [app, dir] of APPS) {
  let fresh = false;
  const server = await serveDist((path) => {
    if (!fresh) return;
    if (path === 'sw.js') return readFileSync(dir + 'sw.js', 'utf8') + '\n// new';
    if (!path.startsWith('workbox-')) throw new Error('gone'); // a 404. The new sw.js still finds the one file it loads.
  }, { dir });
  const { ctx, page } = await open();
  await page.goto(server.url);
  await page.locator('.dm-btn:visible').first().waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(1000);
  const loads = () => page.evaluate(() => performance.timeOrigin);
  const before = await loads();
  fresh = true;
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await page.locator('.dm-btn.red:visible').first().waitFor();
  const opens = (what) => page.locator(what).first().waitFor({ timeout: 8000 }).then(() => true, () => false);
  if (app === 'Dodgy') await page.locator('.start-mode-field').click();
  else if (await opens('.fh-modes')) await page.locator('.fh-modes .btn', { hasText: 'Walk' }).click();
  const field = await opens('.fm-dim');
  check(field, `${app}: on a first visit, the parts not opened yet still open after a new version is published`);
  if (!field) continue;
  await page.locator('.dm-btn:visible').first().click();
  await page.locator('.dm-bubble:visible', { hasText: 'Play' }).click();
  const game = await gameIn(page);
  await game.locator('#play').click();
  await game.locator('#bF').waitFor();
  await putAway(page);
  check((await loads()) === before && (await game.locator('#bF').isVisible()), `${app}: a match is still there after a look at another app`);
  if (shots) await page.screenshot({ path: `${shots}/match-${app.replace(' ', '')}.png` });
  await game.locator('#pause').click();
  await game.locator('#nav button', { hasText: 'Quit' }).click();
  await game.locator('#leave').click();
  await page.locator('.play-game').waitFor({ state: 'detached' });
  await putAway(page);
  check((await loads()) !== before && (await page.locator('.dm-btn:visible').count()) > 0, `${app}: once Play is closed, the new version goes in`);
  await ctx.close();
  server.close();
}
// A scouted game keeps its Undo, with no event Live (AC, Dec 29): the new version goes in once the game is left.
if (APPS.some(([app]) => app === 'Dodgy')) {
  let fresh = false;
  const server = await serveDist((path) => (fresh && path === 'sw.js' ? readFileSync(dist + 'sw.js', 'utf8') + '\n// new' : undefined));
  const { ctx, page } = await open();
  await page.goto(server.url);
  await page.locator('.dm-btn:visible').first().waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(1500);
  await openRunningPoint(page, { fresh: true });
  await page.locator('.film-ask .btn', { hasText: 'Live' }).tap();
  await page.locator('.thumb.start').tap();
  const undo = page.locator('.thumb.undo');
  await undo.waitFor();
  const loads = () => page.evaluate(() => performance.timeOrigin);
  const before = await loads();
  fresh = true;
  // The app asks for the new one's number as soon as it's ready.
  await Promise.all([page.waitForRequest(/release\.txt/), page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()))]);
  await putAway(page);
  check((await loads()) === before && (await undo.isEnabled()), 'a scouted game is still there after a look at another app, and so is its Undo');
  if (shots) await page.screenshot({ path: `${shots}/scouting.png` });
  await page.locator('.match-menu-btn').tap();
  await page.locator('.pg-link').tap();
  await undo.waitFor({ state: 'detached' });
  await putAway(page);
  check((await loads()) !== before, 'once the game is left, the new version goes in');
  await ctx.close();
  server.close();
}
await browser.close();
process.exit(failures ? 1 : 0);
