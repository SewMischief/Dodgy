// Pick-B player picker (Dec 16), on the built app (run after `npm run build`):
//   node scripts/e2e/pick.mjs [shots-dir]
// 1. A new point shows the field with both rosters; Start point waits until both teams have players.
// 2. Tap the team name: pick 3 players, add 2 "I don't know"; the count stops at 5; Done folds it back into the name.
// 3. Start point. Tapping the name now names a ?: the lineup swaps that blank for the player, the other ? stays.
// 4. On a sideways iPhone the open picker fits on screen, with Done reachable.
import { chromium, devices, serveDist } from './serve.mjs';

let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const shots = process.argv[2];

const server = await serveDist();
const browser = await chromium.launch();

async function fresh(device) {
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(1500);
  await page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      const r = st.get('track:tournaments');
      r.onsuccess = () => {
        const t = r.result.find((x) => x.layoutId && x.teams.filter((tm) => tm.players.length >= 5).length >= 2);
        const [ta, tb] = t.teams.filter((tm) => tm.players.length >= 5);
        const head = { id: 'pk', key: 'pk', tournamentId: t.id, teamA: ta.id, teamB: tb.id, createdAt: 1, updatedAt: 1 };
        st.put({ ...head, pitA: 'left', timeoutsA: 0, timeoutsB: 0, points: [{ id: 'p', sideA: 'left', lineupA: [], lineupB: [], events: [], beats: [1, 0, 0] }] }, 'track:match:pk');
        const g = st.get('track:matches');
        g.onsuccess = () => { st.put([...(g.result || []), head], 'track:matches'); done(); };
      };
    };
  }));
  await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'match', id: 'pk' }, title: 'Track' })));
  await page.reload();
  await page.waitForSelector('.pick-btn');
  await page.waitForTimeout(600);
  return { ctx, page };
}
const stored = (page) => page.evaluate(() => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => { const r = o.result.transaction('keyval').objectStore('keyval').get('track:match:pk'); r.onsuccess = () => done(r.result.points[0]); };
}));

{
  const { ctx, page } = await fresh('iPad Pro 11 landscape');
  const start = page.locator('.thumb.start');
  check((await page.locator('.team-col').count()) === 2 && (await page.locator('.point-setup').count()) === 0, 'new point: both rosters beside the field, no full setup page');
  check(await start.isDisabled(), 'Start point waits for players');
  if (shots) await page.screenshot({ path: `${shots}/ipad-empty.png` });

  await page.locator('.team-col.left .pick-btn').click();
  const panel = page.locator('.pick-panel');
  check(await panel.isVisible(), 'tapping the team name opens the picker');
  for (let i = 0; i < 3; i++) await panel.locator('.pk-row').nth(i).click();
  const more = page.getByRole('button', { name: "One more I don't know" });
  await more.click();
  await more.click();
  check((await panel.locator('.pk-count').textContent()).includes('3 named + 2 ? = 5 of 5'), 'count shows 3 named + 2 ?');
  check(await more.isDisabled(), 'I don\'t know stops at 5 on the field');
  await panel.locator('.pk-row').nth(4).click();
  check((await panel.locator('.pk-row.on').count()) === 4 && (await panel.locator('.pk-count').textContent()).includes('4 named + 1 ?'), 'a named pick when full takes a ?\'s place');
  await panel.locator('.pk-row').nth(4).click();
  await more.click();
  if (shots) await page.screenshot({ path: `${shots}/ipad-open.png` });
  await panel.getByRole('button', { name: 'Done' }).click();
  check((await page.locator('.pick-panel').count()) === 0, 'Done folds the picker back into the name');
  check((await page.locator('.team-col.left .tchip').count()) === 5 && (await page.locator('.team-col.left .pchip.unk').count()) === 2, 'left roster: 5 circles, 2 dashed ?');

  await page.locator('.team-col.right .pick-btn').click();
  for (let i = 0; i < 5; i++) await page.locator('.pick-panel .pk-row').nth(i).click();
  await page.locator('.pick-panel').getByRole('button', { name: 'Done' }).click();
  check(!(await start.isDisabled()), 'Start point is ready once both teams have players');
  await start.click();
  await page.waitForSelector('.where-pill');
  check(true, 'point started');

  await page.locator('.team-col.left .pick-btn').click();
  check((await page.locator('.pick-panel .pk-head').textContent()).includes('Who was the ?'), 'after the start, the name opens "who was the ?"');
  const sel = page.locator('.pick-panel select').first();
  const opt = await sel.locator('option').nth(1).getAttribute('value');
  await sel.selectOption(opt);
  await page.waitForTimeout(300);
  const p = await stored(page);
  check(p.lineupA.includes(opt) && !p.lineupA.includes('?1') && p.lineupA.includes('?2'), 'naming ?1 swaps only that blank in the saved lineup');
  if (shots) await page.screenshot({ path: `${shots}/ipad-name.png` });
  await ctx.close();
}

for (const dev of ['iPhone 15 Pro landscape', 'iPhone SE landscape']) {
  const { ctx, page } = await fresh(dev);
  await page.locator('.team-col.left .pick-btn').click();
  const panel = page.locator('.pick-panel');
  for (let i = 0; i < 3; i++) await panel.locator('.pk-row').nth(i).click();
  await page.getByRole('button', { name: "One more I don't know" }).click();
  await page.getByRole('button', { name: "One more I don't know" }).click();
  const b = await panel.boundingBox();
  const vp = page.viewportSize();
  check(b.y >= 0 && b.y + b.height <= vp.height + 1 && b.x + b.width <= vp.width + 1, `${dev}: the open picker fits on screen`);
  const done = panel.getByRole('button', { name: 'Done' });
  await done.scrollIntoViewIfNeeded();
  if (shots) await page.screenshot({ path: `${shots}/${dev.startsWith('iPhone 15') ? '15' : 'se'}-open.png` });
  await done.click();
  check((await page.locator('.team-col.left .tchip').count()) === 5, `${dev}: Done folds back, 5 circles show`);
  if (shots) await page.screenshot({ path: `${shots}/${dev.startsWith('iPhone 15') ? '15' : 'se'}-done.png` });
  await ctx.close();
}

await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
