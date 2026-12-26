// The round buttons beside the logo (Home, and Fields' modes) must not sit on top of a page's tabs or header
// (Goldy's iPhone, Dec 25: Home covered Review's first tab). Run after `npm run build`:
//   node scripts/e2e/bubbles.mjs [folder for screenshots]
import { chromium, devices, serveDist } from './serve.mjs';

const shots = process.argv[2];
const PAGES = {
  Home: { name: 'start' },
  Prep: { name: 'home' },
  Events: { name: 'layouts' },
  'Event page': { name: 'event', id: 'worldcup-2026' },
  Rosters: { name: 'rosters' },
  Teams: { name: 'teams' },
  Team: { name: 'team' },
  Scout: { name: 'track' },
  Games: null, // never the page the app reopens on, so it's opened from Home
  Stats: { name: 'track', start: { name: 'stats' }, title: 'Stats' },
  Archive: { name: 'archive' },
  Library: { name: 'libhome' },
  Rules: { name: 'rules' },
  Profile: { name: 'profile' },
  Plan: { name: 'editor', id: 'worldcup-2026' },
  'Plan 3D': { name: 'editor', id: 'worldcup-2026', walk: true, in3d: true },
  Fields: { name: 'sandbox', open: 'shelf' },
  'Fields walk': { name: 'sandbox', open: { id: 'worldcup-2026', mode: 'walk' } },
  'Fields plan': { name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } },
};
const server = await serveDist();
const browser = await chromium.launch();
let failures = 0;
await Promise.all(['iPhone 15 Pro', 'iPhone SE', 'iPhone 15 Pro landscape', 'iPad Pro 11'].map(async (name) => {
  const ctx = await browser.newContext({ ...devices[name], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(1200);
  for (const [label, place] of Object.entries(PAGES)) {
    await page.evaluate((p) => localStorage.setItem('dodgy:place', JSON.stringify(p)), place ?? PAGES.Home);
    await page.reload();
    if (!place) {
      await page.locator('.start-mode', { hasText: 'Review' }).click();
      await page.waitForSelector('.review-home');
    }
    await page.waitForSelector('.dm-btn:visible');
    await page.waitForTimeout(900);
    // Closed, the logo covers none of the page's own words or buttons (Dec 26: no row of tabs keeps its spot free).
    const beneath = await page.evaluate(() => {
      const l = document.querySelector('.dm-btn').getBoundingClientRect();
      const out = [];
      for (const e of document.querySelectorAll('.app-page *')) {
        if (e.closest('.dm-btn, .start-top, svg *')) continue;
        const words = [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
        if ((!words.length && !e.matches('button, input, select')) || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
        const range = document.createRange();
        range.selectNodeContents(e);
        const r = (e.matches('button, input, select') ? e : range).getBoundingClientRect();
        if (r.width && r.left < l.right - 2 && r.right > l.left + 2 && r.top < l.bottom - 2 && r.bottom > l.top + 2) out.push(`${e.tagName.toLowerCase()} "${e.textContent.trim().slice(0, 20)}"`);
      }
      return out;
    });
    if (beneath.length) failures++, console.log(`FAIL: ${name}, ${label}: under the logo: ${beneath.slice(0, 4).join('; ')}`);
    if (shots) await page.screenshot({ path: `${shots}/${name}-${label}-closed.png`.replace(/ /g, '_') });
    await page.locator('.dm-btn:visible').first().click();
    await page.waitForSelector('.dm-bubble');
    await page.waitForTimeout(450);
    const under = await page.evaluate(() => {
      const bubbles = [...document.querySelectorAll('.dm-bubble')].map((b) => b.getBoundingClientRect());
      const out = [];
      // Nothing is drawn over a button either: its middle and sides answer a tap.
      for (const b of document.querySelectorAll('.dm-bubble')) {
        const r = b.getBoundingClientRect();
        for (const x of [0.15, 0.5, 0.85]) {
          const top = document.elementFromPoint(r.left + r.width * x, r.top + r.height / 2);
          if (!b.contains(top)) out.push(`${top?.className?.baseVal ?? top?.className} is over ${b.textContent}`);
        }
      }
      // On the menu's own bar, the page's row is out of sight behind it.
      const bar = document.querySelector('.fm-bar')?.getBoundingClientRect();
      if (bar && bubbles.every((b) => b.bottom <= bar.bottom && b.right <= bar.right)) return out;
      for (const e of document.querySelectorAll('.app-shell *')) {
        if (e.closest('.dm-btn, .fm-backdrop, .dm-bubble, svg *, canvas, .start-top')) continue;
        const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || e.matches('button, input, select, svg, img');
        if (!own || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
        const r = e.getBoundingClientRect();
        if (r.width && bubbles.some((b) => r.left < b.right - 2 && r.right > b.left + 2 && r.top < b.bottom - 2 && r.bottom > b.top + 2)) out.push(`${e.tagName.toLowerCase()}.${String(e.className.baseVal ?? e.className).split(' ')[0]} "${e.textContent.trim().slice(0, 20)}" in ${e.parentElement.className}`);
      }
      return out;
    });
    if (under.length) failures++;
    console.log(`${under.length ? 'FAIL' : 'PASS'}: ${name}, ${label}${under.length ? ': under the buttons: ' + under.slice(0, 4).join('; ') : ''}`);
    if (shots) await page.screenshot({ path: `${shots}/${name}-${label}.png`.replace(/ /g, '_') });
  }
  await ctx.close();
}));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
process.exit(failures ? 1 : 0);
