// Two scouts' logs that don't line up by themselves, on the built app (run after `npm run build`):
//   node scripts/e2e/samegame.mjs [--shots=<folder>]
// One scout per team, a game named differently on each device, two winners, and two different players: every player is
// there, logs join only when it's sure or someone says so (and can be taken back), and nothing is decided without asking.
import { chromium, devices, openMenuItem, openMode, openPage, openRunningPoint, serveDist } from './serve.mjs';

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
        const others = tour.teams.filter((t) => t !== us && t.id !== fit.teamB && t.players.length > 5).slice(0, 3);
        const ids = (t, a = 0) => t.players.slice(a, a + 5).map((p) => p.id);
        const unknown = ['?1', '?2', '?3', '?4', '?5'];
        const T = Date.now() - 7200000;
        let n = 0;
        const point = (id, at, lineupA, lineupB, winner, runs) => {
          const steps = {};
          const events = runs.map(([team, player, x, y]) => {
            steps[`${team}:${player}`] = [null];
            return { id: id + n++, kind: 'move', team, player, phase: 0, beat: 1, x, y, path: [team === 'A' ? 3 : 147, 60, x, y] };
          });
          return { id: 'pt' + id + n++, sideA: 'left', lineupA, lineupB, events, steps, beats: [1, 0, 0], started: true, done: true, winner, ...(at !== null && { began: T + at, ended: T + at + 90000 }) };
        };
        const log = (id, staffName, them, name, points, i) => ({ id, key: `${tour.id}:${[us.id, them.id].sort().join('-')}:${name.toLowerCase()}`, label: name, tournamentId: tour.id, layoutId: tour.layoutId, teamA: us.id, teamB: them.id, pitA: 'left', points, timeoutsA: 0, timeoutsB: 0, staff: staffName, staffName, watching: 'both', imported: staffName !== 'Ann', createdAt: T + i, updatedAt: T });
        const [p, q, r] = others;
        const [A, P, Q, R] = [ids(us), ids(p), ids(q), ids(r)];
        const six = [...A.slice(0, 4), us.players[5].id];
        const all = [
          // One team each, and the game is named differently.
          log('a1', 'Ann', p, 'Quarterfinal', [point('a1', 0, A, unknown, 'A', A.map((x, i) => ['A', x, 40, 20 + i * 18]))], 0),
          log('b1', 'Bo', p, 'Quarters', [point('b1', 1500, unknown, P, 'A', P.map((x, i) => ['B', x, 110, 20 + i * 18]))], 1),
          // Two winners for point 2, and two different fifth players in point 1.
          log('a2', 'Ann', q, 'Semi', [point('a2', 600000, A, Q, 'A', [['A', A[4], 45, 30]]), point('a2', 900000, A, Q, 'A', [])], 2),
          log('b2', 'Bo', q, 'Semi', [point('b2', 601000, six, Q, 'A', [['A', six[4], 45, 30]]), point('b2', 901000, A, Q, 'B', [])], 3),
          // No times, and two names: only someone who was there can say.
          log('a3', 'Ann', r, 'Final', [point('a3', null, A, R, 'A', [['A', A[0], 45, 30]])], 4),
          log('b3', 'Bo', r, 'Finals', [point('b3', null, A, R, 'A', [['A', A[1], 45, 80]])], 5),
        ];
        for (const m of all) st.put(m, 'track:match:' + m.id);
        st.put([...db['track:matches'], ...all.map(({ points: _, ...m }) => m)], 'track:matches');
        st.transaction.oncomplete = () => done({ tour: tour.id, teams: [p, q, r].map((t) => t.name) });
      };
    };
  }));
const read = (page, id) => page.evaluate((id) => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval').get('track:match:' + id).onsuccess = (e) => done(e.target.result));
}), id);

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
  const pic = async (name) => shots && (await page.waitForTimeout(400), await page.screenshot({ path: `${shots}/samegame-${device.replace(/\W+/g, '-')}-${name}.png` }));
  const back = async () => (await page.locator('.pg-sub .pg-link').first().tap(), await page.locator('.review-home .rv-settle, .review-home .rv-line').first().waitFor());
  const text = async (sel) => (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ');
  try {
    await page.goto(server.url);
    await page.waitForSelector('.app-shell');
    await page.waitForTimeout(2500);
    await openRunningPoint(page);
    await page.waitForSelector('.match');
    const made = await addGames(page);
    const bo = async () => JSON.stringify(await Promise.all(['b1', 'b2', 'b3'].map((id) => read(page, id))));
    const before = await bo();
    await page.evaluate((t) => {
      localStorage.setItem('dodgy:review:tour', t);
      localStorage.removeItem('dodgy:place');
    }, made.tour);
    await page.reload();
    await page.waitForSelector('.app-shell');
    await openMode(page, 'Review');
    await page.waitForTimeout(500);
    await openPage(page, 'Games');
    await page.locator('.rv-settle').first().waitFor();
    const asks = await page.locator('.rv-settle').allInnerTexts();
    check(asks.length === 2 && /one game or two/.test(asks[0]) && asks[0].includes(made.teams[2]) && /2 to settle/.test(asks[1]), `only what isn't sure is asked (${asks.join(' | ').replace(/\n/g, ', ')})`);
    await fits('Review');
    await pic('review');

    // Joined by when it was played, with each scout's own team.
    const open = async (team) => {
      const line = page.locator('.rv-cols button.rv-line', { hasText: team });
      // It can be in a folded bracket, one open at a time.
      for (const f of await page.locator('.rv-cols .fm-fold').all()) if (!(await line.count())) await f.tap();
      await line.first().tap();
    };
    await open(made.teams[0]);
    await page.locator('.cg-grid').waitFor();
    check(!/Unknown/.test(await text('.cg-grid')) && (await page.locator('.cg-grid tbody td .cg-no').count()) === 0, 'one scout per team: all ten players are there');
    check(/Nothing to settle/.test(await text('.cg-top')), 'and there’s nothing to ask');
    await pic('one-each');
    await back();

    // Two winners, and two players.
    await page.locator('.rv-settle', { hasText: 'to settle' }).tap();
    await page.locator('.cg-grid').waitFor();
    check(/1–0/.test(await text('.pg-title')), 'a point two scouts gave to different teams is nobody’s yet');
    await fits('a combined game');
    await pic('settle-game');
    await page.locator('.cg-top .btn.primary').tap();
    await page.getByRole('heading', { name: 'Who played this point?' }).waitFor();
    check((await page.locator('.cg-side').count()) === 2, 'it asks who played');
    await fits('who played');
    await pic('who-played');
    await page.locator('.cg-side').nth(1).tap();
    await page.getByRole('heading', { name: 'Who won this point?' }).waitFor();
    await fits('who won');
    await pic('who-won');
    await page.locator('.cg-side').nth(1).tap();
    await page.locator('.cg-grid').waitFor();
    check(/1–1/.test(await text('.pg-title')) && /Nothing to settle/.test(await text('.cg-top')), 'both picks count at once');
    await back();

    // One game or two: join, take it back, and join by hand.
    await page.locator('.rv-settle', { hasText: 'one game or two' }).tap();
    await page.locator('.rv-same').first().waitFor();
    await fits('one game or two');
    await pic('one-or-two');
    await page.getByRole('button', { name: 'One game, join them' }).tap();
    await page.locator('.rv-same').first().waitFor({ state: 'detached' });
    await page.locator('.rv-settle').first().waitFor({ state: 'detached' });
    await open(made.teams[2]);
    await page.locator('.cg-top .pg-link').tap();
    check((await page.locator('.cg-scouts li').count()) === 2, 'joined: both scouts are in one game');
    await fits('the scouts');
    await pic('joined');
    await page.getByRole('button', { name: 'Not this game' }).last().tap();
    await page.waitForFunction(() => document.querySelectorAll('.cg-scouts li').length < 2);
    await page.locator('.sheet-backdrop').tap({ position: { x: 5, y: 5 } });
    await back();
    check((await page.locator('.rv-settle').count()) === 0, 'taken back, and it isn’t asked again');
    await openMenuItem(page, 'Join two games');
    await page.locator('.sheet').waitFor();
    await pic('join');
    if (!(await page.locator('.rv-same').count())) await page.locator('.sheet .rv-line', { hasText: made.teams[2] }).tap();
    await page.getByRole('button', { name: 'One game, join them' }).tap();
    await page.locator('.rv-same').first().waitFor({ state: 'detached' });
    await page.waitForTimeout(500);
    await open(made.teams[2]);
    await page.locator('.cg-grid').waitFor();
    check(true, 'and joined again by hand');
    check((await bo()) === before, 'the other scout’s logs never change');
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
