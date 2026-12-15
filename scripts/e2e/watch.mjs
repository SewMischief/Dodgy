// Plan B step 8 (watchers), on the built app (run after `npm run build`):
//   node scripts/e2e/watch.mjs [--device="Pixel 7"]
// Prep › Watchers makes a QR code and link per game; the link opens the small watcher page with only public info;
// a watcher scouts a point, adds a team note, and sends a copy back as a file.
import { readFile } from 'node:fs/promises';
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPad Pro 11')], serviceWorkers: 'block', acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.waitForTimeout(2500);

// The coach's side: World Cup 2026 is being set up and has a schedule.
await page.locator('.ev-strip .ev-card', { hasText: 'World Cup 2026' }).click();
await page.getByRole('button', { name: /Watchers in the stands/ }).click();
await page.locator('.wq-games button').first().click();
await page.waitForSelector('.wq-code svg');
check(true, 'a game gets its own QR code');
const url = await page.getByRole('link', { name: 'Try it' }).getAttribute('href');
const hash = url.split('#')[1];
console.log(`  one-game link: ${url.length} characters`);
check(/watch\.html#w=/.test(url) && url.length < 1000, 'its link opens the watcher page, with the game packed after the #');

// The watcher's side, on their own phone (a fresh browser, nothing from the app).
const fan = await (await browser.newContext({ ...devices['iPhone 15'], acceptDownloads: true })).newPage();
const bytes = [];
fan.on('response', async (r) => { try { bytes.push((await r.body()).length); } catch { /* redirects */ } });
fan.on('pageerror', (e) => errors.push('watcher: ' + e.message));
await fan.goto(new URL('watch.html#' + hash, server.url).href);
await fan.waitForSelector('.w-game');
await fan.waitForTimeout(500);
const kb = bytes.reduce((a, b) => a + b, 0) / 1024;
console.log(`  watcher page download: ${kb.toFixed(0)} KB (uncompressed)`);
check(!(await fan.evaluate(() => 'serviceWorker' in navigator && navigator.serviceWorker.controller)), 'the watcher page installs nothing');
check(!/notes|photo|data:image/.test(await fan.evaluate(() => decodeURIComponent(location.hash))), 'the link carries no notes or photos');
check(await fan.locator('.w-game').count() === 1, 'it shows the one game');

await fan.getByPlaceholder(/Your name/).fill('Sam Fan');
await fan.locator('.w-game').click();
await fan.getByRole('button', { name: '▶ Point starts' }).click();
await fan.waitForTimeout(1100);
await fan.locator('.w-player').first().click();
check(await fan.locator('.w-player.out').count() === 1, 'tapping a player marks them out');
await fan.getByPlaceholder('Note on this point').fill('snake side rush');
await fan.getByRole('button', { name: 'Add', exact: true }).click();
await fan.locator('.w-row .w-primary').first().click();
check((await fan.locator('.w-score b').first().innerText()) === '1', 'the score moves on for the next point');
await fan.getByRole('button', { name: 'Jump in here' }).click();
// A long note (random letters don't pack small), so sending back takes several QR codes.
const noise = Array.from({ length: 1500 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
await fan.getByPlaceholder('What’s happening?').fill('they switched to a zone ' + noise);
await fan.getByRole('button', { name: 'Save note' }).click();
await fan.getByRole('button', { name: '‹ Games' }).click();
await fan.getByRole('button', { name: /Note about a team/ }).click();
await fan.getByPlaceholder('What did you see?').fill('coach calls the breaks from the pit');
await fan.getByRole('button', { name: 'Save note' }).click();

await fan.reload();
await fan.waitForSelector('.w-game');
check((await fan.locator('.w-game em').innerText()).includes('1 points'), 'their scouting is still there after a reload');

const [dl] = await Promise.all([fan.waitForEvent('download'), fan.getByRole('button', { name: /Send to the coach/ }).click()]);
const copy = JSON.parse(await readFile(await dl.path(), 'utf8'));
check(copy.kind === 'dodgy-watch' && copy.by === 'Sam Fan' && copy.games[0].points.length === 1 && copy.games[0].points[0].outs.length === 1 && copy.games[0].points[0].outs[0].s >= 1, 'Send gives a copy with the point, the out (seconds into the point), and the name');
check(copy.games[0].jumps.length === 1 && copy.notes.length === 1, 'and the jump-in note and the team note');

// Back on the coach's device: Import the file, then Review › Games shows it, and the team's page has the note.
await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.evaluate(() => document.querySelector('.side-rail .rail-logo-btn')?.click());
await page.waitForSelector('.this-device');
await page.locator('.this-device input[type=file]').setInputFiles(await dl.path());
await page.waitForTimeout(800);
check(await page.getByText(/Scouting from Sam Fan added: 1 game and 1 team note/).isVisible(), 'Import takes the watcher file in');
await page.evaluate(() => [...document.querySelectorAll('.side-rail button')].find((b) => b.textContent.trim() === 'Review')?.click());
await page.locator('.mode-tab', { hasText: 'Games' }).click();
await page.waitForSelector('.review-home');
await page.evaluate((ev) => localStorage.setItem('dodgy:review:tour', ev), copy.ev);
await page.locator('.mode-tab', { hasText: 'Stats' }).click();
await page.locator('.mode-tab', { hasText: 'Games' }).click();
await page.waitForTimeout(800);
const watched = page.locator('.rv-games li', { hasText: '1 of 1 watchers' });
check(await watched.isVisible(), 'Review › Games lists the game under From watchers');
await watched.locator('button').click();
await page.waitForSelector('.wg-points li');
check(await page.locator('.wg-outs li').count() === 1 && (await page.getByText('snake side rush').isVisible()), 'it shows the out and the point note');
await page.getByRole('button', { name: 'Leave out' }).click();
await page.waitForTimeout(300);
check(await page.getByRole('button', { name: 'Add back' }).isVisible() && (await page.locator('.wg-points li').count()) === 0, 'a watcher can be left out, and added back');
await page.getByRole('button', { name: 'Add back' }).click();
await page.locator('.sheet [aria-label="Close"]').click();
// The team note waits in that team's inbox.
await page.evaluate(() => { localStorage.removeItem('dodgy:place'); });
await page.evaluate(() => [...document.querySelectorAll('.side-rail button')].find((b) => b.textContent.trim() === 'Prep')?.click());
await page.locator('.mode-tab', { hasText: 'Team pages' }).click();
await page.waitForTimeout(800);
await page.getByText(copy.notes[0].team, { exact: true }).first().click();
await page.waitForSelector('.tp-tabs');
check(await page.getByText('New from watchers (1)').isVisible(), "the team note waits, marked new, on the team's Scouting tab");
await page.getByRole('button', { name: 'Keep', exact: true }).click();
await page.waitForTimeout(300);
check(!(await page.getByText('New from watchers').isVisible()) && (await page.getByText('coach calls the breaks from the pit').isVisible()), 'Keep adds it to the team notes');

// Sending back by QR codes, read with Scan (from photos here, since the test browser has no camera).
await fan.getByRole('button', { name: /Send by QR codes/ }).click();
await fan.waitForSelector('.wq-code svg');
const total = +(await fan.locator('.w-center b').innerText()).match(/of (\d+)/)[1];
if (total > 1) await fan.getByRole('button', { name: 'Pause' }).click();
const shots = [];
for (let i = 0; i < total; i++) {
  const f = `/tmp/dodgy-e2e-qr-${i}.png`;
  await fan.locator('.wq-code').screenshot({ path: f });
  shots.push(f);
  if (total > 1) await fan.getByRole('button', { name: 'Next ›' }).click();
}
console.log(`  QR codes to send back: ${total}`);
await page.evaluate(() => document.querySelector('.side-rail .rail-logo-btn')?.click());
await page.waitForSelector('.this-device');
await page.getByRole('button', { name: /Scan watcher QR codes/ }).click();
await page.locator('.sheet input[type=file]').setInputFiles(shots.reverse());
await page.waitForTimeout(1500);
check(total > 1 && (await page.getByText(/Scouting from Sam Fan added/).last().isVisible()), `Scan reads the ${total} QR codes, in any order, and brings the copy in`);
await page.getByRole('button', { name: 'Done' }).click();

await fan.goto(new URL('watch.html#nope', server.url).href);
await fan.reload();
await fan.waitForTimeout(500);
check(await fan.getByText('isn’t a Dodgy watcher link').isVisible(), 'a broken link shows a plain message');
check(errors.length === 0, `no page errors${errors.length ? ': ' + errors[0] : ''}`);
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
