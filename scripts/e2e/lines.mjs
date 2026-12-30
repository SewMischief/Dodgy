// Whole lines (V1, Dec 29), on the built app (run after `npm run build`):
//   node scripts/e2e/lines.mjs [--shots=<folder>]
// When a point ends, a team's earlier fives are offered, and nobody is on next without a tap: 5 taps from "won" to
// Start for two new lines (15 before). Also: one team only, a cause button, Undo, swapping one player, and that
// it all shows with no scroll. Real touches, on a copy of a real World Cup 2026 game.
import { chromium, devices, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();
const phone = { ...devices['iPhone 15 Pro'], viewport: { width: 402, height: 735 } };
const SCREENS = { iPhone: phone, 'iPhone sideways': { ...devices['iPhone 15 Pro landscape'], viewport: { width: 844, height: 382 } }, iPad: devices['iPad Pro 11 landscape'], 'iPad upright': devices['iPad Pro 11'] };

async function run(device) {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...SCREENS[device], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const wait = (ms) => page.waitForTimeout(ms);
  const db = (key, put) => page.evaluate(([key, put]) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const t = o.result.transaction('keyval', 'readwrite');
      const s = t.objectStore('keyval');
      let out;
      if (put) s.put(put, key);
      else s.get(key).onsuccess = (e) => (out = e.target.result);
      t.oncomplete = () => done(out);
    };
  }), [key, put]);
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await wait(2000);

  const real = await db('track:match:wc26-bc-dyn-hur');
  const list = await db('track:matches');
  /** The real game up to point n, which is still being played. */
  const open = async (n, change = () => {}) => {
    const points = structuredClone(real.points.slice(0, n));
    // Scouted the way points are now: each player with steps of their own.
    for (const k of ['done', 'winner', 'cause']) delete points.at(-1)[k];
    Object.assign(points.at(-1), { events: [], steps: {}, beats: [1, 0, 0], film: true });
    const g = { ...real, id: 'fit', key: 'fit', film: false, points };
    change(g);
    await db('track:match:fit', g);
    if (!list.some((h) => h.id === 'fit')) await db('track:matches', [...list, { ...list.find((h) => h.id === real.id), id: 'fit', key: 'fit' }]);
    await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'match', id: 'fit' }, title: 'Track' })));
    await page.reload();
    await page.waitForSelector('.won-them:visible, .won-us:visible');
    await wait(500);
  };
  let taps = 0;
  const tap = async (l) => (await l.first().tap(), taps++, await wait(300));
  const won = () => page.locator('.won-them:visible, .won-us:visible', { hasText: /dynasty/i });
  const rows = (team) => page.getByRole('group', { name: team }).locator('.nl-row');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const last = async () => (await wait(500), (await db('track:match:fit')).points.at(-1));
  const pic = (n) => shots && page.screenshot({ path: `${shots}/${device.replaceAll(' ', '-')}-${n}.png` });
  const same = (a, b) => [...a].sort().join() === [...b].sort().join();
  const [five5, five7, now9] = [real.points[4].lineupA, real.points[6].lineupB, real.points[8]];

  await open(9);
  await tap(won());
  check((await page.locator('.nl-row[aria-pressed=true]').count()) === 0, 'nothing is picked until a tap');
  check((await button('Save, same players').count()) === 1 && (await button('Save, new players').count()) === 1, 'both Save buttons are still there');
  const box = await page.locator('.sheet').evaluate((s) => [s.scrollHeight, s.clientHeight]);
  check(device === 'iPhone sideways' || box[0] <= box[1] + 1, `the sheet shows with no scroll (${box})`);
  check((await page.locator('.nl-row').evaluateAll((r) => Math.min(...r.map((x) => x.getBoundingClientRect().height)))) >= 44, 'rows are at least 44 px');
  const save = await button('Save, same players').boundingBox();
  check(save.y + save.height <= page.viewportSize().height, 'Save is on screen');
  await pic('offered');
  // Newest first: after the one just on comes point 8's five, then point 5's.
  check((await rows('Dynasty').count()) === 3 && (await rows('Hurricanes').count()) === 2, `Dynasty ${await rows('Dynasty').count()} fives, Hurricanes ${await rows('Hurricanes').count()}`);
  await tap(rows('Dynasty').nth(2));
  check((await button('Save, then pick Hurricanes').count()) === 1, 'one team picked: Save says who is left');
  await tap(rows('Hurricanes').nth(1));
  await pic('picked');
  await tap(button('Save'));
  let p = await last();
  check(same(p.lineupA, five5) && same(p.lineupB, five7), 'both lines are on for the next point');
  await pic('next');
  await tap(page.locator('.thumb.start'));
  check((await last()).started && taps === 5, `${taps} taps from "won" to a started point`);
  const old = (await db('track:match:fit')).points;
  check(old.slice(0, 9).every((q, i) => q.lineupA.join() === real.points[i].lineupA.join() && q.lineupB.join() === real.points[i].lineupB.join()), 'no older point changed');

  // One team only, tapped again to let it go, and the other left to pick.
  await open(9);
  await tap(won());
  await tap(rows('Dynasty').nth(1));
  await tap(rows('Dynasty').nth(1));
  check((await button('Save, same players').count()) === 1, 'a second tap lets a line go');
  await tap(rows('Hurricanes').nth(0));
  await tap(page.locator('.sheet .chip', { hasText: 'Buzzer' }));
  p = await last();
  check(!p.lineupA.length && same(p.lineupB, now9.lineupB), 'a cause button saves only the line that was tapped');
  check((await db('track:match:fit')).points[8].cause === 'Buzzer', 'and the cause');
  check(await page.locator('.thumb.start').isDisabled(), 'no Start until the other team is picked');
  await tap(page.locator('.thumb.undo'));
  check((await db('track:match:fit').then(async (m) => (await wait(500), (await db('track:match:fit')).points.length))) === 9, 'one Undo takes it back');

  // Swap one player before Start.
  await open(9);
  await tap(won());
  await tap(rows('Dynasty').nth(2));
  await tap(rows('Hurricanes').nth(1));
  await tap(button('Save'));
  taps = 0;
  await tap(page.locator('.team-col-name.pick-btn', { hasText: 'Dynasty' }));
  await tap(page.locator('.pk-picked .pk-num'));
  await tap(page.locator('.pk-row', { hasText: 'Yarber' }));
  p = await last();
  check(taps === 3 && p.lineupA.filter((x) => five5.includes(x)).length === 4 && p.lineupA.length === 5, 'one player swaps in 3 taps');

  // A penalty that carries over: that team starts short, so none of its fives are offered.
  await open(9, (g) => g.points[8].events.push({ id: 'pen', phase: 2, beat: 1, kind: 'penalty', team: 'A', player: g.points[8].lineupA[0], x: 20, y: 20, level: 'minor', text: 'carry' }));
  await tap(won());
  check((await rows('Dynasty').count()) === 0 && (await rows('Hurricanes').count()) === 2, 'a team that starts short is offered no five');

  // A short team nobody picked yet, when the point gets its result: nobody is put on for them (Dodgy's find on PR 360).
  const nobody = (g) => Object.assign(g.points[8], { shortA: 1, lineupA: [] });
  await open(9, nobody);
  await tap(won());
  await tap(button('Save, new players'));
  p = await last();
  check(!p.lineupA.length && !p.lineupB.length, `new players: nobody is on until picked (${p.lineupA.length}, ${p.lineupB.length})`);
  await open(9, nobody);
  await tap(won());
  await tap(rows('Hurricanes').nth(1));
  await tap(button('Save, then pick Dynasty'));
  p = await last();
  check(!p.lineupA.length && same(p.lineupB, five7), `only the team tapped is on (${p.lineupA.length}, ${p.lineupB.length})`);

  // The first points of a game look as they always did.
  await open(1);
  await pic('first');
  await tap(won());
  check((await page.locator('.nl').count()) === 0, 'nothing to offer yet: the sheet is as before');
  await ctx.close();
}
await Promise.all(Object.keys(SCREENS).map((d) => run(d).catch((e) => (failures++, console.log(`FAIL: ${d}: ${e.message.split('\n').slice(0, 4).join(' ')}`)))));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
process.exit(failures ? 1 : 0);
