// What the voice check offers, on the built app (run after `npm run build`):
//   node scripts/e2e/voicecheck.mjs [--device="Pixel 7"]
// Typed game notes go through the same check as talking. "Their Dorito 2" names the other team's half, and a name only
// nearly heard starts off, as does the "shot by" that goes with it.
import { chromium, devices, openRunningPoint, serveDist } from './serve.mjs';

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
page.setDefaultTimeout(10000);
await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.waitForTimeout(2500);
await openRunningPoint(page);
await page.waitForSelector('.thumb.shoot');

await page.getByRole('button', { name: 'Match menu' }).click();
await page.getByRole('button', { name: /Game over/ }).click();
await page.getByRole('button', { name: 'Type', exact: true }).click();
await page.locator('.sheet textarea').fill('Point 1, Jackson to their Dorito 2. Point 1, Jackson to Dorito 2. Point 1, Butsolas out.');
await page.getByRole('button', { name: 'Save note' }).click();
await page.locator('.vc-list').waitFor();
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
const rows = await page.locator('.vc-row').evaluateAll((els) => els.map((e) => ({ text: e.querySelector('.vc-label')?.textContent, on: e.querySelector('input[type=checkbox]')?.checked })));
if (process.env.SHOW) console.log(rows, await page.locator('.pick-btn, .tc-name').allTextContents());
check(rows[0]?.on === true && /’s dorito 2/.test(rows[0].text), '"their Dorito 2" is on the other team’s half, and says so');
check(rows[1]?.on === true && !/’s dorito 2/.test(rows[1].text), 'a plain "Dorito 2" is still the player’s own');
check(rows[2]?.on === false && /Botsolas out/.test(rows[2].text) && /heard “butsolas”/i.test(rows[2].text), 'a name only nearly heard is offered, off, with what was heard');
await page.locator('.vc-row input[type=checkbox]').nth(2).check();
check(/Add 3/.test((await page.locator('.vc-actions .btn.primary').textContent()) ?? ''), 'ticking it adds it');

// Fixing the words keeps a line that was turned on, on; a line turned off stays off.
const box = (i) => page.locator('.vc-row input[type=checkbox]').nth(i);
await page.locator('.vc-said').nth(2).fill('Point 1, Botsolas out');
check(await box(2).isChecked(), 'fixing the name leaves the line on');
await box(1).uncheck();
await page.locator('.vc-said').nth(1).fill('Point 1, Jacksen to Dorito 2');
check(!(await box(1).isChecked()), 'a line turned off stays off when its name becomes unsure');

// Several lines about one point are all saved. Other ways to say it: a trade puts both out, and paint breaking in the barrel is its own record.
await page.locator('.vc-said').nth(0).fill('Point 1, Jackson in Dorito 2 shooting soup');
await page.locator('.vc-said').nth(1).fill('Point 1, Jackson checked out, called clean');
await page.locator('.vc-said').nth(2).fill('Point 1, Jackson trades with Botsolas');
await box(1).check();
if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
await page.locator('.vc-actions .btn.primary').click();
await page.waitForTimeout(1200);
const events = await page.evaluate(
  () =>
    new Promise((done) => {
      const o = indexedDB.open('keyval-store');
      o.onsuccess = () => {
        const q = o.result.transaction('keyval').objectStore('keyval').get('track:match:fit');
        q.onsuccess = () => done(q.result.points.flatMap((p) => p.events));
      };
    }),
);
if (process.env.SHOW) console.log(events);
const soup = events.find((e) => e.fact === 'soup');
check(soup?.kind === 'note' && !soup.spotUnknown && soup.x > 10, '“shooting soup” is saved as its own record, at the bunker');
check(events.some((e) => e.fact === 'ref'), '“checked out, called clean” is a ref check');
check(events.filter((e) => e.kind === 'out').length === 2, 'and only the trade puts anyone out: both of them');

await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
