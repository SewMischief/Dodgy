// The 3D walk's top row (Dec 17), on the built app (run after `npm run build`):
//   node scripts/e2e/topfit.mjs [folder for screenshots]
// On phones the row wraps to two or three lines. No button may cover another, sit under the round Dodgy menu button,
// reach the walking sticks, or leave the screen, upright and sideways, in Review and Plan. (Themes only recolor.)
import { chromium, devices, serveDist } from './serve.mjs';

const shots = process.argv[2];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const DEVICES = ['iPhone 15 Pro', 'iPhone 15 Pro landscape', 'iPhone SE', 'iPhone SE landscape', 'Pixel 7', 'iPad Pro 11', 'iPad Pro 11 landscape'];

const server = await serveDist();
const browser = await chromium.launch();
const run = async (name) => {
  const ctx = await browser.newContext({ ...devices[name], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(1200);
  for (const review of [true, false]) {
    await page.evaluate((review) => {
      localStorage.setItem('dodgy:place', JSON.stringify({ name: 'editor', id: 'worldcup-2026', walk: true, review }));
      sessionStorage.setItem('dodgy:open', '1');
    }, review);
    await page.reload();
    await page.locator('.dim-seg button', { hasText: '3D' }).first().click();
    await page.waitForSelector('.v3-top .dim-seg');
    await page.waitForTimeout(700);
    const bad = await page.evaluate(() => {
      const list = (q) => [...document.querySelectorAll(q)].map((e) => ({ n: e.getAttribute('aria-label') || e.textContent.trim() || e.className, b: e.getBoundingClientRect() })).filter((x) => x.b.width && x.b.height);
      const row = list('.v3-top > button, .v3-top > * button:not(.dim-opt), .v3-top .dim-seg');
      const rest = list('.dm-global .dm-btn, .view3d .stick, .view3d .hstick');
      const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const out = [];
      row.forEach((a, i) => {
        for (const b of [...row.slice(i + 1), ...rest]) if (hit(a.b, b.b)) out.push(`${a.n} meets ${b.n}`);
        if (a.b.left < 0 || a.b.right > innerWidth + 1) out.push(`${a.n} is off the screen`);
      });
      if (row.length < 3) out.push(`only ${row.length} buttons found`);
      return out;
    });
    const tag = `${name}, ${review ? 'Review' : 'Plan'}`;
    check(!bad.length, `${tag}: the top row is clear${bad.length ? ', except: ' + bad.join('; ') : ''}`);
    if (shots) await page.screenshot({ path: `${shots}/top-${tag.replace(/\W+/g, '-')}.png` });
  }
  await ctx.close();
};
// Two at a time: each one draws a 3D field.
for (let i = 0; i < DEVICES.length; i += 2) await Promise.all(DEVICES.slice(i, i + 2).map(run));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
