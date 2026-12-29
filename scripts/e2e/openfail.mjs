// What Dodgy says when something can't finish as it opens anywhere but Home, on the built apps (after `npm run build` and `npm run build:field`):
//   node scripts/e2e/openfail.mjs [--shots=<folder>]
// A real failure says so for a few seconds, off every button, and the notice waits on Home. When the saved settings
// couldn't be read, nothing changed in that sitting is saved over them, and it says so, in Dodgy and Field Day.
import { chromium, devices, dist, fieldDist, openRunningPoint, openSettings, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const browser = await chromium.launch();
const servers = { Dodgy: await serveDist(undefined, { dir: dist }), 'Field Day': await serveDist(undefined, { dir: fieldDist }) };
const PLAN = { name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } };
const SCOUT = { name: 'track', start: { name: 'home' }, title: 'Scout' };

const open = async (device, app = 'Dodgy') => {
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  // Profile's list of data moves reads the settings too, and stays empty when it can't.
  page.on('pageerror', (e) => e.message === 'Can’t read' || check(false, `${app}, ${device}: page error: ${e.message}`));
  await page.route('https://logistics.sewmischief.com/**', (r) => r.abort());
  // Reading the saved settings (and nothing else) fails while this sitting is marked.
  await page.addInitScript(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (k) {
      if (k === 'settings' && sessionStorage.getItem('unreadable')) throw new Error('Can’t read');
      return get.call(this, k);
    };
  });
  await page.goto(servers[app].url);
  await page.locator('.app-shell').waitFor();
  await page.waitForTimeout(1200);
  return { page, say: (ok, m) => check(ok, `${app}, ${device}: ${m}`), shot: (n) => shots && page.screenshot({ path: `${shots}/${app}-${device}-${n}.png`.replace(/[^\w./-]+/g, '-') }), close: () => ctx.close() };
};
const said = (page) => page.locator('.startup-said .toast');
const notice = (page) => page.locator('.startup-failed');

/** The buttons the short message sits on, by place: it lets taps through, so a finger test can't tell. */
const under = (page) => page.evaluate(() => {
  const m = document.querySelector('.startup-said .toast').getBoundingClientRect(), bad = [];
  if (m.left < 0 || m.right > innerWidth || m.top < 0 || m.bottom > innerHeight) bad.push('the edge of the screen');
  for (const e of document.querySelectorAll('button, a[href], input, select, [role=tab]')) {
    const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    if (!b.width || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
    const top = document.elementFromPoint(x, y);
    if (!top || !(e.contains(top) || top.contains(e))) continue;
    if (b.left < m.right && b.right > m.left && b.top < m.bottom && b.bottom > m.top) bad.push((e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 30));
  }
  return bad;
});

/** A field slide's QR code for World Cup 2026. */
const slide = async (page) => {
  const { layoutKey, spotToText } = await import('../../src/slides/spot.ts');
  const layout = await page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => { const r = o.result.transaction('keyval').objectStore('keyval').get('layout:worldcup-2026'); r.onsuccess = () => done(r.result); };
  }));
  return '#' + spotToText({ key: layoutKey(layout), view: 'walk', x: 20, y: 60, eye: 5.5, yaw: 0, pitch: 0 });
};

/** A step that really fails, opening on Plan, Scout, a game being scouted, or a slide's spot. */
async function elsewhere(device, where) {
  const { page, say, shot, close } = await open(device);
  // The step that adds the 2026 layouts hasn't run yet, and its code doesn't come.
  await page.route(/seedNxl2026/, (r) => r.abort());
  await page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const t = o.result.transaction('keyval', 'readwrite'), st = t.objectStore('keyval'), r = st.get('settings');
      r.onsuccess = () => st.put({ ...r.result, seeded: r.result.seeded.filter((f) => !/nxl/i.test(f)) }, 'settings');
      t.oncomplete = done;
    };
  }));
  if (where === 'a game') await openRunningPoint(page, { fresh: true });
  else if (where === 'a slide') {
    const hash = await slide(page);
    // Scanning a code opens a new tab.
    await page.evaluate(() => sessionStorage.clear());
    await page.goto('about:blank');
    await page.goto(servers.Dodgy.url + hash);
  } else {
    await page.evaluate((p) => localStorage.setItem('dodgy:place', JSON.stringify(p)), where === 'Plan' ? PLAN : SCOUT);
    await page.reload();
  }
  const ok = await said(page).waitFor({ timeout: 9000 }).then(() => true, () => false);
  say(ok && /couldn’t finish: Adding the 2026 NXL layouts/.test(await said(page).innerText()), `opening on ${where}, a real failure says so`);
  if (ok) {
    await page.waitForTimeout(1500);
    const bad = await under(page);
    say(!bad.length && !(await notice(page).count()), `off every button there, with no notice left on the page ${bad.join(', ')}`);
    await shot(where);
    say(await said(page).waitFor({ state: 'detached', timeout: 9000 }).then(() => true, () => false), 'and goes away by itself');
  }
  if (where === 'Plan') {
    await page.locator('.dm-btn:visible').first().click();
    await page.locator('.dm-bubble', { hasText: 'Home' }).click();
    say(await notice(page).isVisible() && !(await said(page).count()), 'the notice waits on Home, and only the notice');
  }
  await close();
}

/** Saved settings that can't be read as it opens. */
async function unreadable(device, app) {
  const { page, say, shot, close } = await open(device, app);
  const db = app === 'Dodgy' ? 'keyval-store' : 'dodgy-field';
  const saved = () => page.evaluate((db) => new Promise((done) => {
    const o = indexedDB.open(db);
    o.onsuccess = () => {
      const st = o.result.transaction(o.result.objectStoreNames[0]).objectStore(o.result.objectStoreNames[0]);
      const r = st.getAllKeys(), v = st.getAll();
      v.onsuccess = () => { const at = (k) => JSON.stringify(v.result[r.result.indexOf(k)]); done({ settings: at('settings'), library: at('library') }); };
    };
  }), db);
  const change = async () => {
    await openSettings(page, 'Profile');
    await page.locator('input[aria-label="Show bunker codes"]').first().evaluate((e) => e.click());
    await page.waitForTimeout(500);
  };
  await change();
  const mine = await saved();
  say(!!mine.settings, 'a changed setting is saved');
  const hash = app === 'Dodgy' ? await slide(page) : '';
  await page.evaluate(() => sessionStorage.setItem('unreadable', '1'));
  if (hash) await page.goto('about:blank').then(() => page.goto(servers[app].url + hash));
  else await page.reload();
  await page.locator('.app-shell').waitFor();
  const words = /couldn’t read your saved settings.*won’t be saved/;
  if (app === 'Dodgy') {
    say(await said(page).waitFor({ timeout: 9000 }).then(async () => words.test(await said(page).innerText()), () => false), 'opened from a slide, it says the settings couldn’t be read');
    if (await said(page).count()) {
      await page.waitForTimeout(1500);
      const bad = await under(page);
      say(!bad.length, `off every button ${bad.join(', ')}`);
      await shot('unreadable');
      await said(page).waitFor({ state: 'detached' });
    }
  }
  await page.waitForTimeout(1500);
  await change();
  say(JSON.stringify(await saved()) === JSON.stringify(mine), 'a change then leaves the saved settings alone');
  say(await said(page).isVisible() && words.test(await said(page).innerText()), 'and says it isn’t saved');
  if (app === 'Dodgy') {
    await page.evaluate(() => { localStorage.removeItem('dodgy:place'); });
    await page.locator('.dm-btn:visible').first().click();
    await page.locator('.dm-bubble', { hasText: 'Home' }).click();
    say(await notice(page).isVisible() && words.test(await notice(page).innerText()) && !(await said(page).count()), 'Home’s notice says the same, with nothing over it');
    await shot('unreadable-home');
  }
  await page.evaluate(() => sessionStorage.clear());
  await page.goto('about:blank').then(() => page.goto(servers[app].url));
  await page.locator('.app-shell').waitFor();
  await page.waitForTimeout(1200);
  await change();
  say((await saved()).settings !== mine.settings && !(await said(page).count()), 'opened again, changes are saved as always');
  await close();
}

const all = [
  ...['iPad Mini', 'iPhone SE (3rd gen)', 'iPhone 15 landscape', 'iPad Pro 11 landscape'].flatMap((d) => ['Plan', 'Scout', 'a game', 'a slide'].map((w) => () => elsewhere(d, w))),
  () => unreadable('iPad Mini', 'Dodgy'), () => unreadable('iPhone 15', 'Dodgy'), () => unreadable('iPhone 15 landscape', 'Dodgy'), () => unreadable('iPhone 15', 'Field Day'),
];
const failed = (e) => check(false, `stopped: ${e.message.split('\n').slice(0, 3).join(' ')}`);
await Promise.all([0, 1, 2, 3].map(async () => { for (let next = all.shift(); next; next = all.shift()) await next().catch(failed); }));
await browser.close();
for (const s of Object.values(servers)) s.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
