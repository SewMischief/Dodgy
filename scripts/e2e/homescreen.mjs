// The Home Screen app on an iPhone (Goldy, Dec 25: "the top of the screen is blurry"), on the built app:
//   node scripts/e2e/homescreen.mjs [folder for screenshots]
// iOS's own blur, and the way it grows a short page, can't be drawn here. This checks what the page does about them:
// an older icon (page under the clock) keeps the top buttons below the blur, a new icon and Safari lose no room, and the
// unpainted strip iOS reads the bar's color from is there without catching taps.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, dist, serveDist } from './serve.mjs';

const shots = process.argv[2];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
// Measured on Goldy's iPhone: the clock's area is 62 px, and the blur is all but gone 24 px under it, at 86.
const SCREEN = 874;
const CLOCK = 62;
const CLEAR = 90;

// Chromium can't pose as an iPhone's Home Screen app, so its rules are let through, and the whole screen's height (100lvh)
// is filled in, because Chromium never opens short.
let homeScreen = true;
const server = await serveDist((path) => {
  if (!homeScreen || !path.endsWith('.css')) return undefined;
  return readFileSync(join(dist, path), 'utf8')
    .replaceAll('(-webkit-touch-callout:none)', '(display:block)')
    .replaceAll('(display-mode:standalone)', '(min-width:0)')
    .replaceAll('100lvh', `${SCREEN}px`);
});
const browser = await chromium.launch();
async function open(top, standalone, height) {
  homeScreen = standalone;
  const ctx = await browser.newContext({ ...devices['iPhone 15 Pro'], viewport: { width: 402, height }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom: 34, bottomMax: 34 } });
  await page.goto(server.url);
  await page.waitForSelector('.start-mode');
  await page.waitForTimeout(800);
  const m = await page.evaluate(() => {
    const strip = document.querySelector('.status-strip');
    const s = getComputedStyle(strip);
    const b = strip.getBoundingClientRect();
    return {
      button: document.querySelector('.dm-btn').getBoundingClientRect().top,
      html: document.documentElement.getBoundingClientRect().height,
      shell: document.querySelector('.app-shell').getBoundingClientRect().height,
      view: innerHeight,
      strip: { shown: s.display !== 'none', width: b.width, height: b.height, top: b.top, clip: s.backgroundClip, color: s.backgroundColor, hit: document.elementFromPoint(200, 4) === strip },
    };
  });
  return { page, ctx, m };
}

const old = await open(CLOCK, true, SCREEN - CLOCK);
check(old.m.button >= CLEAR, `older icon: the logo button starts at ${old.m.button}, below the blur (${CLEAR})`);
check(old.m.strip.shown && old.m.strip.width === 402 && old.m.strip.height > 10 && old.m.strip.top === 0, `the strip spans the top (${old.m.strip.width} x ${old.m.strip.height})`);
check(old.m.strip.clip === 'text' && old.m.strip.color === 'rgb(243, 237, 225)' && !old.m.strip.hit, `the strip has the theme's color (${old.m.strip.color}), is not painted, and catches no taps`);
check(old.m.html > old.m.view, `older icon: the page (${old.m.html}) is taller than the opening (${old.m.view}), so iOS grows it`);
check(old.m.shell === old.m.view, `the app itself stays inside the opening (${old.m.shell})`);
if (shots) await old.page.screenshot({ path: `${shots}/old-icon.png` });
await old.page.click('.dm-btn');
await old.page.waitForSelector('.fm-sheet');
await old.page.waitForTimeout(400);
const gap = await old.page.evaluate(() => document.querySelector('.fm-sheet').getBoundingClientRect().top - document.querySelector('.dm-btn').getBoundingClientRect().bottom);
check(gap >= 0, `the menu opens under the button (${gap} px apart)`);
if (shots) await old.page.screenshot({ path: `${shots}/old-icon-menu.png` });
await old.ctx.close();

const fresh = await open(0, true, SCREEN - CLOCK);
check(fresh.m.button === 8, `new icon: the logo button is at the top (${fresh.m.button})`);
check(fresh.m.html === fresh.m.view, `new icon: the page is no taller than the opening (${fresh.m.html})`);
if (shots) await fresh.page.screenshot({ path: `${shots}/new-icon.png` });
await fresh.ctx.close();

const tab = await open(CLOCK, false, SCREEN);
check(tab.m.button === CLOCK + 8 && !tab.m.strip.shown && tab.m.html === tab.m.view, `in a browser tab nothing changes (button ${tab.m.button})`);
await tab.ctx.close();

await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
process.exit(failures ? 1 : 0);
