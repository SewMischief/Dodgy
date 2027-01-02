// The Fields page scrolls by finger to its very end, in Field Day (where it's Home) and Dodgy, on the built apps
// (run after `npm run build` and `npm run build:field`):
//   node scripts/e2e/fieldscroll.mjs [--shots=/some/folder]
// Field Day's page had no scrolling box of its own, so on phones and iPads "Your fields" sat out of reach, and a few
// saved fields made the page wider than the phone (Goldy, Dec 22).
import { chromium, devices, dist, fieldDist, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const browser = await chromium.launch();

async function run(app, url, device) {
  const tag = `${app} ${device}`;
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${tag}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  await page.goto(url);
  if (app === 'Dodgy') {
    // Home's Field opens a field; the Fields page is under its menu's Switch.
    await page.click('.start-mode-field');
    await page.waitForSelector('.fm-plan-tools');
    await page.locator('.dm-btn:visible').click();
    await page.locator('.fm-pick').click();
    await page.locator('.btn', { hasText: 'All fields' }).click();
  }
  await page.waitForSelector('.fh-hero, .fh-first');
  if (app === 'Field Day') {
    // Copies of the example, so there are fields to scroll to. Five other built-in layouts are there already.
    for (let i = 1; i <= 4; i++) {
      await page.locator('.fh-hero-dots').dispatchEvent('click');
      await page.locator('.menu-list .btn', { hasText: 'Duplicate' }).click();
      await page.waitForFunction((n) => document.querySelectorAll('.fh-card').length >= n, i + 5);
    }
  } else await page.locator('.fh-events > summary').dispatchEvent('click');
  await page.waitForTimeout(600);

  const { width, height } = page.viewportSize();
  // The page's last thing, and how far its bottom edge is below the screen's.
  const below = () => page.evaluate(() => Math.round([...document.querySelectorAll('.fh > *')].at(-1).getBoundingClientRect().bottom - innerHeight));
  const start = await below();
  const cdp = await ctx.newCDPSession(page);
  // Finger drags up the middle of the screen, starting on whatever is there (the big picture first).
  const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(width / 2), y: Math.round(y) }] });
  for (let i = 0; i < 25 && (await below()) > 0; i++) {
    await touch('touchStart', height * 0.85);
    for (let y = 0.8; y > 0.1; y -= 0.1) await touch('touchMove', height * y);
    await touch('touchEnd');
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(300);
  const end = await below();
  check(end <= 0, `the end of the page is reachable (${start}px below the screen, ${end}px after swiping)`);
  const right = await page.evaluate(() => Math.round(Math.max(...[...document.querySelectorAll('.fh, .fh > *')].map((e) => e.getBoundingClientRect().right)) - innerWidth));
  check(right <= 0, `the page is no wider than the screen (${right}px)`);
  if (shots) await page.screenshot({ path: `${shots}/${tag.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 75 });
  await ctx.close();
}

const DEVICES = ['iPhone SE (3rd gen)', 'iPhone 15', 'iPad (gen 7)', 'iPad Pro 11'].flatMap((d) => [d, d + ' landscape']);
for (const [app, dir] of [['Field Day', fieldDist], ['Dodgy', dist]]) {
  const server = await serveDist(undefined, { dir });
  for (let i = 0; i < DEVICES.length; i += 2) await Promise.all(DEVICES.slice(i, i + 2).map((d) => run(app, server.url, d)));
  server.close();
}
await browser.close();
console.log(failures ? `${failures} FAILED` : 'All good');
process.exit(failures ? 1 : 0);
