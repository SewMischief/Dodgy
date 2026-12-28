// Combining several scouts' logs of one live game (step 2), on the built app (run after `npm run build`):
//   node scripts/e2e/combine.mjs [--shots=<folder>]
// Three scouts each saw part of a point. The combined game fills their gaps, names the bunkers where they disagree
// one against one, leaves that out, and puts it in once someone picks. The scouts' own copies never change.
import { chromium, devices, openMode, openPage, openRunningPoint, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();

/** Adds three copies of a made-up game to the tournament the test point is in, on two bunkers of its own layout. */
const addCopies = (page) =>
  page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      const [keys, vals] = [st.getAllKeys(), st.getAll()];
      vals.onsuccess = () => {
        const db = Object.fromEntries(keys.result.map((k, i) => [k, vals.result[i]]));
        const fit = db['track:match:fit'];
        const tour = db['track:tournaments'].find((t) => t.id === fit.tournamentId);
        const layout = vals.result.find((v) => v?.id === tour.layoutId && v.bunkers) ?? vals.result.flat().find((v) => v?.id === tour.layoutId && v.bunkers);
        const half = layout.bunkers.filter((b) => b.x > 20 && b.x < 70);
        const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) > 25;
        const one = half[0];
        const two = half.find((b) => far(b, one));
        const three = half.find((b) => far(b, one) && far(b, two));
        const T = Date.now() - 600000;
        const base = fit.points[0];
        const [p1, p2] = base.lineupA;
        let n = 0;
        /** Each run: [player, bunker, when Set (ms)]. */
        const copy = (id, late, runs, out) => {
          const steps = {};
          const at = {};
          const events = runs.map(([player, b, t]) => {
            const l = (steps['A:' + player] ??= []);
            l.push(l.length ? t : null);
            const from = at[player] ?? [3, 60];
            at[player] = [b.x + 1, b.y - 1];
            return { id: id + n++, kind: 'move', team: 'A', player, phase: l.length > 1 ? 1 : 0, beat: l.length, x: b.x + 1, y: b.y - 1, path: [...from, b.x + 1, b.y - 1] };
          });
          if (out) events.push({ id: id + n++, kind: 'out', team: 'A', player: out, phase: 1, beat: steps['A:' + out].length + 1, x: at[out][0], y: at[out][1], t: 50000 });
          const point = { ...base, id: 'pt-' + id, watch: undefined, started: true, done: true, winner: 'A', events, steps, clock: { '0:1': 0, end: 90000 }, began: T + late, ended: T + late + 90000 };
          return { ...fit, id, key: 'three', staffName: id, points: [point], imported: id !== 'Ann', createdAt: T + n, updatedAt: T };
        };
        const all = [copy('Ann', 0, [[p1, one], [p1, two, 30000], [p2, one]]), copy('Bo', 1500, [[p1, one], [p2, two]], p1), copy('Cy', 900, [[p1, one], [p1, three, 15000], [p1, two, 31000]])];
        for (const m of all) st.put(m, 'track:match:' + m.id);
        st.put([...db['track:matches'], ...all.map(({ points: _, ...m }) => m)], 'track:matches');
        st.transaction.oncomplete = () => done({ tour: tour.id, p1, p2 });
      };
    };
  }));
const read = (page, id) => page.evaluate((id) => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval').get('track:match:' + id).onsuccess = (e) => done(e.target.result));
}), id);

await Promise.all(['iPhone 15', 'iPad Pro 11'].map(async (device) => {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const pic = async (name) => shots && (await page.waitForTimeout(400), await page.screenshot({ path: `${shots}/combine-${device.replace(/\W+/g, '-')}-${name}.png` }));
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(2500);
  await openRunningPoint(page);
  await page.waitForSelector('.match');
  const made = await addCopies(page);
  const before = JSON.stringify([await read(page, 'Bo'), await read(page, 'Cy')]);
  await page.evaluate((t) => {
    localStorage.setItem('dodgy:review:tour', t);
    localStorage.removeItem('dodgy:place');
  }, made.tour);
  await page.reload();
  await page.waitForSelector('.app-shell');
  await openMode(page, 'Review');
  await page.waitForTimeout(500);
  await openPage(page, 'Games');
  await page.locator('.rv-settle').waitFor();
  check(/\b1\b/.test(await page.locator('.rv-settle').innerText()), 'only the one real disagreement is there to settle');
  await page.locator('.rv-settle').click();
  const card = page.locator('.combine .chart-card', { hasText: 'Ann, Bo, Cy' });
  await card.waitFor();
  const chips = card.locator('.chip');
  const said = await chips.allInnerTexts();
  check(said.length === 2 && said.every((t) => /: Broke to (?!spot)\w+/.test(t)), `it names both bunkers (${said.join(' | ')})`);
  check((await card.locator('.chip.on').count()) === 0, 'and nobody’s counts until someone picks');
  await pic('settle');
  await chips.nth(1).click();
  await card.locator('.chip.on').waitFor();
  const picks = (await read(page, 'Ann')).picks;
  check(Object.values(picks).join() === 'Bo', 'a tap picks one, and it’s saved');
  check(JSON.stringify([await read(page, 'Bo'), await read(page, 'Cy')]) === before, 'the scouts’ own copies never change');
  check((await page.locator('option[value=combine]').innerText()) === 'Combine staff logs', 'and Stats has none left to count');
  await pic('settled');
  await ctx.close();
}));
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All passed');
process.exitCode = failures ? 1 : 0;
