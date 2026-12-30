// Scouting on a device that's out of room, on the built app (run after `npm run build`):
//   node scripts/e2e/fulldevice.mjs [--shots=/some/folder]
// It says "Not saved" on the game, on no button, and at the top of the other pages, until it's all saved. A game, a
// recording, and a typed note made meanwhile are all there, also after leaving the game, and go in once there's room.
import { readFile } from 'node:fs/promises';
import { chromium, devices, openMode, openRunningPoint, openSettings, pickWorldCup, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

const open = async (device, tour) => {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const page = await (await browser.newContext({ ...devices[device], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block', permissions: ['microphone'] })).newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => check(false, `page error: ${e?.message ?? e}`));
  await page.route(/logistics\.sewmischief/, (r) => r.abort());
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(2500);
  if (tour) await pickWorldCup(page);
  await openRunningPoint(page, { fresh: true, tour });
  await page.locator('.film-ask').waitFor();
  return {
    page,
    check,
    line: page.locator('.not-saved'),
    shot: async (name) => shots && page.screenshot({ path: `${shots}/${device.replace(/\W+/g, '-')}-${name}.png` }),
    /** The device runs out of room, or has some again. Each save fails as it's finishing, as a full disk makes it. */
    full: (on) => page.evaluate((on) => {
      const p = IDBObjectStore.prototype;
      p.real ??= p.put;
      p.put = !on ? p.real : function (...a) {
        const r = p.real.apply(this, a);
        r.addEventListener('success', () => this.transaction.abort());
        return r;
      };
    }, on),
    /** What's on the device, not what's on screen. */
    saved: () => page.evaluate(() => new Promise((done) => {
      const o = indexedDB.open('keyval-store');
      o.onsuccess = () => {
        const s = o.result.transaction('keyval').objectStore('keyval');
        const [m, n, k] = [s.get('track:match:fit'), s.get('gamenotes:index'), s.getAllKeys()];
        s.transaction.oncomplete = () => {
          const notes = (n.result ?? []).filter((x) => x.matchId === 'fit');
          done({ points: m.result.points.length, won: m.result.points[0].winner, over: !!m.result.endedAt, waiting: notes.filter((x) => x.check).map((x) => x.kind).join(), typed: notes.find((x) => x.kind === 'text')?.text, sounds: k.result.filter((x) => notes.some((q) => x === 'gamenotes:clip:' + q.id)).length });
        };
      };
    })),
    /** Every button, box, and slider the line (or `what`) is on, even by an edge. */
    under: (what = '.not-saved') => page.evaluate((what) => {
      const line = document.querySelector(what), a = line.getBoundingClientRect();
      line.style.pointerEvents = 'auto';
      const bad = [...document.querySelectorAll('button, input, select, a, summary, .cs-time, .cs-tape')].filter((e) => {
        const b = e.getBoundingClientRect();
        const [l, r, t, u] = [Math.max(a.left, b.left), Math.min(a.right, b.right), Math.max(a.top, b.top), Math.min(a.bottom, b.bottom)];
        return r - l > 0.5 && u - t > 0.5 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && document.elementFromPoint((l + r) / 2, (t + u) / 2) === line;
      }).map((e) => (e.getAttribute('aria-label') || e.textContent || e.className).trim());
      line.style.pointerEvents = '';
      return bad;
    }, what),
    /** All its words show: on the glass, in full, and under nothing. */
    whole: () => page.evaluate(() => {
      const line = document.querySelector('.not-saved');
      const range = document.createRange();
      range.selectNodeContents(line);
      line.style.pointerEvents = 'auto';
      const ok = line.scrollWidth <= line.clientWidth && [...range.getClientRects()].every((r) => r.left >= 0 && r.right <= innerWidth && [r.left + 2, (r.left + r.right) / 2, r.right - 2].every((x) => document.elementFromPoint(x, (r.top + r.bottom) / 2) === line));
      line.style.pointerEvents = '';
      return ok;
    }),
  };
};

/** The line on the game, wherever something else can be at the top of the field. */
async function places(device) {
  const { page, check, line, shot, full, under, whole } = await open(device);
  const clear = async (when) => {
    await page.waitForTimeout(250);
    const bad = await under();
    check(!bad.length, `${when}: the line is on no button ${bad.join(', ')}`);
  };
  check(!(await line.count()), 'with room, it says nothing');
  await full(true);
  await page.locator('.film-ask .btn', { hasText: 'Live' }).tap();
  await line.waitFor();
  check((await line.innerText()) === 'Not saved. This device may be out of room', `it says so (${await line.innerText()})`);
  check(await whole(), 'and all of it can be read');
  await clear('before the point');
  await page.locator('.team-col-name').first().tap();
  await page.locator('.pick-panel').waitFor();
  await clear('picking players');
  await page.locator('.pk-done').tap();
  await page.locator('.thumb.start').tap();
  await page.locator('.thumb.set').waitFor();
  await clear('in the point');
  await shot('point');
  await page.locator('.pchip').first().tap();
  await clear('with a player picked');
  const f = await page.locator('.field-wrap').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const [x, y] = [f.x + f.width / 2, f.y + f.height * 0.45];
  for (const [type, d] of [['touchStart', 25], ['touchMove', 40], ['touchMove', 60], ['touchMove', 80], ['touchEnd']]) await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: d ? [{ x: x - d, y, id: 1 }, { x: x + d, y, id: 2 }] : [] });
  const fit = page.locator('.bk-fit');
  await fit.waitFor();
  await clear('zoomed in');
  await shot('zoomed');
  await fit.tap();
  check(!(await fit.count()), 'and Fit field still works');
  // The game's other messages are under it, and gone after about two seconds.
  await page.getByRole('button', { name: 'Match menu' }).tap();
  await page.locator('.fm-sheet summary', { hasText: 'This point' }).tap();
  await page.getByRole('button', { name: 'Save both breakouts' }).tap();
  await page.locator('.dm-btn:visible').tap();
  const toast = page.locator('.toast');
  await toast.waitFor();
  await shot('message');
  const [a, b, on] = [await line.boundingBox(), await toast.boundingBox(), await under('.toast')];
  check(b.y >= a.y + a.height && !on.length, `another message is under it, on no button ${on.join(', ')}`);
  await toast.waitFor({ state: 'detached' });
  check(await line.isVisible(), 'it stays');
  await full(false);
  await line.waitFor({ state: 'detached', timeout: 7000 }).catch(() => {});
  check(!(await line.count()), 'and goes by itself once there’s room and it’s saved');
  await page.close();
}

/** Point 1 scouted with no room, with a talk and a typed note. Out of the game, back in, Game over, and then room again. */
async function game(device) {
  const { page, check, line, shot, full, saved, under, whole } = await open(device, 'worldcup-2026-pro');
  const menu = async (what) => {
    await page.getByRole('button', { name: 'Match menu' }).tap();
    await page.locator('.fm-sheet').locator(what).first().tap();
  };
  const outside = async (where) => {
    await line.waitFor();
    await page.waitForTimeout(500);
    const bad = await under();
    check(!bad.length && (await whole()), `${where} says so too, in full and on no button ${bad.join(', ')}`);
    await shot(where);
    const end = await page.evaluate(() => {
      const box = document.querySelector('.app-page');
      for (const e of [box, ...box.querySelectorAll('.track, .home')]) e.scrollTop = 1e6;
      return innerHeight - box.getBoundingClientRect().bottom;
    });
    check(end >= 0 && end < 1 && (await whole()), 'also when it’s scrolled, and the page still ends at the bottom');
  };
  await page.locator('.film-ask .btn', { hasText: 'Live' }).tap();
  await page.locator('.thumb.start').tap();
  await page.locator('.thumb.set').waitFor();
  await page.waitForTimeout(300);
  await full(true);
  await page.evaluate(() => {
    window.said = [];
    new MutationObserver(() => document.querySelectorAll('.toast').forEach((e) => window.said.push(e.textContent))).observe(document, { subtree: true, childList: true, characterData: true });
  });
  const claims = async (when) => {
    const c = (await page.evaluate(() => window.said)).filter((s) => /saved/i.test(s));
    check(!c.length, `${when}, nothing says it's saved ${c.join(', ')}`);
  };

  const talk = await page.locator('.match-top .talk').boundingBox();
  await page.mouse.move(talk.x + talk.width / 2, talk.y + talk.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(900);
  await page.mouse.up();
  await line.waitFor();
  check(true, 'a recording that isn’t saved says so');
  await menu('button:has-text("Add a note")');
  await page.locator('.note-text').fill('Loud side');
  await page.getByRole('button', { name: 'Save note' }).tap();
  await page.locator('.note-text').waitFor({ state: 'detached' });
  await page.waitForTimeout(400);
  await claims('after a talk and a note');
  await page.locator('.slim-row .won-them, .slim-row .won-us').first().tap();
  await page.getByRole('button', { name: 'Save, same players' }).tap();
  await page.locator('.thumb.start').waitFor();
  const none = await saved();
  check(none.points === 1 && !none.won && !none.waiting && !none.sounds, `none of it is on the device yet (${JSON.stringify(none)})`);

  await menu('.pg-link');
  await outside('Scout’s list');
  await openMode(page, 'Review');
  await outside('Review');
  await openSettings(page, 'Profile');
  await outside('Profile');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Back up everything' }).tap()]);
  const idb = JSON.parse(await readFile(await file.path(), 'utf8')).idb;
  const has = [idb.find(([k]) => k === 'track:match:fit')[1].points[0].winner, ...idb.filter(([k]) => k.startsWith('gamenotes:clip:')).map(([, v]) => v.slice(0, 11)), idb.find(([k]) => k === 'gamenotes:index')[1].map((n) => n.kind).sort().join()];
  check(has.join(' ') === 'A data:audio/ clip,text', `and a backup of everything has it all (${has.join(' ')})`);
  await page.locator('.dm-btn:visible').tap();
  await page.locator('.dm-bubble', { hasText: 'Home' }).tap();
  await outside('Home');
  await page.getByRole('button', { name: 'Scout', exact: true }).tap();
  await page.locator('.now-card').tap();
  await page.locator('.match-open').first().waitFor();
  await outside('the event');
  const row = page.locator('.match-open', { hasText: /1\s*[–-]\s*0/ }).first();
  check((await row.count()) === 1, 'the list has the score');
  await row.tap();
  await page.locator('.talk-pill', { hasText: 'Check' }).waitFor();
  const was = `${await page.locator('.tc-score').allInnerTexts()}, point ${+(await page.locator('.point-select').inputValue()) + 1}`;
  check(was === '0,1, point 2', `opened again, the game is as it was left, its recording still to check (${was})`);
  check((await line.count()) === 1 && (await page.locator('.match-body > .not-saved').count()) === 1, 'and it says so once, on its field');

  await page.locator('.talk-pill').tap();
  await page.locator('.vc-actions .btn').last().tap();
  await page.locator('.talk-pill').waitFor({ state: 'detached' });
  await menu('.game-over-btn');
  await page.getByRole('button', { name: 'Save and review it' }).tap();
  await page.locator('.game-over').waitFor();
  check(!(await page.locator('.saved-badge').count()), 'after Game over, Review doesn’t say it’s saved');
  await outside('Game over');
  await full(false);
  await page.locator('.saved-badge').waitFor({ timeout: 7000 }).catch(() => {});
  check((await page.locator('.saved-badge').count()) === 1 && !(await line.count()), 'until it is, by itself, once there’s room');
  await page.reload();
  await page.waitForTimeout(1500);
  const all = await saved();
  check(all.points === 2 && all.won === 'A' && all.over && all.typed === 'Loud side' && all.sounds === 1, `closed and opened again, all of it is there (${JSON.stringify(all)})`);
  await page.close();
}

const names = ['iPhone 15', 'iPhone 15 landscape', 'iPhone SE', 'iPhone SE landscape', 'iPhone SE (3rd gen) landscape', 'iPad Mini', 'iPad Pro 11 landscape'];
const run = (what, job) => job().catch((e) => {
  failures++;
  console.log(`FAIL: ${what}: ${e.message.split('\n').slice(0, 3).join(' ')}`);
});
await Promise.all([...names.map((d) => run(d, () => places(d))), ...['iPhone 15', 'iPad Pro 11'].map((d) => run(d, () => game(d)))]);
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All passed');
process.exit(failures ? 1 : 0);
