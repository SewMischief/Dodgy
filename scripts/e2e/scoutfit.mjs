// Scout on an upright iPhone (Goldy's pick Up-B, Dec 25), on the built app (run after `npm run build`):
//   node scripts/e2e/scoutfit.mjs [--shots=<folder>]
// The field gets the height: one header row with nothing overlapping, five circles a side, everything on screen,
// and dragging the time still fixes the clock. A mixed-up start gets fixed with Switch ends, and in Stats a player's
// name isn't squeezed by the buttons beside it. With calls waiting to be checked, the header still holds everything.
import { chromium, devices, openMode, openPage, openRunningPoint, pickWorldCup, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 15'], deviceScaleFactor: 1.5, serviceWorkers: 'block' });
const page = await ctx.newPage();
page.setDefaultTimeout(10000);
page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
await page.goto(server.url);
await page.waitForSelector('.app-shell');
await pickWorldCup(page);
await openMode(page, 'Live');
await page.getByText('World Cup 2026').first().click();
await page.locator('.match-open', { hasText: 'Legion' }).first().click();
await page.waitForSelector('.match .thumb.shoot');

const measure = async (page, name, width, height, least) => {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const box = (e) => e.getBoundingClientRect();
    const head = [...document.querySelectorAll('.match-top > *')].map(box).filter((b) => b.width);
    const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const words = (e) => { const r = document.createRange(); r.selectNodeContents(e); return box(r); };
    const all = [...head, ...[...document.querySelectorAll('.match .thumb, .match .won-row .btn, .match .tchip, .team-col-name')].map(box)];
    return {
      field: Math.round(box(document.querySelector('.match .field-wrap')).height),
      rows: new Set(head.map((b) => Math.round((b.top + b.bottom) / 20))).size,
      overlaps: all.some((a, i) => all.some((b, j) => j > i && hit(a, b))),
      inside: all.every((b) => b.left >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1),
      menu: head.some((b) => [...document.querySelectorAll('.dm-global .dm-btn')].map(box).some((d) => d.width && hit(d, b))),
      cut: [...document.querySelectorAll('.where-pill .wp-part, .talk-pill span')].some((e) => e.clientWidth && e.scrollWidth > e.clientWidth) ||
        [...document.querySelectorAll('.where-pill, .talk-pill')].some((e) => words(e).left < box(e).left - 1 || words(e).right > box(e).right + 1),
      chips: [...document.querySelectorAll('.team-col')].map((c) => new Set([...c.querySelectorAll('.tchip')].map((t) => Math.round(box(t).top))).size),
    };
  });
  check(m.field >= least, `${name}: the field is ${m.field} px high (at least ${least})`);
  check(m.rows === 1 && !m.overlaps && !m.menu, `${name}: one header row, and no button covers another`);
  check(!m.cut, `${name}: the point, phase, and moment show in full`);
  check(m.inside, `${name}: every button is on the screen`);
  check(m.chips.every((n) => n === 1), `${name}: each team's circles sit in one row`);
  if (shots) await page.screenshot({ path: `${shots}/scoutfit-${name.replace(/\W+/g, '-')}.png` });
};
// [what, width, height, least height the field gets]
await measure(page, 'iPhone 15 in Safari', 393, 659, 340);
await measure(page, 'iPhone 15 from the Home Screen', 393, 793, 470);
await measure(page, 'iPhone SE in Safari', 375, 553, 235);

const time = page.locator('.cs-time');
const was = await time.innerText();
const b = await time.boundingBox();
await page.mouse.move(b.x + b.width / 2, b.y + 10);
await page.mouse.down();
await page.mouse.move(b.x - 20, b.y + 10, { steps: 4 });
await page.waitForTimeout(150);
await page.mouse.move(b.x - 21, b.y + 10);
await page.mouse.up();
await page.waitForTimeout(600);
const now = await time.innerText();
await page.mouse.move(0, 0);
check(now !== was, `dragging the time changes the clock (${was} to ${now})`);

// A running point adds the We won and They won buttons; a picked player gets a bar with Out.
await openRunningPoint(page);
await page.waitForSelector('.won-row .btn');
await measure(page, 'iPhone 15 in Safari, point running', 393, 659, 265);
await page.locator('.match-body.tracking .tchip').first().click();
await page.waitForSelector('.sel-out');
await measure(page, 'iPhone 15 in Safari, player picked', 393, 659, 265);
const fits = await page.evaluate(() => {
  const row = document.querySelector('.sel-row');
  return row.scrollWidth <= row.clientWidth && [...row.children].every((e) => !e.offsetWidth || e.getBoundingClientRect().right <= innerWidth);
});
check(fits, 'every button on the picked player’s bar shows in full');

// Two calls waiting to be checked put one more button in the header, before Start and after it.
const calls = await (await browser.newContext({ ...devices['iPhone 15'], deviceScaleFactor: 1.5, serviceWorkers: 'block' })).newPage();
calls.setDefaultTimeout(10000);
await calls.goto(server.url);
await calls.waitForSelector('.app-shell');
await calls.waitForTimeout(1500);
await openRunningPoint(calls, { fresh: true });
await calls.locator('.film-ask .btn', { hasText: 'Live' }).click();
for (let i = 0; i < 2; i++) {
  await calls.getByRole('button', { name: 'Match menu' }).click();
  await calls.getByRole('button', { name: /Game over/ }).click();
  await calls.getByRole('button', { name: 'Type', exact: true }).click();
  await calls.locator('.sheet textarea').fill('Point 1, Jackson out.');
  await calls.getByRole('button', { name: 'Save note' }).click();
  await calls.locator('.vc').waitFor();
  await calls.locator('.dm-btn:visible').first().click();
  await calls.getByRole('button', { name: 'Not yet' }).click();
}
check((await calls.locator('.talk-pill').innerText()).trim() === 'Check 2', 'two typed notes wait to be checked');
for (const when of ['before Start', 'point running']) {
  if (when === 'point running') await calls.locator('.thumb.start').click();
  await measure(calls, `iPhone 15 in Safari, calls waiting, ${when}`, 393, 659, 300);
  await measure(calls, `iPhone SE in Safari, calls waiting, ${when}`, 375, 553, 200);
}

// The wrong ends: one tap in the point's own sheet, and the sheet says so.
await page.locator('.where-pill').click();
const start = () => page.locator('.sheet-title, .sheet h2, .sheet h3').first().textContent();
const before = await start();
await page.getByRole('button', { name: 'Switch ends' }).click();
const after = await start();
check(/start (left|right)/.test(before) && before !== after, `Switch ends: "${before}" to "${after}"`);
if (shots) await page.screenshot({ path: `${shots}/scoutfit-switch-ends.png` });

const stats = await (await browser.newContext({ ...devices['iPhone 15'], deviceScaleFactor: 1.5, serviceWorkers: 'block' })).newPage();
await stats.goto(server.url);
await stats.waitForSelector('.app-shell');
await openMode(stats, 'Review');
await openPage(stats, 'Stats');
await stats.locator('.st-bar select').first().selectOption('players');
await stats.locator('table.stats .link-btn').first().click();
const name = await stats.locator('.profile h2').evaluate((h) => h.getBoundingClientRect().width / h.parentElement.getBoundingClientRect().width);
check(name > 0.95, `a player's name in Stats gets the whole line (${Math.round(name * 100)}%)`);
if (shots) await stats.screenshot({ path: `${shots}/scoutfit-player.png` });

// An upright iPad keeps its own look: the clock strip, and 44 px circles.
const pad = await (await browser.newContext({ ...devices['iPad Pro 11'], deviceScaleFactor: 1, serviceWorkers: 'block' })).newPage();
await pad.goto(server.url);
await pad.waitForSelector('.app-shell');
await pad.waitForTimeout(1500);
await openRunningPoint(pad);
await pad.waitForSelector('.tchip');
const chip = await pad.locator('.tchip .pchip').first().boundingBox();
check((await pad.locator('.cs-tape').isVisible()) && chip.width >= 44, 'an upright iPad keeps its clock strip and its circle size');
if (shots) await pad.screenshot({ path: `${shots}/scoutfit-iPad.png` });

await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
