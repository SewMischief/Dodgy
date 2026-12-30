// Plan B step 2 checks, on the built app (run after `npm run build`):
//   node scripts/e2e/gameover.mjs [--device="Pixel 7"]
// 1. Game over saves the game, opens it in Review with "Saved on this device", and Back to Live is one tap.
// 2. One saved place: a reload during a game comes back to that game; a fresh start does too.
// 3. A point still going is asked about first, since it wouldn't count without a result. Asked long after it ended, the
//    result is saved, and how long the point lasted isn't.
// 4. On every screen size, the round buttons that float at the top cover nothing in the game-over bar.
import { chromium, devices, openMode, openRunningPoint, pickWorldCup, sectionPages, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const device = devices[arg('device', 'iPad Pro 11')];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...device, serviceWorkers: 'block' });
const page = await ctx.newPage();
await page.goto(server.url);
await page.waitForSelector('.app-shell');

// Live › Track, past "who is logging", into the World Cup 2026 tournament and its first game.
await pickWorldCup(page);
await openMode(page, 'Live');
const who = page.getByRole('button', { name: 'Close' }).or(page.locator('.sheet [aria-label="Close"]'));
await page.getByText('World Cup 2026').first().waitFor();
if (await who.count()) await who.first().click();
await page.getByText('World Cup 2026').first().click();
const row = page.locator('.match-open').first();
await row.waitFor();
await row.click();
await page.waitForSelector('.match');

// 2. Reload in the middle of the game comes back to it.
await page.reload();
await page.waitForSelector('.match', { timeout: 10000 }).catch(() => {});
check((await page.locator('.match').count()) === 1, 'a reload during a game reopens that game');
const fresh = await ctx.newPage();
await page.close();
await fresh.goto(server.url);
await fresh.waitForSelector('.match', { timeout: 10000 }).catch(() => {});
check((await fresh.locator('.match').count()) === 1, 'a fresh start during a game reopens that game');
const p = fresh;

// 1. Game over.
await p.getByRole('button', { name: 'Match menu' }).click();
await p.getByRole('button', { name: /Game over/ }).click();
// Its notes take its place in the menu, typed and then checked: one Back at a time, and Game over is there again after.
await p.getByRole('button', { name: 'Type', exact: true }).click();
check((await p.locator('.fm-back:visible').count()) === 1, 'typing notes on the game shows one Back');
await p.locator('.sheet textarea').fill('They played tight on the snake side');
await p.getByRole('button', { name: 'Save note' }).click();
await p.locator('.sheet h2', { hasText: 'Notes on the whole game' }).waitFor();
await p.waitForTimeout(400);
check((await p.locator('.fm-back:visible').count()) === 1, 'checking those notes shows one Back');
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
await p.locator('.vc-actions .btn:visible').last().click();
await p.locator('.sheet h2', { hasText: 'Game over' }).waitFor();
await p.getByRole('button', { name: 'Save and review it' }).click();
await p.locator('.game-over').waitFor({ timeout: 10000 }).catch(() => {});
check(await p.locator('.game-over').isVisible(), 'Game over opens the game in Review with the game-over bar');
check((await sectionPages(p)).names.includes('Games'), 'the mode switched to Review');
check(await p.locator('.game-over .saved-badge').isVisible(), 'it says "Saved on this device"');
const ended = await p.evaluate(
  () =>
    new Promise((done) => {
      const o = indexedDB.open('keyval-store');
      o.onsuccess = () => {
        const store = o.result.transaction('keyval').objectStore('keyval');
        const all = store.getAll();
        all.onsuccess = () => done(all.result.some((v) => v && typeof v === 'object' && 'endedAt' in v && v.endedAt));
      };
    }),
);
check(ended, 'the game is saved as over on this device');
await p.getByRole('button', { name: /Back to Live/ }).click();
await p.waitForTimeout(500);
check((await sectionPages(p)).on === 'Scout' && (await p.locator('.match-open').count()) > 0, 'Back to Live is one tap, to the event’s games');

// 3 and 4. Game over in the middle of point 1, on every size: with its result on some, without it on the others.
const saved = (p) =>
  p.evaluate(
    () =>
      new Promise((done) => {
        const o = indexedDB.open('keyval-store');
        o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval').get('track:match:fit').onsuccess = (e) => done(e.target.result));
      }),
  );
const midPoint = async (name, answer, late) => {
  const p = await (await browser.newContext({ ...devices[name], serviceWorkers: 'block' })).newPage();
  p.setDefaultTimeout(10000);
  if (late) await p.clock.install();
  await p.goto(server.url);
  await p.waitForSelector('.app-shell');
  await p.waitForTimeout(2500);
  await openRunningPoint(p, { fresh: true });
  await p.locator('.film-ask .btn', { hasText: 'Live' }).tap();
  await p.locator('.thumb.start').tap();
  await p.locator('.thumb.set').waitFor();
  if (late) await p.clock.fastForward(late);
  await p.getByRole('button', { name: 'Match menu' }).tap();
  await p.getByRole('button', { name: /Game over/ }).tap();
  const sheet = p.locator('.sheet').filter({ has: p.locator('h2', { hasText: 'Game over' }) });
  await sheet.waitFor();
  const asks = /Point 1 is still going\. Who won it\?/.test(await sheet.innerText());
  if (process.env.SHOT3) await p.screenshot({ path: `${process.env.SHOT3}-${name.replace(/\W+/g, '-')}-ask.png` });
  check(asks, `${name}: it says that point 1 is still going, and asks who won it`);
  if (answer) {
    await sheet.getByRole('button', { name: answer }).tap({ timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(400);
    check(!/still going/.test(await sheet.innerText()), `${name}: once answered, it’s done asking`);
    await sheet.getByRole('button', { name: 'Save and review it' }).tap();
  } else {
    check((await sheet.getByRole('button', { name: 'Save and review it' }).count()) === 0, `${name}: saving without a result says so`);
    await sheet.getByRole('button', { name: /^Save/ }).last().tap();
  }
  await p.locator('.game-over').waitFor();
  await p.waitForTimeout(800);
  const m = await saved(p);
  const [one] = m.points;
  check(!!m.endedAt && (answer ? one.done && one.winner === (answer === 'No point' ? 'none' : 'A') : !one.done && !one.winner), `${name}: ${answer ? `point 1 is saved with its result (${one.winner})` : 'without one, point 1 stays as it was'}`);
  if (answer) check((one.clock.end === undefined) === !!late, `${name}: ${late ? `asked ${late} later, how long it lasted isn’t saved` : 'how long it lasted is saved'}`);
  const covered = await p.evaluate(() => {
    const box = (e) => e.getBoundingClientRect();
    const round = [...document.querySelectorAll('.dm-global button')].filter((e) => e.offsetWidth).map(box);
    return [...document.querySelectorAll('.game-over, .game-over *')]
      .filter((e) => e.childElementCount === 0 || e.matches('button, .saved-badge'))
      .filter((e) => round.some((r) => box(e).left < r.right && box(e).right > r.left && box(e).top < r.bottom && box(e).bottom > r.top))
      .map((e) => e.textContent.trim() || e.tagName);
  });
  if (process.env.SHOT3) await p.screenshot({ path: `${process.env.SHOT3}-${name.replace(/\W+/g, '-')}-bar.png` });
  check(!covered.length, `${name}: the round buttons cover nothing in the game-over bar${covered.length ? ` (they cover ${covered.join(', ')})` : ''}`);
  await p.close();
};
await Promise.all([
  midPoint('iPhone 15', /Impact/),
  midPoint('iPad Pro 11', 'No point', '25:00'),
  midPoint('iPhone SE (3rd gen)'),
  midPoint('iPhone 15 landscape'),
  midPoint('iPad Pro 11 landscape'),
]);

await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
