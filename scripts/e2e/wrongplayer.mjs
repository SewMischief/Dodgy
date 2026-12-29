// Fixing a wrong player during a point in Scout, on the built app (run after `npm run build`):
//   node scripts/e2e/wrongplayer.mjs [--shots=<folder>]
// Swapping a player used to lose the point's times, and left the run on the wrong player.
import { chromium, devices, openRunningPoint, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();

async function run(device, viewport) {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], ...(viewport && { viewport }), deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const wait = (ms) => page.waitForTimeout(ms);
  const now = async () => (await wait(350), page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval').get('track:match:fit').onsuccess = (e) => done(e.target.result.points[0]));
  })));
  const cdp = await ctx.newCDPSession(page);
  const send = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const pic = async (name) => shots && (await wait(400), await page.screenshot({ path: `${shots}/wrongplayer-${device.replace(/\W+/g, '-')}-${name}.png` }));

  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await wait(2500);
  await openRunningPoint(page, { fresh: true });
  await page.locator('.film-ask .btn', { hasText: 'Live' }).tap();
  await page.locator('.thumb.start').tap();
  await page.waitForSelector('.thumb.set');
  await wait(500);
  const w = await page.locator('.match .field-wrap').boundingBox();
  const k = Math.min(w.width / 160, w.height / 130);
  const at = (x, y) => [w.x + (w.width - 150 * k) / 2 + x * k, w.y + (w.height - 120 * k) / 2 + y * k];
  const chip = (side, i) => page.locator(`.team-col.${side} .tchip`).nth(i);
  const p0 = await now();

  const [us, them] = [p0.lineupA, p0.lineupB];
  const drag = async (a, b) => {
    await send('touchStart', a);
    for (let i = 1; i <= 8; i++) await send('touchMove', [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]);
    await send('touchEnd');
    await wait(150);
  };
  const go = async (i, a, b) => (await chip('left', i).tap(), await drag(at(...a), at(...b)), await page.locator('.thumb.set').tap(), await wait(250));
  const panel = page.locator('.pick-panel');
  const change = async (from, to) => { await panel.locator(`select:has(> option[value="${from}"]:first-child)`).selectOption(to); await wait(300); };
  const did = (p, id) => p.events.filter((e) => e.team === 'A' && e.player === id).map((e) => [e.kind, Math.round(e.x), e.t ?? null]);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  await go(0, [3.2, 34.8], [40, 22]);
  await wait(1200);
  await go(0, [40, 22], [70, 12]);
  await go(1, [3.2, 47.4], [44, 60]);
  await page.locator('.cs-run').tap();
  const was = await now();
  check(did(was, us[0]).length === 2 && was.steps[`A:${us[0]}`][1] > 0, 'a player has two runs, the second with its time');

  // The wrong one was picked. From the menu, and the right one takes over what they did.
  await page.locator('.match-menu-btn').tap();
  await page.locator('.mm > details > summary').nth(0).tap();
  await pic('menu');
  await page.locator('.mm .fm-li', { hasText: 'Wrong player' }).first().tap();
  await panel.waitFor();
  check((await panel.locator('.pk-name-row').count()) === 5, 'all five can be changed');
  const box = await panel.boundingBox();
  const screen = page.viewportSize();
  check(box.x >= 0 && box.y >= 0 && box.x + box.width <= screen.width + 1 && box.y + box.height <= screen.height + 1 && (await panel.evaluate((n) => n.scrollWidth <= n.clientWidth + 1)), 'the list fits the screen');
  await pic('list');
  const bench = await panel.locator('optgroup[label="It was"] option').first().getAttribute('value');
  await change(us[0], bench);
  let p = await now();
  check(same(did(p, bench), did(was, us[0])) && !did(p, us[0]).length && same(p.steps[`A:${bench}`], was.steps[`A:${us[0]}`]), 'the right player has both runs, with their times');
  check(p.lineupA[0] === bench && same(p.lineupB, them) && p.began === was.began && same(p.clock, was.clock) && p.cut === was.cut && p.stopped === was.stopped, 'the point keeps its times, and nobody else changed');

  // Two mixed up.
  await change(bench, us[1]);
  p = await now();
  check(same(did(p, us[1]), did(was, us[0])) && same(did(p, bench), did(was, us[1])) && p.lineupA.length === 5, 'two players mixed up swap what they did');
  check((await panel.locator('select').first().locator('option', { hasText: 'Nobody' }).count()) === 0, 'someone who did something can’t just be taken off');
  await panel.locator('.pk-done').tap();
  await pic('fixed');
  await page.locator('.thumb.undo, .own-undo, [aria-label^="Undo"], button:has-text("Undo")').first().tap();
  check(same(did(await now(), bench), did(was, us[0])), 'Undo takes the swap back');

  // Back to picking players: what was scouted never stays on someone who isn't playing.
  await page.locator('.match-menu-btn').tap();
  await page.locator('.mm > details > summary').nth(0).tap();
  await page.locator('.mm .fm-li', { hasText: 'Back to picking players' }).tap();
  await page.locator('.team-col.left .pick-btn').tap();
  await change(bench, us[0]);
  await panel.locator('.pk-done').tap();
  await page.locator('.thumb.start').tap();
  await page.waitForSelector('.thumb.set');
  p = await now();
  check(p.events.filter((e) => e.team === 'A').every((e) => p.lineupA.includes(e.player)) && did(p, us[0]).length === 2, 'after Back to picking players, the runs are still with the right player');
  await ctx.close();
}
await Promise.all([
  ['iPhone SE (3rd gen)', { width: 375, height: 553 }],
  ['iPhone 15', { width: 393, height: 659 }],
  ['iPhone 15 landscape', { width: 734, height: 343 }],
  ['iPad Pro 11'],
  ['iPad Pro 11 landscape'],
].map(([d, v]) => run(d, v).catch((e) => (failures++, console.log(`FAIL: ${d}: ${e.message.slice(0, 500)}`)))));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exitCode = failures ? 1 : 0;
