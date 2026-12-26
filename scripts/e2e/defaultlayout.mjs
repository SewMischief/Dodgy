// The default layout (Goldy, Dec 22), on the built app (run after `npm run build`):
//   node scripts/e2e/defaultlayout.mjs [--shots=/some/folder]
// Picked in Home's menu, it's what Home, Plan, and Fields open and what Scout falls back on; nothing is moved.
import { chromium, devices, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();

async function run(device, tag) {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${tag} ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${tag}-${n}.jpg`, type: 'jpeg', quality: 75 });
  const local = (k) => page.evaluate((key) => localStorage.getItem(key), k);
  /** Reads a saved record, or changes it first with the body of a function (v) => v. */
  const idb = (key, change) =>
    page.evaluate(async ([k, body]) => {
      const db = await new Promise((r) => { const q = indexedDB.open('keyval-store'); q.onsuccess = () => r(q.result); });
      const t = db.transaction('keyval', 'readwrite');
      const s = t.objectStore('keyval');
      const v = await new Promise((r) => { const g = s.get(k); g.onsuccess = () => r(g.result); });
      const out = body ? new Function('v', body)(v) : v;
      if (body) s.put(out, k);
      await new Promise((r) => { t.oncomplete = r; });
      return out;
    }, [key, change]);
  const open = async (place) => {
    if (page.url().startsWith('http'))
      await page.evaluate((p) => {
        sessionStorage.clear();
        if (p) { localStorage.setItem('dodgy:place', JSON.stringify(p)); sessionStorage.setItem('dodgy:open', '1'); } else localStorage.removeItem('dodgy:place');
      }, place);
    await page.goto(server.url);
    await page.waitForSelector(place ? '.app-page' : '.start-mode-field', { timeout: 60000 });
    await page.waitForTimeout(800);
  };
  const home = () => page.locator('.start-field').getAttribute('aria-label');

  await open();
  const auto = await home();
  const layouts = await idb('layouts:index');
  const want = layouts.find((l) => l.name.startsWith('Lonestar'));
  const before = JSON.stringify([await idb('events:index'), layouts]);

  await page.click('.dm-btn');
  await page.click('.dm-default');
  await page.waitForTimeout(250);
  await shot('menu');
  await page.locator('.dm-default-list .fm-li', { hasText: want.name }).click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  check((await home()) === 'Plan on ' + want.name, 'Home changes right away');
  await shot('home');
  await open();
  check((await home()) === 'Plan on ' + want.name, 'Home keeps it after reopening');
  await page.click('.start-mode-field');
  await page.waitForSelector('.fm-plan-tools');
  check(JSON.stringify(JSON.parse(await local('dodgy:sandbox:last'))) === JSON.stringify({ id: want.id, mode: 'plan' }), 'Field opens it in Plan');
  await page.reload();
  await page.waitForSelector('.fm-plan-tools');
  check((await page.locator('.sandbox').count()) === 1, 'a reload stays on it');
  await page.locator('.dm-btn:visible').last().click();
  await page.getByText('Switch').first().click();
  await page.getByRole('button', { name: 'All fields' }).click();
  await page.waitForSelector('.fh-hero');
  check((await page.locator('.fh-hero-text').innerText()).includes(want.name), 'Fields leads with it');
  check((await page.locator('.fh-add').count()) === 1, 'New field is still there');
  await shot('fields');

  await open();
  await page.click('.dm-btn');
  await page.click('.dm-other');
  await page.locator('.dm-more .fm-li', { hasText: 'Fields' }).click();
  await page.waitForTimeout(1200);
  check(JSON.parse(await local('dodgy:sandbox:last')).id === want.id, 'the menu’s Fields opens it');
  check(before === JSON.stringify([await idb('events:index'), await idb('layouts:index')]), 'no event or layout changed');

  // Scout: a tournament with its own layout keeps it; one without uses the default, and practice does too.
  const tours = await idb('track:tournaments');
  const tour = tours.find((t) => t.name === 'World Cup 2026');
  const breakouts = { name: 'track', start: { name: 'tour', id: tour.id, tab: 'breakouts' }, title: 'Scout' };
  const pick = page.locator('select.inline-select').first();
  if (tag === 'iPad') {
    await open(breakouts);
    check((await pick.inputValue()) === tour.layoutId, 'a tournament with a layout keeps its own');
    await idb('track:tournaments', `for (const t of v) if (t.id === '${tour.id}') delete t.layoutId; return v;`);
    await open(breakouts);
    check((await pick.locator('option').first().innerText()) === 'Default layout: ' + want.name, 'one without uses the default');
    check(!(await page.getByText('Pick this tournament').count()), 'and its Breakouts open');
  }
  await open({ name: 'track', start: { name: 'home' }, title: 'Scout' });
  const more = page.getByRole('button', { name: 'More', exact: true });
  const practice = page.getByRole('button', { name: /Practice game/ });
  await more.or(practice).first().waitFor();
  if (!(await practice.count())) await more.first().click();
  await practice.click();
  await page.waitForTimeout(1500);
  const game = JSON.parse(await local('dodgy:place')).start.id;
  check((await idb('track:match:' + game))?.layoutId === want.id, 'a practice game is on the default');

  await page.evaluate(() => localStorage.setItem('dodgy:default-layout', 'gone'));
  await open();
  check((await home()) === auto, 'a deleted default goes back to automatic');

  // A layout picked as Home's background before v3.6 becomes the default, once.
  await page.evaluate((id) => { localStorage.removeItem('dodgy:default-layout'); localStorage.setItem('dodgy:home-bg', JSON.stringify({ kind: 'layout', id })); }, want.id);
  await idb('settings', `for (const k in v) if (Array.isArray(v[k])) v[k] = v[k].filter((x) => x !== 'default-layout'); return v;`);
  await open();
  check((await local('dodgy:default-layout')) === want.id && !(await local('dodgy:home-bg')), 'an old background pick carries over');
  await ctx.close();
}

await Promise.all([run('iPad Pro 11', 'iPad'), run('iPhone 15', 'iPhone')]);
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All good');
process.exit(failures ? 1 : 0);
