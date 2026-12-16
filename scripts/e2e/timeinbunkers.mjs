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
check((await page.locator('.sheet').count()) === 0, 'a hold does not also open the player menu');
if (shots) await page.screenshot({ path: `${shots}/track-watch.png` });
// The same hold again on the same beat leaves nothing behind.
await hold(chip);
m = await lastMatch();
check(!m.points[0].watch && !(await chip.getAttribute('class')).includes('watched'), 'holding again on the same beat removes it');
// A tap still opens the player's menu.
await chip.click();
await page.waitForTimeout(300);
check((await page.locator('.sheet, .pop, .popover').count()) > 0, 'a quick tap still opens the player menu');
await closeSheets();
await page.keyboard.press('Escape');

// The game clock stamps beats while it runs.
await page.getByRole('button', { name: 'Match menu' }).click();
await page.getByRole('button', { name: 'Show clock' }).click();
// Video end time for this point.
await page.locator('.menu-more summary').click();
await page.getByPlaceholder('1:23:45').fill('10:00');
await page.getByPlaceholder('1:24:30').fill('10:41');
await page.getByPlaceholder('1:23:45').click();
await page.waitForTimeout(200);
await closeSheets();
await page.waitForTimeout(300);
await hold(page.locator('.thumb.next'), 500);
m = await lastMatch();
check(m.points[0].stream === 600 && m.points[0].streamEnd === 641, 'the point’s video start and end are saved (41 seconds long)');
check(typeof m.points[0].clock?.['0:2'] === 'number', 'a new beat is stamped with the running game clock');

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

// The whole-game button in the match menu marks every point watched, and takes it off again.
await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'match', id: 'e3test' }, title: 'Track' })));
await page.reload();
await page.waitForSelector('.match', { timeout: 10000 });
await page.waitForTimeout(500);
await closeSheets();
await page.getByRole('button', { name: 'Match menu' }).click();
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
await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'editor', id: 'worldcup-2026', review: true })));
await page.reload();
await page.waitForTimeout(3000);
await page.mouse.move(767, 252);
await page.mouse.down();
await page.waitForTimeout(700);
await page.mouse.up();
await page.waitForSelector('.bunker-card .bc-table', { timeout: 10000 }).catch(() => {});
const held = await page.locator('.bunker-card .bc-num').first().textContent().catch(() => '');
const cells = await page.locator('.bunker-card .bc-table tbody tr td:nth-child(2)').allTextContents();
check(held.startsWith('–') && /not enough watched data/.test(held), `unwatched games give no held percent: "${held}"`);
check(cells.length > 0 && cells.every((c) => !c.includes('%')), 'no team row shows a percent from unwatched games');
check(/seen/.test(await page.locator('.bunker-card .bc-nums').textContent()), 'counts say "seen"');
if (shots) await page.screenshot({ path: `${shots}/card-unwatched.png` });

await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
