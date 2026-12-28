// E3 checks (time in bunkers, no false data), on the built app (run after `npm run build`):
//   node scripts/e2e/timeinbunkers.mjs [--shots=/some/folder]
// In a game: holding a player's circle watches them from that beat (yellow ring, saved on the point), holding again
// on the same beat leaves nothing, a tap still opens the player menu, Watch everyone carries into the next point,
// the running game clock stamps beats, and the point's video end time is saved. The bunker card shows no held percent
// from games nobody marked watched.
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots', '');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPad Pro 11 landscape'], deviceScaleFactor: 1, serviceWorkers: 'block' });
const page = await ctx.newPage();
const closeSheets = async () => {
  for (const b of await page.locator('.sheet [aria-label="Close"]').all()) await b.click().catch(() => {});
  if (await page.getByRole('button', { name: 'Close the menu' }).count()) await page.getByRole('button', { name: 'Close the menu' }).click();
};
const idb = (fn, argv) =>
  page.evaluate(
    ([src, a]) =>
      new Promise((done, fail) => {
        const o = indexedDB.open('keyval-store');
        o.onerror = () => fail(o.error);
        o.onsuccess = async () => {
          const db = o.result;
          const req = (mode, f) => new Promise((ok) => { const r = f(db.transaction('keyval', mode).objectStore('keyval')); r.onsuccess = () => ok(r.result); });
          const get = (k) => req('readonly', (s) => s.get(k));
          const put = (k, v) => req('readwrite', (s) => s.put(v, k));
          done(await new Function('get', 'put', 'a', `return (${src})(get, put, a)`)(get, put, a));
        };
      }),
    [fn.toString(), argv],
  );
const lastMatch = () => idb(async (get) => get('track:match:e3test'));
const hold = async (loc, ms = 700) => {
  const b = await loc.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
  await page.waitForTimeout(250);
};

await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.waitForTimeout(1500);

// A new game between two teams of a seeded tournament, point 1 started with both lineups, opened in Track.
const made = await idb(async (get, put) => {
  const tours = await get('track:tournaments');
  const t = tours.find((x) => x.layoutId && x.teams.filter((tm) => tm.players.length >= 5).length >= 2);
  const [ta, tb] = t.teams.filter((tm) => tm.players.length >= 5);
  const ids = (tm) => tm.players.slice(0, 5).map((p) => p.id);
  const id = 'e3test';
  const m = { id, key: 'e3:' + id, tournamentId: t.id, teamA: ta.id, teamB: tb.id, pitA: 'left', timeoutsA: 0, timeoutsB: 0, createdAt: Date.now(), updatedAt: Date.now(),
    points: [{ id: 'pt1', sideA: 'left', lineupA: ids(ta), lineupB: ids(tb), events: [], beats: [1, 0, 0], started: true }] };
  await put('track:match:' + id, m);
  const idx = (await get('track:matches')) ?? [];
  await put('track:matches', [...idx, { id, key: m.key, tournamentId: t.id, teamA: ta.id, teamB: tb.id, scoreA: 0, scoreB: 0, points: 1, createdAt: m.createdAt, updatedAt: m.updatedAt }]);
  return t.name;
});
check(!!made, `a test game in ${made}`);
await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'match', id: 'e3test' }, title: 'Track' })));
await page.reload();
await page.waitForSelector('.match .tchip', { timeout: 10000 });
await closeSheets();

// Hold a circle: watched from this beat, with a ring, and saved.
const chip = page.locator('.team-col.left .tchip').first();
await hold(chip);
check((await chip.getAttribute('class')).includes('watched'), 'holding a player’s circle marks them watched (ring)');
check(((await page.locator('.where-pill').textContent()) ?? '').includes('watching 1'), 'the top pill says how many are watched');
let m = await lastMatch();
check(m.points[0].watch?.length === 1 && m.points[0].watch[0].from === 1, 'the watch is saved on the point from this beat');
check((await page.locator('.sheet').count()) === 0 && (await page.locator('.sel-bar').count()) === 0, 'a hold does not also tap (select) the player');
if (shots) await page.screenshot({ path: `${shots}/track-watch.png` });
// The same hold again on the same beat leaves nothing behind.
await hold(chip);
m = await lastMatch();
check(!m.points[0].watch && !(await chip.getAttribute('class')).includes('watched'), 'holding again on the same beat removes it');
// A tap still selects the player, and their bar has a Watch button that does the same as the hold.
await chip.click();
await page.waitForTimeout(300);
check((await page.locator('.sel-bar').count()) === 1 && !(await chip.getAttribute('class')).includes('watched'), 'a quick tap selects (no watch)');
await page.locator('.sel-watch').click();
await page.waitForTimeout(200);
check((await chip.getAttribute('class')).includes('watched') && ((await page.locator('.sel-watch').textContent()) ?? '').includes('Watching'), 'Watch on the selected player’s bar watches them');
await page.locator('.sel-watch').click();
await page.waitForTimeout(200);
check(!(await chip.getAttribute('class')).includes('watched'), 'tapped again, it stops');
await page.locator('.sel-x').click();
await closeSheets();

// The big game clock: always up top; started here (the test game skipped Start point, which starts it on its own).
check((await page.locator('.clock-strip .cs-time').textContent()) === '0:00', 'the big game clock shows up top');
await page.locator('.cs-run').click();
await page.waitForTimeout(200);
m = await lastMatch();
check(m.gameClock?.at !== undefined, 'the clock runs on its own once started');
const tape = await page.locator('.cs-tape').boundingBox();
// Flick the strip left 400 px (8 px a second): 50 seconds later. The finger runs off the strip, and it still counts.
await page.mouse.move(tape.x + 200, tape.y + 20);
await page.mouse.down();
await page.mouse.move(tape.x, tape.y + 20, { steps: 5 });
await page.mouse.move(tape.x - 200, tape.y + 20, { steps: 5 });
await page.waitForTimeout(150);
await page.mouse.up();
await page.waitForTimeout(300);
const shown = await page.locator('.cs-time').textContent();
check(/^0:5\d$/.test(shown), `dragging the strip sets the clock, and it keeps running (${shown})`);
// Video end time for this point.
await page.getByRole('button', { name: 'Match menu' }).click();
await page.locator('.mm summary', { hasText: 'Game settings' }).click();
await page.locator('.mm summary', { hasText: 'Broadcast time' }).click();
await page.getByPlaceholder('1:23:45').fill('10:00');
await page.getByPlaceholder('1:24:30').fill('10:41');
await page.getByPlaceholder('1:23:45').click();
await page.waitForTimeout(200);
await closeSheets();
await page.waitForTimeout(300);
await hold(page.locator('.thumb.next'), 500);
m = await lastMatch();
check(m.points[0].stream === 600 && m.points[0].streamEnd === 641, 'the point’s video start and end are saved (41 seconds long)');
check(typeof m.points[0].clock?.['0:2'] === 'number' && m.points[0].clock['0:2'] >= 50000, 'a new moment is stamped with the game clock');
if (shots) await page.screenshot({ path: `${shots}/clock-strip.png` });

// Rewind: moments 1, 2, and 3 at 0:00, 0:10, and 0:20; the clock paused at 0:30. Flick back 15 s and hold Next:
// the field goes back to moment 2, and a new moment slots in at 0:15, before the old moment 3.
await idb(async (get, put) => {
  const m = await get('track:match:e3test');
  m.points[0] = { ...m.points[0], beats: [3, 0, 0], clock: { '0:1': 0, '0:2': 10000, '0:3': 20000 } };
  m.points[0].events = [{ id: 'mv3', phase: 0, beat: 3, kind: 'move', team: 'A', player: m.points[0].lineupA[0], x: 40, y: 40 }];
  m.gameClock = { acc: 30000 };
  await put('track:match:e3test', m);
});
await page.reload();
await page.waitForSelector('.match .tchip', { timeout: 10000 });
await closeSheets();
const tape2 = await page.locator('.cs-tape').boundingBox();
await page.mouse.move(tape2.x + 300, tape2.y + 20);
await page.mouse.down();
await page.mouse.move(tape2.x + 360, tape2.y + 20, { steps: 4 });
await page.mouse.move(tape2.x + 420, tape2.y + 20, { steps: 4 });
await page.waitForTimeout(150);
await page.mouse.up();
await page.waitForTimeout(400);
check((await page.locator('.cs-time').textContent()) === '0:15', 'flicked back to 0:15');
check(((await page.locator('.where-pill').textContent()) ?? '').includes('moment 2') || ((await page.locator('.where-pill').textContent()) ?? '').includes('beat 2'), 'the field goes back to the moment going on at 0:15');
await hold(page.locator('.thumb.next'), 500);
m = await lastMatch();
const c = m.points[0].clock;
check(c['0:3'] === 15000 && c['0:4'] === 20000 && m.points[0].events.find((e) => e.id === 'mv3')?.beat === 4, 'Next slots a new moment in at 0:15; the old moment 3 moves to 4 and keeps its time');
await page.locator('.where-pill').click();
await page.locator('.end-a').click();
await page.waitForTimeout(300);
const done0 = page.locator('.sheet button', { hasText: /Done|Save|Next point|Buzzer/ }).first();
if (await done0.count()) await done0.click();
await page.waitForTimeout(400);
// Back to point 1 for the rest.
await idb(async (get, put) => {
  const m = await get('track:match:e3test');
  m.points = [{ ...m.points[0], done: false, winner: undefined, clock: { ...m.points[0].clock, end: undefined } }];
  await put('track:match:e3test', m);
});
await page.reload();
await page.waitForSelector('.match .tchip', { timeout: 10000 });
await closeSheets();

// Watch everyone, from the top pill: on now, and on in the next point.
await page.locator('.where-pill').click();
await page.locator('.watch-all').click();
await page.waitForTimeout(200);
check((await page.locator('.watch-all.on').count()) === 1, 'Watch everyone turns on in the top pill');
if (shots) await page.screenshot({ path: `${shots}/track-watch-all.png` });
await closeSheets();
check((await page.locator('.team-col .tchip.watched').count()) === 10, 'everyone gets the ring');
await page.locator('.where-pill').click();
await page.locator('.end-a').click();
await page.waitForTimeout(300);
const done = page.locator('.sheet button', { hasText: /Done|Save|Next point|Buzzer/ }).first();
if (await done.count()) await done.click();
await page.waitForTimeout(400);
m = await lastMatch();
check(m.watchAll === true && m.points[1]?.watch?.[0]?.from === 1 && !m.points[1].watch[0].team, 'Watch everyone carries into the next point');
check(typeof m.points[0].clock?.end === 'number', 'the point’s end is stamped with the game clock');

// One ☰ button holds the guide and the match menu (no separate ? or ⋯).
check((await page.locator('.match-top .guide-btn').count()) === 0 && (await page.locator('.match-menu-btn').count()) === 1, 'one ☰ menu button in the header, no separate ?');
await page.locator('.match-menu-btn').click();
await page.getByRole('button', { name: /Help and how-to/ }).click();
await page.waitForTimeout(600);
const gtext = await page.evaluate(() => document.body.innerText);
check(/Track one match, point by point|Track › Match/.test(gtext), 'Help and how-to opens the guide for this screen');
if (shots) await page.screenshot({ path: `${shots}/guide.png` });
await closeSheets();

// The whole-game button in the match menu marks every point watched, and takes it off again.
await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'match', id: 'e3test' }, title: 'Track' })));
await page.reload();
await page.waitForSelector('.match', { timeout: 10000 });
await page.waitForTimeout(500);
await closeSheets();
await page.getByRole('button', { name: 'Match menu' }).click();
await page.locator('.mm summary', { hasText: 'Game settings' }).click();
await page.locator('.watch-game').click();
await page.waitForTimeout(300);
m = await lastMatch();
check(m.points.every((p) => p.watch?.some((s) => !s.team && s.from === 1 && s.until === undefined)), 'Whole game watched marks every point start to end');
if (shots) await page.screenshot({ path: `${shots}/watch-game.png` });
await page.locator('.watch-game').click();
await page.waitForTimeout(300);
m = await lastMatch();
check(m.points.every((p) => !p.watch?.some((s) => !s.team)), 'pressed again, it takes those marks off');
await closeSheets();

// The bunker card: the seeded World Cup 2026 games were never marked watched, so no held percent shows, only counts.
await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'walk' } })));
await page.reload();
await page.waitForTimeout(3000);
// The bricks sit on the center line, so go down it until a card with team rows opens (the pin there has none).
const center = page.viewportSize().width / 2;
for (let y = 240; y < 600 && !(await page.locator('.bunker-card .bc-table').count()); y += 30) {
  if (await page.locator('.bunker-card').count()) await page.locator('.bunker-card [aria-label="Close"]').click();
  await page.mouse.move(center, y);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await page.waitForTimeout(600);
}
await page.waitForSelector('.bunker-card .bc-table', { timeout: 10000 }).catch(() => {});
const held = await page.locator('.bunker-card .bc-num').first().textContent().catch(() => '');
const cells = await page.locator('.bunker-card .bc-table tbody tr td:nth-child(2)').allTextContents();
check(held.startsWith('–') && /nothing to count yet/.test(held), `unwatched games give no held percent: "${held}"`);
check(cells.length > 0 && cells.every((c) => !c.includes('%')), `no team row shows a percent from unwatched games (${cells.join(', ')})`);
check(/seen/.test(await page.locator('.bunker-card .bc-nums').textContent()), 'counts say "seen"');
if (shots) await page.screenshot({ path: `${shots}/card-unwatched.png` });

await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
