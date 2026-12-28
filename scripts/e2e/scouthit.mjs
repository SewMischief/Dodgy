// Marking someone hit in Scout, and taps right after a fast drag, on the built app (run after `npm run build`):
//   node scripts/e2e/scouthit.mjs [--shots=<folder>]
// Goldy, Dec 28: "i couldn't mark someone hit", "People get shot off the break all the time." Out is one tap, whether or
// not anything is drawn or Set. Real touches, with nothing between them but the finger's own time.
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
  const mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const fast = async (a, b, then) => {
    await send('touchStart', a);
    for (let i = 1; i <= 8; i++) await send('touchMove', [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]);
    await send('touchEnd');
    await send('touchStart', then);
    await send('touchEnd');
    await wait(150);
  };
  const pic = async (name) => shots && (await wait(400), await page.screenshot({ path: `${shots}/scouthit-${device.replace(/\W+/g, '-')}-${name}.png` }));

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
  const out = page.locator('.sel-out');
  const p0 = await now();
  const outOf = async (id) => (await now()).events.find((e) => e.kind === 'out' && e.player === id);
  const done = () => page.locator('.sheet .btn.primary').tap();
  const onBreak = (e) => e?.phase === 0 && e.spotUnknown === true && typeof e.t === 'number';

  const from = (n) => at(3.2, 60 + (n - 2) * 12.6);
  check((await page.locator('.slim-row .btn').allInnerTexts()).every((t) => / won$/.test(t)), 'with nobody picked, the row says who won');
  await pic('start');
  // Not moved, nothing Set.
  await chip('left', 4).tap();
  await out.tap();
  check(onBreak(await outOf(p0.lineupA[4])), 'someone who never moved is out with one tap, off the break, with no spot made up');
  await done();

  // A run drawn, and Out tapped the moment the finger lifts.
  await chip('left', 0).tap();
  const outAt = await mid(out);
  await fast(from(0), at(40, 22), outAt);
  await page.waitForSelector('.sheet', { timeout: 3000 }).catch(() => {});
  check(onBreak(await outOf(p0.lineupA[0])), 'Out right after a fast drag counts, before any Set');
  await pic('sheet');
  check(!(await page.locator('.toast').count()) && (await page.locator('.out-when .btn').evaluateAll((l) => l.length === 4 && l.every((n) => { const r = n.getBoundingClientRect(); return n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }))), 'when and where they were hit show without a scroll, with no message over them');
  check(await page.locator('.sheet .btn.primary').evaluate((n) => { const r = n.getBoundingClientRect(); return r.bottom <= innerHeight && n.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 4)) && r.bottom <= n.closest('.sheet').getBoundingClientRect().bottom; }), 'Done shows whole, without a scroll');
  check(await page.evaluate(() => {
    const st = window.Konva.stages.at(-1);
    const marks = st.find('Text').map((t) => t.getParent()).filter((g) => g.find('Circle').length);
    const ringed = marks.findIndex((g) => g.find('Circle').some((c) => c.stroke() === '#06b6d4'));
    return ringed === marks.length - 1;
  }), 'nobody in the start box is drawn over them');
  await page.locator('.sheet .btn', { hasText: 'At the end of their run' }).tap();
  const e = await outOf(p0.lineupA[0]);
  check(!e.spotUnknown && Math.abs(e.x - 40) < 3, 'the scout can say they made it to the end of the run');
  await page.locator('.sheet .btn', { hasText: 'On the way' }).tap();
  await done();
  await pic('hit');

  // A name tapped the moment a fast drag ends picks that player.
  await chip('left', 1).tap();
  await fast(from(1), at(44, 60), await mid(chip('left', 2)));
  check(/selected/.test(await chip('left', 2).getAttribute('class')), 'a name tapped right after a fast drag is picked');

  // Just after their first Set.
  await chip('left', 1).tap();
  await page.locator('.thumb.set').tap();
  await out.tap();
  const set = await outOf(p0.lineupA[1]);
  check(set?.phase === 0 && !set.spotUnknown && Math.abs(set.x - 44) < 3, 'just after their first Set, it’s still off the break, at the end of the run they Set');
  check(/ on/.test(await page.locator('.sheet .btn', { hasText: 'At the end of their run' }).getAttribute('class')), 'and the sheet says so');
  await done();

  // While their set step is open to edit.
  await chip('left', 2).tap();
  await page.locator('.thumb.set').tap();
  const one = await mid(page.locator('.own-steps .bk-moment').first());
  await send('touchStart', one);
  await wait(700);
  await send('touchEnd');
  await out.tap();
  check(!!(await outOf(p0.lineupA[2])), 'Out works while a step is open to edit');
  await done();

  // The clock stopped, then who won: that was the end.
  await page.locator('.cs-run').tap();
  // The won buttons take the picked player's place.
  await chip('left', 2).tap();
  const won = page.locator('[class*="won-"].btn:visible').first();
  if (await won.count()) {
    await won.tap();
    await page.locator('.sheet .btn', { hasText: /all out|no cause|eliminat|won/i }).first().tap().catch(() => {});
    await wait(300);
    if (await page.locator('.sheet .btn.primary').count()) await page.locator('.sheet .btn.primary').first().tap();
    const p = await now();
    check(p.done && !p.cut && p.clock.end > p.clock['0:1'], 'the clock stopped just before the result is the point’s end');
    check(p.ended - p.began === p.clock.end - p.clock['0:1'], 'the time of day it ended is saved too, to match');
  }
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
