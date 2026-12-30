// Getting back to a finished game to fix it, on the built app (run after `npm run build`):
//   node scripts/e2e/fixgame.mjs [--shots=<folder>]
// After Game over it's under Finished in Scout, New match opens it, and Stats has a way back. Stats opens on the game
// whatever name its scout gave it, and on another event it drops the last one's filters. A point one scout tapped in late
// is asked about when nothing tells if it's one point or two.
import { chromium, devices, openRunningPoint, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();

const addGames = (page) =>
  page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      const [keys, vals] = [st.getAllKeys(), st.getAll()];
      vals.onsuccess = () => {
        const db = Object.fromEntries(keys.result.map((k, i) => [k, vals.result[i]]));
        const fit = db['track:match:fit'];
        const tour = db['track:tournaments'].find((t) => t.id === fit.tournamentId);
        const us = tour.teams.find((t) => t.id === fit.teamA);
        const them = tour.teams.filter((t) => t !== us && t.id !== fit.teamB && t.players.length > 5)[0];
        const ids = (t) => t.players.slice(0, 5).map((p) => p.id);
        const T = Date.now() - 7200000;
        const point = (id, min, winner) => {
          const lineupA = ids(us);
          const lineupB = ids(them);
          return { id, sideA: 'left', lineupA, lineupB, events: [], steps: Object.fromEntries([...lineupA.map((p) => ['A:' + p, [null]]), ...lineupB.map((p) => ['B:' + p, [null]])]), beats: [1, 0, 0], started: true, done: true, winner, began: T + min * 60000, ended: T + min * 60000 + 60000 };
        };
        const log = (id, staffName, name, points) => ({ id, key: `${tour.id}:${[us.id, them.id].sort().join('-')}:${name.toLowerCase()}`, label: name, tournamentId: tour.id, layoutId: tour.layoutId, teamA: us.id, teamB: them.id, pitA: 'left', points, timeoutsA: 0, timeoutsB: 0, staff: staffName, staffName, watching: 'both', imported: staffName !== 'Ann', createdAt: T, updatedAt: T, endedAt: T + 3600000 });
        const all = [
          log('a1', 'Ann', 'Quarterfinal', [point('a1', 0, 'A'), point('a2', 5, 'B'), point('a3', 30, 'A')]),
          // Bo named it differently, and tapped the second point in 4 minutes late, for the other team.
          log('b1', 'Bo', 'Quarters', [point('b1', 0, 'A'), point('b2', 9, 'A'), point('b3', 30, 'A')]),
        ];
        for (const m of all) st.put(m, 'track:match:' + m.id);
        st.put([...db['track:matches'], ...all.map(({ points: _, ...m }) => m)], 'track:matches');
        st.transaction.oncomplete = () => done({ tour: tour.id, us: us.id, them: them.id });
      };
    };
  }));

await Promise.all(['iPhone SE', 'iPhone 15', 'iPad Pro 11'].map(async (device) => {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const fits = async (what) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(over <= 0, `${what} fits the width (${over} px over)`);
  };
  const pic = async (name) => shots && (await page.waitForTimeout(400), await page.screenshot({ path: `${shots}/fixgame-${device.replace(/\W+/g, '-')}-${name}.png` }));
  const at = async (start) => {
    await page.evaluate((s) => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: s, title: 'Scout' })), start);
    await page.reload();
    await page.waitForSelector('.app-shell');
  };
  const menu = () => page.getByRole('button', { name: 'Match menu' }).tap();
  try {
    await page.goto(server.url);
    await page.waitForSelector('.app-shell');
    await page.waitForTimeout(2500);
    await openRunningPoint(page);
    await page.waitForSelector('.match');
    const made = await addGames(page);
    const list = { name: 'tour', id: made.tour };

    // New match says it's here, and opens it.
    await at(list);
    await page.locator('.pg-add').tap();
    const [a, b] = await page.locator('.sheet select').all();
    await a.selectOption(made.us);
    await b.selectOption(made.them);
    await page.locator('.sheet input.text-input').fill('Quarterfinal');
    await page.getByRole('button', { name: 'Open it' }).waitFor();
    await fits('New match');
    await page.getByRole('button', { name: 'Open it' }).scrollIntoViewIfNeeded();
    await pic('new-match');
    await page.getByRole('button', { name: 'Open it' }).tap();
    await page.waitForSelector('.match');
    check(true, 'New match opens the one you already have');

    // Finished, folded away, and back on the list once it's opened again.
    await at(list);
    const fold = page.locator('details.fold', { hasText: 'Finished' });
    await fold.waitFor();
    check(!(await fold.evaluate((d) => d.open)), 'finished games are folded away');
    await fold.locator('summary').tap();
    check(/2 staff logs/.test(await fold.locator('.match-open').first().innerText()), 'the finished game is there, both logs as one');
    await fits('the list');
    await pic('finished');
    await fold.locator('.match-open').first().tap();
    await page.waitForSelector('.match');

    // Stats, from this log and from the one with another name, and back.
    await menu();
    await page.getByRole('button', { name: 'Stats and replay' }).tap();
    await page.locator('.stats-page').waitFor();
    check(!(await page.getByText('Pick one match').count()), 'Stats opens on the game');
    await fits('Stats');
    await pic('stats');
    await page.locator('.pg-sub .pg-link', { hasText: '‹ Game' }).tap();
    await page.waitForSelector('.match');
    check(true, 'and there’s a way back to it');
    await menu();
    await page.getByRole('button', { name: 'Reopen this game' }).tap();
    await page.waitForTimeout(400);
    await at(list);
    await page.locator('.home > section .match-open', { hasText: '2 staff logs' }).waitFor();
    check(true, 'opened again, it’s on the list, though a teammate’s log says it’s over');
    for (const id of ['a1', 'b1']) {
      await at({ name: 'stats', matchId: id });
      await page.locator('.stats-page').waitFor();
      check(!(await page.getByText('Pick one match').count()), `Stats opens on the game from ${id === 'a1' ? 'Ann' : 'Bo'}’s log`);
    }

    // Another event: the last one's team isn't still picked.
    await page.locator('.pg-filter', { hasNot: page.locator('select') }).tap();
    const team = page.locator('.filters select').nth(1);
    await team.selectOption(made.them);
    const event = page.locator('.pg-head select');
    const other = await event.locator('option').evaluateAll((os, t) => os.map((x) => x.value).find((v) => v && v !== t), made.tour);
    await event.selectOption(other);
    const picked = await team.evaluate((s) => [s.value, s.selectedOptions[0]?.textContent, s.selectedIndex]);
    check(picked[2] >= 0 && picked[0] !== made.them, `another event drops the team picked (${picked[1]})`);
    await event.selectOption('');
    const names = await team.locator('option').allInnerTexts();
    check(names.length > 2 && names.filter((n) => /Uprising/.test(n)).length === 1, 'the season lists the Uprising once');

    // The point tapped in late, for the other team.
    await at({ name: 'combined', key: `${made.tour}:${[made.us, made.them].sort().join('-')}:quarterfinal` });
    await page.locator('.cg-top .btn.primary').waitFor();
    const score = async () => (await page.locator('.pg-title').innerText()).match(/\d+–\d+/)?.[0];
    const two = await score();
    await page.locator('.cg-top .btn.primary').tap();
    await page.getByRole('heading', { name: 'Is this one point, or two?' }).waitFor();
    await fits('one point or two');
    await pic('one-or-two');
    check(two === '3–1', `it counts as two until someone picks (${two})`);
    await page.locator('.cg-side', { hasText: 'One' }).first().tap();
    await page.waitForTimeout(500);
    await pic('after');
    check(true, 'and it can be picked');
  } catch (e) {
    check(false, e.message.split('\n').slice(0, 12).join(' '));
    await pic('failed');
  }
  await ctx.close();
}));
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All passed');
process.exitCode = failures ? 1 : 0;
