// Review's replay on an iPhone (Goldy's pick Rep-B, Dec 25), on the built app (run after `npm run build`):
//   node scripts/e2e/replayfit.mjs
// The field, the slider, and Play are on screen without scrolling; the filters fold behind one button; the menu opens
// the other pages. The iPad keeps its tabs and open filters.
import { chromium, devices, openMode, serveDist } from './serve.mjs';

let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const open = async (device, viewport) => {
  const page = await (await browser.newContext({ ...devices[device], ...(viewport && { viewport }), deviceScaleFactor: 1, serviceWorkers: 'block' })).newPage();
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(1500);
  await openMode(page, 'Review');
  await page.locator('.rv-games li button').first().click();
  await page.waitForSelector('.replay canvas');
  await page.waitForTimeout(700);
  return page;
};

for (const [name, viewport] of [['iPhone 15 in Safari', { width: 393, height: 659 }], ['iPhone 15 from the Home Screen', { width: 393, height: 793 }]]) {
  const page = await open('iPhone 15', viewport);
  const seen = await page.evaluate(() => ['.replay-field', '.scrub', '.replay-ctl .btn.primary'].every((q) => {
    const b = document.querySelector(q).getBoundingClientRect();
    return b.top >= 0 && b.bottom <= innerHeight;
  }));
  check(seen, `${name}: the field, the slider, and Play all show without scrolling`);
  check(!(await page.locator('.filters').isVisible()), `${name}: the filters start folded`);
  await page.locator('.st-bar .btn').click();
  check(await page.locator('.filters').isVisible(), `${name}: one tap opens the filters`);
  await page.locator('.st-bar select').selectOption('heat');
  check(await page.locator('.heat-field').isVisible(), `${name}: the menu opens Heat maps`);
  await page.context().close();
}
const pad = await open('iPad Pro 11');
check((await pad.locator('.filters').isVisible()) && (await pad.locator('.stats-page .tabs').isVisible()) && !(await pad.locator('.st-bar').isVisible()), 'the iPad keeps its tabs and open filters');

await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
