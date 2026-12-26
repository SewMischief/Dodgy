// E and C change height in the 3D walk, like W A S D move you (Dec 20), on the built app (run after `npm run build`):
//   node scripts/e2e/keyheight.mjs [folder for screenshots]
// Hold E: the eye height rises. Hold C: it sinks. A key typed into a text box doesn't move you.
import { chromium, devices, serveDist } from './serve.mjs';

const shots = process.argv[2];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};

const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPad Pro 11 landscape'], hasTouch: false, deviceScaleFactor: 1, serviceWorkers: 'block' });
const page = await ctx.newPage();
await page.goto(server.url);
// Past the logo lock (as if the logo had been held), straight into the 3D walk.
await page.evaluate(() => localStorage.setItem('dodgy:guest', JSON.stringify({ key: 'held-logo' })));
await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'editor', id: 'worldcup-2026', walk: true, review: false })));
await page.evaluate(() => sessionStorage.setItem('dodgy:open', '1'));
await page.reload();
await page.locator('.dim-seg button', { hasText: '3D' }).first().click();
await page.waitForSelector('.v3-top .dim-seg');
await page.waitForTimeout(800);
const height = () => page.evaluate(() => Number(document.querySelector('[aria-label^="Eye height"]').getAttribute('aria-valuenow')));
const hold = async (key, ms) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  await page.waitForTimeout(400);
};

const start = await height();
if (shots) await page.screenshot({ path: `${shots}/keyheight-start.png` });
await hold('e', 1500);
const up = await height();
check(up > start + 1, `holding E rose from ${start} ft to ${up} ft`);
if (shots) await page.screenshot({ path: `${shots}/keyheight-after-E.png` });
await hold('c', 900);
const down = await height();
check(down < up - 1, `holding C sank from ${up} ft to ${down} ft`);
if (shots) await page.screenshot({ path: `${shots}/keyheight-after-C.png` });
await hold('c', 6000);
const floor = await height();
check(floor >= 0.5 && floor < 1, `C stops at the lowest height (${floor} ft)`);

// Typing an E into a text box leaves the height alone.
await page.evaluate(() => {
  const i = document.createElement('input');
  i.id = 'kh-test';
  document.body.append(i);
  i.focus();
});
await hold('e', 800);
check((await height()) === floor, 'E typed into a text box leaves the height alone');

await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
