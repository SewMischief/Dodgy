// Plan B step 2 checks, on the built app (run after `npm run build`):
//   node scripts/e2e/gameover.mjs [--device="Pixel 7"]
// 1. Game over saves the game, opens it in Review with "Saved on this device", and Back to Live is one tap.
// 2. One saved place: a reload during a game comes back to that game; a fresh start does too.
import { chromium, devices, serveDist } from './serve.mjs';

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
const mode = () => page.locator('.mode-tabs .mode-name').textContent().catch(() => '');
await page.goto(server.url);
await page.waitForSelector('.app-shell');

// Live › Track, past "who is logging", into the World Cup 2026 tournament and its first game.
await page.evaluate(() => [...document.querySelectorAll('.side-rail button')].find((b) => b.textContent.trim() === 'Live')?.click());
const who = page.getByRole('button', { name: 'Close' }).or(page.locator('.sheet [aria-label="Close"]'));
await page.getByText('World Cup 2026').first().waitFor();
if (await who.count()) await who.first().click();
await page.getByText('World Cup 2026').first().click();
const row = page.locator('.match-row').first();
await row.waitFor();
check((await row.locator('.saved-badge').count()) === 1, 'each game in the list shows "Saved on this device"');
await row.locator('.layout-open').click();
await page.waitForSelector('.match');
check((await mode()) === 'Live' || (await page.locator('.mode-tabs').count()) === 0, 'tracking a game is in Live');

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
await p.locator('.game-over').waitFor({ timeout: 10000 }).catch(() => {});
check(await p.locator('.game-over').isVisible(), 'Game over opens the game in Review with the game-over bar');
check(((await p.locator('.mode-tabs .mode-name').textContent()) ?? '') === 'Review', 'the mode switched to Review');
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
check(((await p.locator('.mode-tabs .mode-name').textContent()) ?? '') === 'Live' && (await p.locator('.match-row').count()) > 0, 'Back to Live is one tap, to the event’s games');

await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
