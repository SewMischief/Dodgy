// Track controls (Dec 16) in a point begun before v3.89, which keeps them. Newer points: scoutset.mjs. On the built app (run after `npm run build`):
//   node scripts/e2e/controls.mjs
// Real touches on an iPad, five players a side bunched in the start boxes:
// 1. An X over #92 puts #92 out, even when its first stroke starts on MJ next to them (the mis-hit found Dec 16).
// 2. A star over #19 gives #19 the penalty, not #11 where the star began.
// 3. Tap selects (bar shows), tap again unselects. Drag still moves.
// 4. Holding Shoot, a line from a player is their shot; a quick brush of Shoot does nothing.
// 5. Selected: a line drawn anywhere is their shot, an X on open field puts them out, a tap on a bunker sends them there.
import { chromium, devices, serveDist } from './serve.mjs';

let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lerp = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);

const server = await serveDist();
const browser = await chromium.launch();

/** A fresh game in World Cup 2026, on a fresh iPad, five players a side, point started. */
async function freshPoint() {
  const ctx = await browser.newContext({ ...devices['iPad Pro 11 landscape'], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'tour', id: 'worldcup-2026-pro' }, title: 'Track' }));
    sessionStorage.setItem('dodgy:open', '1');
  });
  await page.reload();
  await page.getByRole('button', { name: 'New match' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForSelector('.match');
  // Pick-B: tap each team's name and pick 5.
  for (const side of ['left', 'right']) {
    await page.locator(`.team-col.${side} .pick-btn`).click();
    // The 5th pick closes the list by itself.
    for (let i = 0; i < 5; i++) await page.locator('.pick-panel .pk-row').nth(0).click();
  }
  await page.locator('.film-ask .btn', { hasText: 'Live' }).click();
  await page.getByRole('button', { name: 'Start point' }).click();
  await page.waitForTimeout(800);
  // As an older Dodgy left it: no steps of each player's own.
  await page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const t = o.result.transaction('keyval', 'readwrite');
      t.objectStore('keyval').openCursor().onsuccess = ({ target: { result: c } }) => {
        if (!c) return;
        if (String(c.key).startsWith('track:match:') && c.value.points?.some((p) => p.steps)) c.update({ ...c.value, points: c.value.points.map(({ steps, ...p }) => p) });
        c.continue();
      };
      t.oncomplete = done;
    };
  }));
  const id = await page.evaluate(() => localStorage.getItem('dodgy:place'));
  if (!/"match"/.test(id ?? '')) throw new Error('not on a match: ' + id);
  await page.reload();
  await page.waitForSelector('.thumb.shoot');
  await page.waitForTimeout(800);
  const cdp = await ctx.newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const stroke = async (path, end = true) => {
    await send('touchStart', [path[0]]);
    for (const p of path.slice(1)) {
      await send('touchMove', [p]);
      await sleep(12);
    }
    if (end) await send('touchEnd', []);
    await sleep(120);
  };
  const tap = async (p) => {
    await send('touchStart', [p]);
    await sleep(60);
    await send('touchEnd', []);
    await sleep(250);
  };
  /** Where a player's number is on screen. */
  const at = (label) =>
    page.evaluate((label) => {
      const st = window.Konva.stages[0];
      const t = st.find('Text').find((n) => n.text() === label);
      const r = t.getClientRect();
      const c = st.container().getBoundingClientRect();
      return [c.left + r.x + r.width / 2, c.top + r.y + r.height / 2];
    }, label);
  const last = async () => ((await page.locator('.thumb.undo small').textContent().catch(() => '')) ?? '').trim();
  return { page, ctx, send, stroke, tap, at, last };
}

// 1 and 2: marks on a bunched start box.
{
  const { page, ctx, stroke, at, last } = await freshPoint();
  const p92 = await at('92');
  const pMJ = await at('MJ');
  // The X's first stroke starts on MJ (above #92) and ends below-right of #92.
  const a = lerp(pMJ, [p92[0] + 20, p92[1] + 22], 8);
  const b = lerp([p92[0] + 22, p92[1] - 22], [p92[0] - 22, p92[1] + 22], 8);
  await stroke(a);
  await stroke(b);
  await sleep(300);
  const l = await last();
  check(/#92.* out/.test(await page.locator('.toast').innerText({ timeout: 2000 }).catch(() => '')), 'and the message says so');
  check(/#92 .*OUT/.test(l) && !/Johnson/.test(l), `an X over #92 puts #92 out, not MJ (got "${l}")`);
  check((await page.locator('.tchip.dead').count()) === 1, 'only one player is out');
  await page.getByRole('button', { name: 'Close' }).first().click().catch(() => {});

  const p19 = await at('19');
  const R = 30;
  const star = [];
  for (let k = 0; k <= 5; k++) {
    const t = -Math.PI / 2 + (k * 4 * Math.PI) / 5;
    star.push([p19[0] + R * Math.cos(t), p19[1] + R * Math.sin(t)]);
  }
  const path = star.slice(1).flatMap((p, i) => lerp(star[i], p, 8).slice(i ? 1 : 0));
  await stroke(path);
  await sleep(300);
  const title = (await page.locator('.sheet h2, .sheet h3, .sheet-title').first().textContent().catch(() => '')) ?? '';
  check(/#19/.test(title), `a star over #19 gives #19 the penalty (sheet: "${title.trim()}")`);
  await ctx.close();
}

// 3, 4 and 5.
{
  const { page, ctx, send, stroke, tap, at, last } = await freshPoint();
  const arnold = await at('5');
  await tap(arnold);
  check(await page.locator('.sel-bar').isVisible(), 'a tap on a player selects them and shows the bar');
  check(/Arnold/.test((await page.locator('.sel-name').textContent()) ?? ''), 'the bar names the player');
  await tap(arnold);
  check(!(await page.locator('.sel-bar').isVisible()), 'a second tap unselects');

  await stroke(lerp(arnold, [arnold[0] + 120, arnold[1] - 40], 8));
  check(/Arnold moved/.test(await last()), 'a drag moves the player');

  // A quick brush of Shoot does nothing: the next drag is still a move.
  const shoot = await page.locator('.thumb.shoot').boundingBox();
  const sp = [shoot.x + shoot.width / 2, shoot.y + shoot.height / 2];
  const bc = await at('BC');
  await send('touchStart', [sp]);
  await sleep(80);
  await send('touchEnd', []);
  await stroke(lerp(bc, [bc[0] + 80, bc[1] + 10], 8));
  check(/Challenger moved/.test(await last()), 'a quick brush of Shoot does nothing');

  // Hold Shoot, then draw from #00 to Red Legion's #11: a shot, and #00 stays put.
  const e00 = await at('00');
  const r11 = await at('11');
  await send('touchStart', [sp]);
  await sleep(400);
  check(await page.locator('.thumb.shoot.on').isVisible(), 'holding Shoot turns it on');
  const line = lerp(e00, r11, 14);
  await send('touchStart', [sp, line[0]]);
  for (const p of line.slice(1)) {
    await send('touchMove', [sp, p]);
    await sleep(12);
  }
  await send('touchEnd', [sp]);
  await sleep(150);
  await send('touchEnd', []);
  await sleep(200);
  check(/Eaton aiming/.test(await last()), 'with Shoot held, a line from a player is their shot');
  const e00b = await at('00');
  check(Math.hypot(e00b[0] - e00[0], e00b[1] - e00[1]) < 2, 'the shooter did not move');

  // Selected #33: a line drawn on open field is their shot.
  const r33 = await at('33');
  await tap(r33);
  await stroke(lerp([700, 300], [420, 330], 10));
  check(/Kuzmin aiming/.test(await last()), 'with a player selected, a line anywhere is their shot');
  await sleep(1700);

  // Tap a bunker: the round bunker left of center.
  const c = await page.locator('.match canvas').first().boundingBox();
  await tap([c.x + 530, c.y + 312]);
  check(/Kuzmin moved/.test(await last()), 'a tap on a bunker sends the selected player there');
  check(await page.locator('.sel-bar').isVisible(), 'they stay selected');

  // An X on open field puts the selected player out (and the X's first stroke is not left as a shot).
  await stroke(lerp([640, 260], [700, 320], 8));
  await stroke(lerp([700, 260], [640, 320], 8));
  await sleep(300);
  const l = await last();
  check(/Kuzmin OUT/.test(l), `an X on open field puts the selected player out (got "${l}")`);
  const aims = await page.evaluate(() => [...document.querySelectorAll('.sel-bar .btn')].map((b) => b.textContent));
  check(aims.includes('Back in'), 'the bar offers Back in');

  // A tap on open field unselects.
  await page.getByRole('button', { name: 'Close' }).first().click().catch(() => {});
  await tap([c.x + 300, c.y + 120]);
  check(!(await page.locator('.sel-bar').isVisible()), 'a tap on open field unselects');
  await ctx.close();
}

await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
