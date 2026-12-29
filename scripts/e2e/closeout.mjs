// Closing a tournament and opening it again (Goldy, Dec 28), on the built app (run after `npm run build`):
//   node scripts/e2e/closeout.mjs [--shots=/some/folder]
// A closed one folds away in the event list and its layout stays in Fields, where Play opens the game right on it. Reopen
// brings it back with everything. One closed before v4.08, its layout packed away, gets the layout back at startup.
import { chromium, devices, gameIn, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const NAME = 'Lonestar Open 2026';

async function run(device) {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const page = await (await browser.newContext({ ...devices[device], deviceScaleFactor: shots ? 1.5 : 1, serviceWorkers: 'block' })).newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${device.replace(/\W+/g, '-')}-${n}.png` });
  /** Runs `body` with the store `s` and a reader `get`; what it returns comes back. */
  const db = (body, arg) =>
    page.evaluate(async ([body, arg]) => {
      const d = await new Promise((r) => { const q = indexedDB.open('keyval-store'); q.onsuccess = () => r(q.result); });
      const t = d.transaction('keyval', 'readwrite');
      const s = t.objectStore('keyval');
      const get = (k) => new Promise((r) => { const g = s.get(k); g.onsuccess = () => r(g.result); });
      const done = new Promise((r) => { t.oncomplete = r; });
      const out = await new (Object.getPrototypeOf(async () => {}).constructor)('s', 'get', 'arg', body)(s, get, arg);
      await done;
      d.close();
      return out;
    }, [body, arg]);
  const open = async (place) => {
    await page.evaluate((p) => { localStorage.setItem('dodgy:place', JSON.stringify(p)); sessionStorage.setItem('dodgy:open', '1'); }, place);
    await page.reload();
    await page.waitForSelector('.app-page');
  };
  const status = () => db("return (await get('events:index')).find((e) => e.name === arg).status", NAME);
  const until = async (want) => {
    for (let i = 0; i < 50 && (await status()) !== want; i++) await page.waitForTimeout(100);
    return (await status()) === want;
  };

  await page.goto(server.url);
  await page.waitForSelector('.start-mode-field');
  const id = await db("return (await get('event:' + (await get('events:index')).find((e) => e.name === arg).id)).layoutIds[0]", NAME);
  const layout = await db("return JSON.stringify(await get('layout:' + arg))", id);

  // Close it from the event list.
  await page.click('.dm-btn');
  await page.locator('.fm-link', { hasText: 'Switch' }).click();
  await page.locator('.ev-card', { hasText: NAME }).click();
  await page.locator('.ev-title', { hasText: NAME }).waitFor();
  await page.getByRole('button', { name: 'Close out' }).click();
  check(await until('closed'), 'Close out closes it');
  await page.locator('.ev-closed .ev-card', { hasText: NAME }).waitFor();
  check(!(await page.locator('.ev-home > .ev-strip .ev-card.closed').count()), 'closed ones are out of the main list, under Closed');
  await page.locator('.ev-closed').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot('closed');

  // Its layout is in Fields; Play opens the game on it.
  await open({ name: 'sandbox', open: 'shelf' });
  const card = page.locator('.fh-past .fh-card', { hasText: 'Lonestar' });
  await card.waitFor();
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await shot('fields');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  check(wide, 'Fields fits the screen');
  await card.getByRole('button', { name: /^Play/ }).click();
  await gameIn(page);
  check(true, 'Play opens the game on its layout');
  await shot('play');

  // Reopen brings everything back.
  await open({ name: 'home' });
  await page.locator('.ev-closed summary').click();
  await page.locator('.ev-closed .ev-card', { hasText: NAME }).click();
  await page.getByRole('button', { name: 'Reopen' }).click();
  check(await until('setup'), 'Reopen opens it again');
  await page.locator('.ev-home > .ev-strip .ev-card.on', { hasText: NAME }).waitFor();
  check((await db("return JSON.stringify(await get('layout:' + arg))", id)) === layout, 'and its layout is exactly as it was');
  check(!(await db("return await get('archive:' + (await get('events:index')).find((e) => e.name === arg).id)", NAME)), 'and it has left the Archive');

  // Closed before v4.08.
  await page.getByRole('button', { name: 'Close out' }).click();
  await until('closed');
  await page.waitForTimeout(500);
  await db(
    `const e = (await get('events:index')).find((e) => e.name === arg.name).id;
     const { out, ...pack } = JSON.parse(await get('archive:' + e));
     s.put(JSON.stringify(pack), 'archive:' + e);
     s.delete('layout:' + arg.id);
     s.put((await get('layouts:index')).filter((l) => l.id !== arg.id), 'layouts:index');
     const st = await get('settings');
     s.put({ ...st, seeded: st.seeded.filter((f) => f !== 'closed-layouts-out') }, 'settings');`,
    { name: NAME, id },
  );
  await open({ name: 'sandbox', open: 'shelf' });
  await card.waitFor();
  check((await db("return JSON.stringify(await get('layout:' + arg))", id)) === layout, 'one closed before v4.08 gets its layout back');
}

await Promise.all([run('iPhone 15'), run('iPad Pro 11')]);
await browser.close();
server.close();
if (failures) process.exitCode = 1;
