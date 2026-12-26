// Plan B step 6a (Info and Scouting tabs), on the built app (run after `npm run build`):
//   node scripts/e2e/pages.mjs [--device="iPhone 15"]
// Team and player pages have Info and Scouting tabs; the tab is remembered; a tracked player's Scouting tab shows
// the heat maps; printing shows both tabs with no buttons.
import { chromium, devices, openMode, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPad Pro 11')], serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.waitForTimeout(2500);
await openMode(page, 'Prep');
await page.locator('.mode-tab', { hasText: 'Team pages' }).click();
await page.waitForTimeout(1200);
await page.getByText('Atlanta Jungle Cats').first().click();
await page.waitForSelector('.tp-tabs');

const shown = () => page.evaluate(() => [...document.querySelectorAll('.tp-pane')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => (e.classList.contains('tp-info') ? 'info' : 'scout')));
check(JSON.stringify(await shown()) === '["scout"]', 'a team page opens on Scouting');
check(await page.getByText('Game plan against them').isVisible(), 'Scouting has the game plan and notes');
await page.getByRole('tab', { name: 'Info' }).click();
check(JSON.stringify(await shown()) === '["info"]' && (await page.locator('.tp-roster').isVisible()), 'Info has the roster');

await page.emulateMedia({ media: 'print' });
check((await shown()).length === 2, 'printing shows both tabs');
check((await page.locator('.tp-tabs').evaluate((e) => getComputedStyle(e).display)) === 'none', 'and hides the buttons');
await page.emulateMedia({ media: 'screen' });

// The tab is remembered: a player page opens on Info too.
await page.locator('.tp-player').first().click();
await page.waitForSelector('.tp-tabs');
check(JSON.stringify(await shown()) === '["info"]' && (await page.locator('.tp-facts').isVisible()), 'the player page opens on the remembered tab, Info');

// A player we tracked: Scouting shows their heat maps.
await page.getByRole('tab', { name: 'Scouting' }).click();
let heat = 0;
const back = () => page.getByRole('button', { name: '‹ Back' }).click();
await back();
await page.waitForSelector('.tp-roster');
const players = await page.locator('.tp-player').count();
for (let i = 0; i < players && !heat; i++) {
  await page.locator('.tp-player').nth(i).click();
  await page.waitForSelector('.tp-tabs');
  await page.waitForTimeout(250);
  if (await page.locator('.tile-num').count()) {
    await page.waitForSelector('.profile-maps canvas', { timeout: 5000 }).catch(() => {});
    heat = await page.locator('.profile-maps .heat-field').count();
  }
  if (!heat) {
    await back();
    await page.waitForSelector('.tp-roster');
  }
}
check(heat === 2, `a tracked player's Scouting tab shows both heat maps (${heat})`);
check(errors.length === 0, `no page errors${errors.length ? ': ' + errors[0] : ''}`);
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
