// A hand resting on the field while an Apple Pencil draws, on the built app (run after `npm run build`):
//   node scripts/e2e/palm.mjs
// In Scout, Breakouts, and a game begun before v3.89: the palm can land before or after the Pencil, and lift before or
// after it. The run is saved, and the field doesn't zoom. Two fingers still zoom, and one finger still draws.
// The Pencil is Chromium's own pen input, not a real Pencil on a real iPad.
import { chromium, devices, openRunningPoint, serveDist } from './serve.mjs';

const LID = 'worldcup-2026';
const server = await serveDist();
const browser = await chromium.launch();
let failures = 0;

async function run(screen) {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${screen}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices['iPad Pro 11 landscape'], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const wait = (ms) => page.waitForTimeout(ms);
  const read = (key, put) => page.evaluate(([key, put]) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      if (put) st.put(put, key).onsuccess = () => done();
      else st.get(key).onsuccess = (e) => done(e.target.result);
    };
  }), [key, put]);

  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await wait(2500);
  if (screen === 'Breakouts') {
    await read('track:breakouts:' + LID, [{ id: 'one', layoutId: LID, name: 'Check', updatedAt: 1, slots: ['Dorito', 'Can', 'Center', 'Temple', 'Snake'].map((label) => ({ label, steps: [] })) }]);
    await page.evaluate((LID) => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'breakout', layoutId: LID, id: 'one', back: { name: 'home' } }, title: 'Scout' })), LID);
    await page.reload();
    await page.waitForSelector('.bk-deck');
  } else {
    await openRunningPoint(page, { fresh: screen === 'Scout' });
    if (screen === 'Scout') {
      await page.locator('.film-ask .btn', { hasText: 'Live' }).tap();
      await page.locator('.thumb.start').tap();
      await page.waitForSelector('.thumb.set');
    } else await page.waitForSelector('.thumb.shoot');
  }
  await wait(600);

  /** Everything saved about runs, as text: any change shows. */
  const saved = async () => {
    await wait(400);
    return JSON.stringify(screen === 'Breakouts' ? (await read('track:breakouts:' + LID))[0].slots : (await read('track:match:fit')).points[0].events);
  };
  const stage = (fn) => page.evaluate(`(() => { const st = window.Konva.stages.at(-1); return (${fn})(st); })()`);
  /** The field's size and place on the glass: changes when it zooms or moves. */
  const view = () => stage(`(st) => { const t = st.find('Circle').at(0).getLayer().children[0].getAbsoluteTransform().m; return t.map((n) => n.toFixed(3)).join(); }`);
  const w = await page.locator('.match .field-wrap').boundingBox();
  const k = Math.min(w.width / 160, w.height / 130);
  const at = (x, y) => [w.x + (w.width - 150 * k) / 2 + x * k, w.y + (w.height - 120 * k) / 2 + y * k];
  /** The player on the left nearest the top, wherever the screen drew them. */
  const who = async () => {
    if (screen === 'Breakouts') return at(3.2, 46);
    const all = await stage(`(st) => st.find('Circle').filter((n) => n.shadowBlur() || n.radius() > 1.5).map((n) => n.getAbsolutePosition()).map((p) => [p.x, p.y])`);
    const [x, y] = all.filter(([x]) => x < w.width * 0.25).sort((a, b) => a[1] - b[1])[0];
    return [w.x + x, w.y + y];
  };
  const cdp = await ctx.newCDPSession(page);
  const pen = (type, [x, y]) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id, radiusX: 20, radiusY: 20 })) });
  const undo = async () => {
    await page.getByRole('button', { name: /^Undo/ }).first().click();
    await wait(200);
  };
  await page.evaluate(() => {
    window.seen = new Set();
    addEventListener('pointerdown', (e) => window.seen.add(e.pointerType), true);
  });

  const before = await view();
  const palm = at(75, 100);
  const palm2 = [palm[0] + 45, palm[1] + 20];
  const nudge = ([x, y], n) => [x + n, y + n];
  /** Draws a run with the Pencil. `on` runs at a stage of it: before, landed, started, middle, lifted. */
  const draw = async (on) => {
    const a = await who();
    const b = at(45, 25);
    await on('before');
    await pen('mousePressed', a);
    await on('landed');
    for (let i = 1; i <= 10; i++) {
      await pen('mouseMoved', [a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10]);
      if (i === 2) await on('started');
      if (i === 6) await on('middle');
      await wait(10);
    }
    await pen('mouseReleased', b);
    await on('lifted');
    await wait(150);
  };
  const empty = await saved();
  await draw(() => {});
  const alone = await saved();
  check(alone !== empty, 'the Pencil alone draws a run');
  await undo();
  check((await saved()) === empty, 'Undo takes it back');
  /** Saved the same as with no palm (ids and times aside). */
  const plain = (s) => JSON.stringify(JSON.parse(s), (key, v) => (/^(id|t|at|clock|time|ms)$/.test(key) ? undefined : typeof v === 'number' ? Math.round(v) : v));
  const same = async (name) => {
    const now = await saved();
    check(plain(now) === plain(alone), `${name}: the run is saved, the same as without a palm`);
    if (now !== empty) await undo();
    const v = await view();
    check(v === before, `${name}: the field doesn't zoom or move`);
    if (v !== before && (await page.locator('.bk-fit').count())) await page.locator('.bk-fit').click();
    check((await saved()) === empty, `${name}: nothing else is saved`);
  };

  await draw(async (s) => {
    if (s === 'before') await touch('touchStart', palm);
    if (s === 'started') await touch('touchMove', nudge(palm, 12));
    if (s === 'middle') await touch('touchMove', nudge(palm, 25));
    if (s === 'lifted') await touch('touchEnd');
  });
  await same('palm down first');

  await draw(async (s) => {
    if (s === 'landed') await touch('touchStart', palm);
    if (s === 'started') await touch('touchMove', nudge(palm, 12));
    if (s === 'middle') await touch('touchEnd');
  });
  await same('palm down just after the Pencil, and up before it');

  await draw(async (s) => {
    if (s === 'before') await touch('touchStart', palm, palm2);
    if (s === 'started') await touch('touchMove', nudge(palm, -6), nudge(palm2, 15));
    if (s === 'middle') await touch('touchMove', nudge(palm, -14), nudge(palm2, 30));
    if (s === 'lifted') await touch('touchEnd');
  });
  await same('two parts of a palm down first');

  await draw(async (s) => {
    if (s === 'landed') await touch('touchStart', palm, palm2);
    if (s === 'started') await touch('touchMove', nudge(palm, -6), nudge(palm2, 15));
    if (s === 'middle') await touch('touchMove', nudge(palm, -14), nudge(palm2, 30));
    if (s === 'lifted') await touch('touchEnd');
  });
  await same('two parts of a palm down after the Pencil');
  check(await page.evaluate(() => window.seen.has('pen') && window.seen.has('touch')), 'the app really saw a pen and touches');

  // With no Pencil down, fingers are as before.
  const a = await who();
  const b = at(45, 25);
  await touch('touchStart', a);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10]);
  await touch('touchEnd');
  await wait(150);
  check(plain(await saved()) === plain(alone), 'a finger draws the same run as the Pencil');
  const two = [at(60, 70), at(90, 70)];
  await touch('touchStart', two[0]);
  await touch('touchStart', ...two);
  for (let i = 1; i <= 8; i++) await touch('touchMove', nudge(two[0], -8 * i), nudge(two[1], 8 * i));
  await touch('touchEnd');
  await wait(200);
  check((await view()) !== before, 'two fingers zoom the field');
  await ctx.close();
}

await Promise.all(['Scout', 'Breakouts', 'Older game'].map(run));
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All good');
process.exitCode = failures ? 1 : 0;
