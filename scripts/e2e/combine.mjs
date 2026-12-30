// Combining several scouts' logs of one live game (step 2), on the built app (run after `npm run build`):
//   node scripts/e2e/combine.mjs [--shots=<folder>]
// Three scouts each saw part of a point. The combined game fills their gaps, names the bunkers where they disagree
// one against one, leaves that out, and puts it in once someone picks. The scouts' own copies never change.
import { chromium, devices, noRoom, openMenuItem, openMode, openPage, openRunningPoint, serveDist } from './serve.mjs';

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
        const [p1, p2, p3] = base.lineupA;
        let n = 0;
        /** Each run: [player, bunker, when Set (ms)]. `hit` = someone shot on the way to a bunker. */
        const copy = (id, late, runs, out, hit) => {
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
          if (hit) {
            const [x, y] = [one.x + 1, one.y - 1];
            events.push({ id: id + n++, kind: 'move', team: 'A', player: hit, phase: 0, beat: 1, x, y, path: [3, 60, x, y] }, { id: id + n++, kind: 'out', team: 'A', player: hit, phase: 0, beat: 1, x, y, spotUnknown: true, t: 3000 });
          }
          const point = { ...base, id: 'pt-' + id, watch: undefined, started: true, done: true, winner: 'A', events, steps, clock: { '0:1': 0, end: 90000 }, began: T + late, ended: T + late + 90000 };
          // The next point is lined up, and nobody has started it.
          const next = { ...base, id: 'next-' + id, started: false, done: false, winner: undefined, events: [], steps: {}, clock: undefined, watch: undefined };
          return { ...fit, id, key: 'three', staffName: id, points: [point, next], imported: id !== 'Ann', createdAt: T + n, updatedAt: T };
        };
        const all = [copy('Ann', 0, [[p1, one], [p1, two, 30000], [p2, one]], undefined, p3), copy('Bo', 1500, [[p1, one], [p2, two]], p1, p3), copy('Cy', 900, [[p1, one], [p1, three, 15000], [p1, two, 31000]])];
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

const keys = (page) => page.evaluate(() => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval').getAllKeys().onsuccess = (e) => done(JSON.stringify(e.target.result)));
}));

await Promise.all(['iPhone 15', 'iPad Pro 11'].map(async (device) => {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e?.message));
  const fits = async (what) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(over <= 0, `${what} fits the width (${over} px over)`);
  };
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
  await page.locator('.cg-grid').waitFor();
  await fits('the combined game');
  const hit = page.locator('.cg-grid button:has(.cg-hit)');
  check((await hit.count()) === 1 && (await hit.locator('svg').isVisible()) && !!(await hit.innerText()).trim(), `someone both scouts saw hit on the way isn’t shown as getting there (${(await hit.allInnerTexts()).join()})`);
  const count = await page.locator('.cg-top span').first().innerText();
  check(count === '1 of 1 points logged' && (await page.locator('.cg-grid tbody').first().locator('th').count()) === 2, `the next point, not started yet, isn’t counted or shown (${count})`);
  await pic('game');
  await page.locator('.cg-top .btn.primary').tap();
  const sides = page.locator('.cg-side');
  await sides.first().waitFor();
  const said = await sides.allInnerTexts();
  check(said.length === 2 && said.every((t) => !/Spot \d/.test(t)) && /Ann/.test(said[0]) && /Bo/.test(said[1]), `it names both bunkers, and who said which (${said.join(' | ').replace(/\n/g, ', ')})`);
  check((await page.locator('.cg-side.on').count()) === 0, 'and nobody’s counts until someone picks');
  await fits('settling');
  await pic('settle');
  await noRoom(page, true);
  await sides.nth(1).tap();
  await page.locator('.cg-grid').waitFor();
  check((await page.locator('.cg-top b').first().innerText()) === 'Nothing to settle', 'a tap picks one, and nothing is left');
  const line = page.locator('.not-saved');
  check(await line.waitFor().then(() => true, () => false), 'with no room on the device, it says it isn’t saved');
  await noRoom(page, false);
  await line.waitFor({ state: 'detached' });
  check(Object.values((await read(page, 'Ann')).picks ?? {}).join() === 'Bo', 'and once there’s room, it is');
  check(JSON.stringify([await read(page, 'Bo'), await read(page, 'Cy')]) === before, 'the scouts’ own copies never change');
  await pic('settled');

  // The practice game: six made-up scouts, and nothing saved.
  const saved = await keys(page);
  await page.locator('.pg-sub .pg-link').tap();
  await page.locator('.review-home').waitFor();
  // Works with no default layout too.
  await page.evaluate(() => localStorage.setItem('dodgy:default-layout', 'auto'));
  await openMenuItem(page, 'Practice combining');
  await page.locator('.cg-grid').waitFor();
  await fits('the practice game');
  await pic('practice');
  const left = async () => parseInt(await page.locator('.cg-top .btn.primary').innerText(), 10);
  const first = await left();
  check(first > 2, `practice has things to settle (${first})`);
  await page.locator('.cg-top .pg-link').tap();
  check((await page.locator('.cg-scouts li').count()) === 6, 'all six scouts are listed');
  check(/Too little to compare/.test(await page.locator('.cg-scouts').innerText()), 'the one with a thin log isn’t judged');
  await pic('scouts');
  await page.locator('.sheet-backdrop').tap({ position: { x: 5, y: 5 } });
  await page.locator('.cg-top .btn.primary').tap();
  await page.getByRole('heading', { name: 'Kim mixes up two bunkers' }).waitFor();
  await fits('a whole-log fix');
  await pic('mixed');
  await page.getByRole('button', { name: 'Swap them in Kim’s log' }).tap();
  await page.locator('.cg-side').first().waitFor();
  await pic('ask');
  await page.locator('.cg-undo').tap();
  await page.getByRole('heading', { name: 'Kim mixes up two bunkers' }).waitFor();
  check(true, 'Undo goes back to the question before');
  await page.getByRole('button', { name: 'Swap them in Kim’s log' }).tap();
  // A swap can be taken back later, from the scouts.
  await page.locator('.cg-side').first().waitFor();
  await page.locator('.pg-sub .pg-link').tap();
  const swappedLeft = await left();
  await page.locator('.cg-top .pg-link').tap();
  await pic('swapped');
  await page.getByRole('button', { name: 'Swap back' }).tap();
  await page.getByRole('button', { name: 'Swap back' }).waitFor({ state: 'detached' });
  await page.locator('.sheet-backdrop').tap({ position: { x: 5, y: 5 } });
  check((await left()) === first && swappedLeft < first, `a swap can be taken back later (${first}, ${swappedLeft}, ${await left()} to settle)`);
  await page.locator('.cg-top .btn.primary').tap();
  await page.getByRole('button', { name: 'Swap them in Kim’s log' }).tap();
  // Both, in the order they went.
  while (!(await page.getByRole('button', { name: 'Both, quick move' }).count())) await page.locator('.cg-side').first().tap();
  const title = await page.locator('.pg-title').innerText();
  await page.getByRole('button', { name: 'Both, quick move' }).tap();
  await page.locator('.cg-side').nth(1).tap();
  await pic('both');
  await page.locator('.cg-side').nth(0).tap();
  await page.waitForFunction((t) => document.querySelector('.pg-title')?.innerText !== t || document.querySelector('.cg-grid'), title);
  // Stop early, then finish later.
  if (await page.locator('.cg-one').count()) await page.locator('.pg-sub .pg-link').tap();
  await page.locator('.cg-grid').waitFor();
  while (await page.locator('.cg-top .btn.primary').count()) {
    await page.locator('.cg-top .btn.primary').tap();
    while (await page.locator('.cg-one').count()) {
      await page.getByRole('button', { name: 'Leave it open' }).tap();
      await page.waitForTimeout(60);
    }
  }
  check((await page.locator('.cg-q').count()) === 1, 'everything can be settled or left open (only the key’s ? is left)');
  await pic('practice-done');
  await page.locator('.cg-play').tap();
  await page.locator('.replay-field, .replay').first().waitFor();
  await fits('the replay');
  await pic('play');
  check((await keys(page)) === saved, 'practice saved nothing');
  await ctx.close();
}));
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All passed');
process.exitCode = failures ? 1 : 0;
