// What the voice check offers, on the built app (run after `npm run build`):
//   node scripts/e2e/voicecheck.mjs [--device="Pixel 7"]
// Typed game notes go through the same check as talking. "Their Dorito 2" names the other team's half, and a name only
// nearly heard starts off, as does the "shot by" that goes with it. What didn't happen is never offered. On a phone, notes
// at a point's end open in place of the "Point to" sheet, and "point 1, ..." in them goes to point 1. Calls not checked
// before leaving the game, typed or spoken (with Chromium's pretend mic), are still waiting when it's opened again. That
// runs with slow saves: once calls show up to check they're saved, so closing Dodgy that very moment loses nothing.
import { chromium, devices, openRunningPoint, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

/** Leaves the game without checking what was typed or said, and comes back. Runs beside the rest. */
const waits = async () => {
  const p = await (await browser.newContext({ ...devices['iPhone 15'], serviceWorkers: 'block', permissions: ['microphone'] })).newPage();
  p.setDefaultTimeout(10000);
  await p.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const saved = put.call(this, value, key);
      const until = performance.now() + 300;
      const busy = () => performance.now() < until && (this.get('busy').onsuccess = busy);
      if (String(key).startsWith('gamenotes:')) busy();
      return saved;
    };
  });
  await p.goto(server.url);
  await p.waitForSelector('.app-shell');
  await p.waitForTimeout(2500);
  await openRunningPoint(p, { fresh: true });
  await p.locator('.film-ask .btn', { hasText: 'Live' }).tap();
  await p.locator('.thumb.start').tap();
  await p.locator('.thumb.set').waitFor();
  const pill = p.locator('.talk-pill');
  /** What the button for calls to check says, once it's done saying "Listening…". */
  const waiting = () => pill.filter({ hasText: 'Check' }).waitFor({ timeout: 4000 }).then(() => pill.textContent(), () => 'nothing').then((s) => s.trim());
  const said = () => p.locator('.vc-said').evaluateAll((els) => els.map((e) => e.value).join(' | '));
  const gameOver = async () => {
    await p.getByRole('button', { name: 'Match menu' }).tap();
    await p.getByRole('button', { name: /Game over/ }).tap();
  };
  const write = async (text) => {
    await gameOver();
    await p.getByRole('button', { name: 'Type', exact: true }).tap();
    await p.locator('.sheet textarea').fill(text);
    await p.getByRole('button', { name: 'Save note' }).tap();
  };
  const type = async (text) => {
    await write(text);
    await p.locator('.vc').waitFor();
    // Closing the menu closes the list, with nothing added yet.
    await p.locator('.dm-btn:visible').first().tap();
    await p.getByRole('button', { name: 'Not yet' }).tap();
  };
  const leaveAndOpen = async () => {
    await p.getByRole('button', { name: 'Match menu' }).tap();
    await p.locator('.fm-sheet .pg-link').tap();
    await p.locator('.match-top').waitFor({ state: 'detached' });
    await p.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'match', id: 'fit' }, title: 'Track' })));
    await p.reload();
    await p.locator('.match-top').waitFor();
  };
  await type('Point 1, Jackson out.');
  await leaveAndOpen();
  check((await waiting()) === 'Check', `typed calls still wait after leaving the game (${await waiting()})`);
  await pill.tap();
  check((await said()) === 'Point 1, Jackson out.', `with the words as typed (${await said()})`);
  await p.locator('.vc-actions .btn.primary').tap();
  await p.waitForTimeout(500);
  await leaveAndOpen();
  await p.waitForTimeout(1000);
  check((await pill.count()) === 0, 'and once they’re added, they don’t come back');

  const talk = async (button) => {
    const at = await button.boundingBox();
    await p.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
    await p.mouse.down();
    await p.waitForTimeout(900);
    await p.mouse.up();
  };
  /** Closes Dodgy the moment something this makes shows up, and opens it again. */
  const closedAt = async (what, make) => {
    await p.evaluate((what) => new MutationObserver(() => document.querySelector(what) && location.reload()).observe(document, { subtree: true, childList: true }), what);
    await Promise.all([p.waitForEvent('load'), make()]);
    await p.locator('.match-top').waitFor();
    return waiting();
  };
  const typed = await closedAt('.vc', () => write('Point 1, Jackson out.'));
  check(typed === 'Check', `typed calls still wait after closing Dodgy as they show up (${typed})`);
  await pill.tap();
  await p.locator('.vc-actions .btn').last().tap();

  // Spoken, on a phone that hasn't got its listening model yet.
  const game = await closedAt('.vc', async () => (await gameOver(), await talk(p.getByRole('button', { name: 'Hold: game notes' }))));
  check(game === 'Check', `so does a recording about the whole game (${game})`);
  await pill.tap();
  check((await p.locator('.sheet').last().innerText()).includes('Notes on the whole game'), 'and it’s still about the whole game');
  await p.locator('.vc-actions .btn, .vc-get .btn').last().tap();
  const live = await closedAt('.talk-pill', () => talk(p.locator('.match-top .talk')));
  check(live === 'Check', `and one from a point (${live})`);
  await pill.tap();
  check(await p.getByRole('button', { name: 'Get it now' }).isVisible(), 'and still asks for the listening model');
  await p.locator('.sheet [aria-label="Close"]').tap();
  // One recording that can't be read doesn't hold up the rest.
  await p.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const s = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      // The one that still waits: the one about the whole game is done with.
      s.get('gamenotes:index').onsuccess = (e) => (s.put('data:nothing', 'gamenotes:clip:' + e.target.result.find((n) => n.kind === 'clip' && n.check).id).onsuccess = done);
    };
  }));
  await type('Point 1, Botsolas out.');
  await p.reload();
  check((await waiting()) === 'Check 2', `a recording that can’t be read doesn’t hold up the rest (${await waiting()})`);
  await pill.tap();
  check(/Couldn’t listen to it/.test(await p.locator('.vc').innerText()), 'it says so');
  await p.locator('.vc-actions .btn').last().tap();
  check((await said()) === 'Point 1, Botsolas out.', `and the next calls come up (${await said()})`);
  await p.close();
};
const waited = waits().catch((e) => check(false, `leaving with calls not checked: ${e.message}`));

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
check(!rows.some((r) => /# /.test(r.text)), 'a player with no number is just their name');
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

const phone = await (await browser.newContext({ ...devices['iPhone 15'], serviceWorkers: 'block' })).newPage();
phone.setDefaultTimeout(10000);
await phone.goto(server.url);
await phone.waitForSelector('.app-shell');
await phone.waitForTimeout(2500);
await openRunningPoint(phone, { fresh: true });
await phone.locator('.film-ask .btn', { hasText: 'Live' }).tap();
const list = phone.locator('.vc-list');
const sheet = phone.locator('.sheet h2, .sheet-title', { hasText: 'Point to' });
/** Plays a point, then types this in its notes. */
const noted = async (text) => {
  await phone.locator('.thumb.start').tap();
  await phone.locator('.thumb.set').waitFor();
  await phone.waitForTimeout(400);
  await phone.locator('.btn.won-us, .btn.won-them').first().tap();
  await phone.locator('.sheet').getByRole('button', { name: 'Type', exact: true }).tap();
  await phone.locator('.sheet textarea').fill(text);
  await phone.getByRole('button', { name: 'Save note' }).tap();
  await list.waitFor();
  return phone.locator('.vc-row').evaluateAll((els) => els.map((e) => `${e.querySelector('input[type=checkbox]')?.checked ? 'on' : 'off'}: ${e.querySelector('.vc-label')?.textContent}`));
};
const nothing = await noted('Nobody got shot. Jackson was not out. Jackson didn’t get to Dorito 2. Is Jackson out?');
check(nothing.length === 4 && nothing.every((r) => r.startsWith('off')), `calls that say it didn’t happen are all off: ${nothing.join(' | ')}`);
check((await sheet.count()) === 0, 'the notes open in place of the “Point to” sheet');
if (process.env.SHOT3) await phone.screenshot({ path: process.env.SHOT3 });
await phone.locator('.vc-actions .btn').last().tap();
await phone.getByRole('button', { name: 'Save, same players' }).tap();
const saved = () => phone.evaluate(() => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval').get('track:match:fit').onsuccess = (e) => done(e.target.result.points.map((p) => p.events.map((x) => x.kind).join())));
}));
await phone.waitForTimeout(500);
check((await saved())[0] === '', 'and nothing about them is saved');
// A quoted word here once closed the whole screen.
const two = await noted('Point 1, Jackson got “killed”. Jackson to Dorito 2.');
check(/^on: Point 1 · .*Jackson out/.test(two[0]) && /^off: .*Jackson to dorito 2.*only if it’s about this point, not point 1/.test(two[1]), `in point 2’s notes, “point 1” goes to point 1, and what comes after asks: ${two.join(' | ')}`);
if (process.env.SHOT4) await phone.screenshot({ path: process.env.SHOT4 });
await phone.locator('.vc-actions .btn.primary').tap();
await phone.waitForTimeout(800);
check(JSON.stringify((await saved()).slice(0, 2)) === '["out",""]', `the out is saved in point 1 (${JSON.stringify(await saved())})`);
check((await sheet.count()) === 1, 'and the “Point to” sheet is back');

await waited;
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
