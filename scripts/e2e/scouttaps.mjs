// Four Scout mistakes found Dec 27, on the built app (run after `npm run build`):
//   node scripts/e2e/scouttaps.mjs [--shots=<folder>]
// With a player picked: the Moment button still goes to the next moment, Out is its own button with everything on
// screen, and a tap on a bunker near another player sends the picked one there. Pinching near or on a player logs
// nothing, while two fingers on a player still log a move and shoot. Real touches.
import { chromium, devices, openRunningPoint, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();

async function run(device) {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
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
  const cdp = await ctx.newCDPSession(page);
  const send = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const wait = (ms) => page.waitForTimeout(ms);
  const tap = async (p, ms = 50) => {
    await send('touchStart', p);
    await wait(ms);
    await send('touchEnd');
    await wait(250);
  };
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await wait(2500);
  await openRunningPoint(page);
  await page.waitForSelector('.thumb.shoot');
  await wait(700);
  const w = await page.locator('.match .field-wrap').boundingBox();
  const k = Math.min(w.width / 160, w.height / 130);
  const at = (x, y) => [w.x + (w.width - 150 * k) / 2 + x * k, w.y + (w.height - 120 * k) / 2 + y * k];

  // Another player stands near a bunker away from everyone: past their own circle, but within a finger's reach.
  const base = await db('track:match:fit');
  const layoutId = (await db('track:tournaments')).find((t) => t.id === base.tournamentId).layoutId;
  const near = (Math.max(2.1, 15 / k) + Math.max(3.6, 28 / k)) / 2;
  const [me, mate] = base.points[0].lineupA;
  const all = (await db('layout:' + layoutId)).bunkers;
  const b = all.filter((q) => q.x > 30 && q.x < 70 && q.y > 25 && q.y < 70)[0];
  const spot = [b.x - near, b.y];
  await db('track:match:fit', { ...base, points: [{ ...base.points[0], events: [{ id: 'm', phase: 0, beat: 1, kind: 'move', team: 'A', player: mate, x: spot[0], y: spot[1] }] }] });
  await page.reload();
  await page.waitForSelector('.thumb.shoot');
  await wait(700);
  const events = async () => (await wait(500), (await db('track:match:fit')).points[0].events.slice(1));
  const zoomed = () => page.evaluate(() => window.Konva.stages.at(-1).find('Group').find((n) => n.scaleX() > 1).scaleX());

  /** Two fingers from a and b to a2 and b2, reported one after the other as real ones are. */
  const two = async (a, b, a2, b2) => {
    const step = (p, q, i) => [p[0] + ((q[0] - p[0]) * i) / 8, p[1] + ((q[1] - p[1]) * i) / 8];
    await send('touchStart', a);
    await wait(30);
    await send('touchStart', a, b);
    for (let i = 1; i <= 8; i++) {
      await send('touchMove', step(a, a2, i), step(b, b2, i - 1));
      await send('touchMove', step(a, a2, i), step(b, b2, i));
      await wait(12);
    }
    await send('touchEnd');
    await wait(250);
  };
  const [px, py] = at(...spot);
  for (const [name, off] of [['near', near * k], ['on', 0]]) {
    const z = await zoomed();
    const a = [px, py + off];
    const c = [px + 60, py + off + 20];
    await two(a, c, [a[0] - 25, a[1] - 8], [c[0] + 25, c[1] + 8]);
    check((await zoomed()) > z * 1.3, `a pinch ${name} a player zooms`);
    check((await events()).length === 0, `a pinch ${name} a player logs nothing`);
    await page.reload();
    await page.waitForSelector('.thumb.shoot');
    await wait(700);
  }
  await two([px, py], [px + 70, py + 40], [px + 40, py - 10], [px + 70, py + 40]);
  let e = await events();
  check(e.length === 1 && e[0].kind === 'move' && e[0].shooting && e[0].player === mate, 'dragging a player with a second finger down is still a move and shoot');
  await page.locator('.thumb.undo').click();
  // A palm that only brushes the screen doesn't stop the drag, or make it a shot.
  await send('touchStart', [px, py]);
  await send('touchStart', [px, py], [px + 70, py + 40]);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: px + 70, y: py + 40, id: 1 }] });
  for (let i = 1; i <= 6; i++) await send('touchMove', [px + i * 7, py]);
  await send('touchEnd');
  e = await events();
  check(e.length === 1 && e[0].kind === 'move' && !e[0].shooting, 'a brush by a second finger leaves a plain move');
  await page.locator('.thumb.undo').click();

  await tap(at(3.2, 46));
  if (shots) await page.screenshot({ path: `${shots}/${device.replace(/\W+/g, '-')}.png` });
  const bar = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.sel-row > *, .match .thumb, .won-row .btn')].map((n) => [n.textContent.trim() || n.ariaLabel, n.getBoundingClientRect()]).filter(([, r]) => r.width);
    const row = document.querySelector('.sel-row');
    const bad = boxes.filter(([, r]) => r.left < 0 || r.right > innerWidth || r.bottom > innerHeight).map(([t]) => t);
    const hit = boxes.filter(([, a], i) => boxes.some(([, c], j) => i !== j && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1)).map(([t]) => t);
    const tight = [...row.querySelectorAll('.btn')].filter((n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().width > n.clientWidth - 3; }).map((n) => n.textContent.trim());
    return { bad, hit, tight, cut: row.scrollWidth > row.clientWidth + 1, out: !!document.querySelector('.sel-out')?.offsetWidth };
  });
  check(bar.out && !bar.bad.length && !bar.hit.length && !bar.tight.length && !bar.cut, `Out and the rest are on screen and clear of each other (${JSON.stringify(bar)})`);

  await tap(at(b.x, b.y));
  // The message about that send is still up: a bunker under it takes the next tap (none is under it on an iPad).
  const says = await page.locator('.toast').boundingBox();
  const under = all.find((q) => {
    const [x, y] = at(q.x, q.y);
    return Math.hypot(q.x - spot[0], q.y - spot[1]) > near && x > says.x + 4 && x < says.x + says.width - 4 && y > says.y + 4 && y < says.y + says.height - 4;
  });
  if (/iPhone/.test(device) || under) {
    if (under) await tap(at(under.x, under.y));
    check(under && (await events()).length === 2, 'a bunker under the message still takes a tap');
    await page.locator('.thumb.undo').click();
  }
  e = await events();
  check(e.length === 1 && e[0].kind === 'move' && e[0].player === me, 'a bunker tap near another player sends the picked one there');
  await tap(at(...spot));
  check((await page.locator('.sel-bar').getAttribute('aria-label')) && (await events()).length === 1, 'a tap on that player picks them, and nothing is logged');

  const m = await page.locator('.thumb.next').boundingBox();
  const mid = [m.x + m.width / 2, m.y + m.height / 2];
  await tap(mid);
  check((await events()).length === 1 && /Moment 2/.test(await page.locator('.thumb.next').innerText()), 'with a player picked, a tap on Moment does nothing');
  await tap(mid, 450);
  check((await events()).every((q) => q.kind !== 'out') && /Moment 3/.test(await page.locator('.thumb.next').innerText()), 'and holding it goes to the next moment');
  await page.locator('.sel-out').click();
  check((await events()).at(-1).kind === 'out', 'Out puts them out');
  await ctx.close();
}
await Promise.all(['iPhone SE (3rd gen)', 'iPhone 15', 'iPhone 15 landscape', 'iPad Pro 11', 'iPad Pro 11 landscape'].map((d) => run(d).catch((e) => (failures++, console.log(`FAIL: ${d}: ${e.message.slice(0, 500)}`)))));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exitCode = failures ? 1 : 0;
