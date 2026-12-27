// A new version turns the Dodgy red, and Update is first in its menu (run after `npm run build`, and `npm run build:field` for Field Day):
//   node scripts/e2e/newversion.mjs [--device="iPhone 15"] [--shots=/some/folder]
import { readFileSync } from 'node:fs';
import { chromium, devices, dist, fieldDist, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const browser = await chromium.launch();
for (const [app, dir] of [['Dodgy', dist], ['Field Day', fieldDist]]) {
  let fresh = false;
  const server = await serveDist((path) => (!fresh ? undefined : path === 'sw.js' ? readFileSync(dir + 'sw.js', 'utf8') + '\n// new' : path === 'release.txt' ? 'v99.1' : undefined), { dir });
  const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')] });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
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
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.visibilityState;
    });
    await page.waitForTimeout(1500);
    check((await loads()) === before, 'during a Live event it never goes in by itself');
  }
  await face.first().click();
  const row = page.locator('.fm-sheet > :first-child');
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
await browser.close();
process.exit(failures ? 1 : 0);
