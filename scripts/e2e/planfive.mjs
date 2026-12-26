// Drawing five breakouts in a row in Plan (Goldy's pick Name-B, Dec 25), on the built app (run after `npm run build`):
//   node scripts/e2e/planfive.mjs
// Nothing pops up between players, all five are kept, and tapping a line names it.
import { chromium, devices, serveDist } from './serve.mjs';

let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();
await Promise.all(['iPhone 15', 'iPad Pro 11 landscape'].map(async (device) => {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const page = await (await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' })).newPage();
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const runs = () => page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const r = o.result.transaction('keyval').objectStore('keyval').get('layout:worldcup-2026');
      r.onsuccess = () => done((r.result.marks ?? []).filter((m) => m.layer === 'breakout'));
    };
  }));
  await page.goto(server.url);
  await page.waitForSelector('.start-mode-field');
  await page.waitForTimeout(1500);
  const before = (await runs()).length;
  // An event page's Plan (Home's Field opens Plan in Fields, which draws one at a time).
  await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'editor', id: 'worldcup-2026', walk: true })));
  await page.reload();
  await page.getByRole('button', { name: 'Breakout', exact: true }).click();
  await page.waitForTimeout(400);
  const c = await page.locator('canvas').first().boundingBox();
  let boxes = 0;
  for (const [y, x2, y2] of [[0.48, 0.2, 0.36], [0.49, 0.25, 0.45], [0.5, 0.3, 0.52], [0.51, 0.3, 0.6], [0.52, 0.2, 0.66]]) {
    await page.mouse.move(c.x + c.width * 0.05, c.y + c.height * y);
    await page.mouse.down();
    await page.mouse.move(c.x + c.width * x2, c.y + c.height * y2, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(350);
    boxes += await page.locator('.sheet').count();
  }
  check(boxes === 0, 'nothing pops up while drawing five players');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  // At the tip of the first one, where the finger lifted. (The bar below changes height, which moves the field's middle.)
  await page.waitForTimeout(400);
  const d = await page.locator('canvas').first().boundingBox();
  await page.mouse.click(c.x + c.width * 0.2 - 4, d.y + d.height / 2 - c.height * 0.14 + 2);
  await page.getByPlaceholder('Name it (optional)').fill('Snake runner');
  await page.waitForTimeout(900);
  const now = await runs();
  check(now.length === before + 5, `all five are kept (${now.length - before})`);
  check(now.filter((m) => m.name === 'Snake runner').length === 1, 'tapping a line names it');
}));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
