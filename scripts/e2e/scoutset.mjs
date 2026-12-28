// Scout with steps of each player's own (Goldy, Dec 27), on the built app (run after `npm run build`):
//   node scripts/e2e/scoutset.mjs [--shots=<folder>]
// One Set button for the picked player, times saved live and never from video, hold to edit, shots that are straight,
// left, or right and never a target, Out, Undo, and everything on screen with the field clear of buttons. Real touches.
import { chromium, devices, openRunningPoint, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();

async function run(device, least, viewport) {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], ...(viewport && { viewport }), deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const saved = async () => (await wait(350), page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval').get('track:match:fit').onsuccess = (e) => done(e.target.result));
  })));
  const now = async () => (await saved()).points[0];
  const cdp = await ctx.newCDPSession(page);
  const send = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const wait = (ms) => page.waitForTimeout(ms);
  const tap = async (p, ms = 40) => {
    await send('touchStart', p);
    await wait(ms);
    await send('touchEnd');
    await wait(120);
  };
  const drag = async (a, b, move = [], more = []) => {
    await send('touchStart', ...more, a);
    for (let i = 1; i <= 8; i++) {
      await send('touchMove', ...more, [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]);
      await wait(12);
    }
    await send('touchEnd', ...move);
    await wait(120);
  };
  const pic = async (name) => shots && (await wait(400), await page.screenshot({ path: `${shots}/scoutset-${device.replace(/\W+/g, '-')}-${name}.png` }));

  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await wait(2500);
  await openRunningPoint(page, { fresh: true });
  const start = page.locator('.thumb.start');
  await start.waitFor();
  check(await start.isDisabled(), 'Start waits until the scout says live or video');
  await pic('ask');
  const height = () => page.locator('.match .field-wrap').evaluate((n) => n.getBoundingClientRect().height);
  const early = await height();
  const places = () => page.evaluate(() => window.Konva.stages.at(-1).find('Circle').filter((n) => n.shadowBlur() || n.radius() > 1.5).map((n) => Math.round(n.getAbsolutePosition().y)).sort().join());
  const lined = await places();
  check(!(await page.evaluate(() => window.Konva.stages.at(-1).find('Text').some((n) => n.text().length > 3))), 'no names on the field before Start');
  const rings = () => page.evaluate(() => window.Konva.stages.at(-1).find('Circle').filter((n) => n.stroke() === '#facc15').length);
  check((await rings()) === 0, 'no watch rings before Start');
  await page.locator('.film-ask .btn', { hasText: 'Live' }).tap();
  check((await page.locator('.film-ask .btn.on').innerText()) === 'Live' && (await start.isEnabled()), 'the choice stays, filled in, and Start is ready');
  await start.tap();
  await page.waitForSelector('.thumb.set');
  await wait(500);
  check(Math.abs(Date.now() - (await now()).began) < 30000, 'Start saves the time of day');
  check((await height()) === early && (await places()) === lined, 'at Start the field keeps its size, and nobody jumps');
  check(!(await now()).watch, 'a mark left by Watch everyone, on a point nobody scouted, is dropped at Start');

  const w = await page.locator('.match .field-wrap').boundingBox();
  const k = Math.min(w.width / 160, w.height / 130);
  const at = (x, y) => [w.x + (w.width - 150 * k) / 2 + x * k, w.y + (w.height - 120 * k) / 2 + y * k];
  const set = page.locator('.thumb.set');
  const chip = (side, i) => page.locator(`.team-col.${side} .tchip`).nth(i);
  const steps = page.locator('.own-steps .bk-moment');
  const p0 = await now();
  const me = `A:${p0.lineupA[0]}`;
  // The start spots are drawn further apart than they're saved (SM-D).
  const start0 = [3.2, 34.8];

  check((await set.isDisabled()) && (await page.locator('.thumb.shoot').isDisabled()), 'Set and Shoot wait for a player');
  check(!Object.keys((await now()).steps).length, 'Set does nothing with nobody picked');
  await chip('left', 0).tap();
  // Fields are drawn from the left team's side: the first player starts at the top of the box.
  await drag(at(...start0), at(40, 22));
  let p = await now();
  check(p.events.length === 1 && p.events[0].kind === 'move' && p.events[0].phase === 0 && p.events[0].beat === 1, 'a drag is a drawn run in their breakout');
  await set.tap();
  await page.locator('.thumb.shoot').tap();
  p = await now();
  const shot = p.events.at(-1);
  check(p.steps[me]?.length === 1 && p.steps[me][0] === null, 'the first Set is the breakout, with no time');
  check(shot.kind === 'aim' && shot.beat === 2 && shot.shot.way === 'S' && shot.tx === undefined, 'a tap on Shoot saves a straight shot, with no target');
  // Swiped, the shot goes to that side on the screen.
  const shoot = async (dy, dx = 0, look) => {
    const r = await page.locator('.thumb.shoot').boundingBox();
    const c = [r.x + r.width / 2, r.y + r.height / 2];
    await send('touchStart', c);
    for (let i = 1; i <= 5; i++) await send('touchMove', [c[0] + (dx * i) / 5, c[1] + (dy * i) / 5]);
    await wait(60);
    await look?.();
    await send('touchEnd');
    await wait(120);
  };
  const ways = async (w = me) => (await now()).events.filter((e) => e.shot && `${e.team}:${e.player}` === w).map((e) => e.shot.way).join('');
  await shoot(-30, 0, async () => {
    check((await page.locator('.thumb.shoot .way.lit').count()) === 1, 'the button lights the side while the finger is down');
    await pic('swipe');
  });
  check((await ways()) === 'L', 'a swipe up is the left of someone facing right, and changes the shot they already take there');
  await shoot(30);
  check((await ways()) === 'R', 'a swipe the other way changes it again');
  await shoot(1, 11);
  check((await ways()) === 'S', 'a level slide is a straight shot');
  await shoot(-16, 40);
  check((await ways()) === 'L', 'a slanted swipe still says a side');
  const way = page.locator('.thumb.shoot .way');
  await way.nth(1).tap();
  const down = await ways();
  await way.nth(0).tap();
  const up = await ways();
  check(down === 'R' && up === 'L', `a tap on an arrow does the same (${down}, ${up})`);
  const arrows = await way.evaluateAll((l) => l.map((n) => { const r = n.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); }));
  check((await way.evaluateAll((l) => l.every((n) => { const r = n.getBoundingClientRect(); return Math.min(r.width, r.height) >= 24 && Math.max(r.width, r.height) >= 44; }))), `the arrows are big enough to tap (${arrows})`);
  // An iPhone or iPad can take the swipe over partway (it thinks it's a scroll), and the finger is never seen lifting.
  const r0 = await page.locator('.thumb.shoot').boundingBox();
  await send('touchStart', [r0.x + r0.width / 2, r0.y + r0.height / 2]);
  await send('touchMove', [r0.x + r0.width / 2, r0.y + r0.height / 2 + 12]);
  await send('touchCancel');
  check((await ways()) === 'R', 'a swipe the screen took over partway still counts');
  check(await page.evaluate(() => { const e = new Event('touchstart', { bubbles: true, cancelable: true }); document.querySelector('.thumb.shoot .way').dispatchEvent(e); return e.defaultPrevented; }), 'and Shoot asks the screen not to');
  await pic('shot');
  const dots = () => page.evaluate(() => window.Konva.stages.at(-1).find('Circle').filter((n) => n.fill() === '#fde047').length);
  check((await dots()) === 0, 'the arrow has no dots on it');
  await set.tap();
  p = await now();
  check(typeof p.steps[me][1] === 'number' && p.steps[me][1] > 0, `a later Set saves when it was tapped (${p.steps[me][1]} ms)`);
  await set.tap();
  check((await now()).steps[me].length === 2, 'a double tap adds no empty step');
  check(!(p.steps[`A:${p.lineupA[1]}`]?.length), 'nobody else moved on');

  await drag(at(40, 22), at(62, 40));
  await set.tap();
  await pic('steps');
  check((await steps.count()) === 4, 'their steps show, with the next one ready');
  // Set steps are locked until held.
  await steps.nth(0).tap();
  const before = JSON.stringify((await now()).events);
  await drag(at(40, 22), at(30, 60));
  check(JSON.stringify((await now()).events) === before, 'a set step can’t be dragged');
  await tap(at(40, 22), 700);
  check(await page.locator('.bk-said.edit').isVisible(), 'holding the player opens it to edit');
  await pic('edit');
  await shoot(-30);
  await shoot(30);
  check((await now()).events.filter((e) => e.beat === 1 && e.shot).map((e) => e.shot.way).join('') === 'R', 'in a step opened again, another swipe changes the shot too');
  await drag(at(40, 22), at(44, 34));
  await set.tap();
  p = await now();
  const runs = p.events.filter((e) => e.kind === 'move').sort((a, b) => a.beat - b.beat);
  check(Math.abs(runs[0].x - 44) < 3 && Math.abs(runs[1].path[0] - runs[0].x) < 0.1 && Math.abs(runs[1].x - 62) < 3, 'the change is saved, and their next run starts there and ends where it did');
  check(p.steps[me].length === 3 && (await steps.count()) === 4, 'closing an edit adds no step');

  const fits = await page.evaluate(() => {
    const seen = [...document.querySelectorAll('.sel-bar .btn, .slim-row > *, .own-steps .bk-moment, .match .thumb, .won-row .btn, .tchip, .team-col-name')].map((n) => [n.textContent.trim() || n.ariaLabel, n.getBoundingClientRect(), n]).filter(([, r]) => r.width);
    const off = seen.filter(([, r]) => r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map(([t]) => t);
    const hit = seen.filter(([, a], i) => seen.some(([, c], j) => i !== j && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1)).map(([t]) => t);
    const cut = seen.filter(([, , n]) => n.matches('.sel-bar .btn, .slim-row > *, .thumb.set') && [...n.querySelectorAll('small'), n].some((e) => e.scrollWidth > e.clientWidth + 1)).map(([t]) => t);
    return { off, hit, cut };
  });
  check(!fits.off.length && !fits.hit.length && !fits.cut.length, `everything is on screen, whole, and clear of the rest (${JSON.stringify(fits)})`);
  const over = await page.locator('.team-col').evaluateAll((l) => Math.max(...l.map((n) => n.scrollHeight - n.clientHeight)));
  check(over <= 1, `all five players of each team show without a scroll (${over} px over)`);
  const clear = await page.evaluate(() => {
    const f = document.querySelector('.match .field-wrap').getBoundingClientRect();
    const b = document.querySelector('.sel-bar, .slim-row').getBoundingClientRect();
    return b.left < f.right && b.right > f.left && b.top < f.bottom ? b.top - f.top : f.height;
  });
  check(clear >= least, `the field has ${Math.round(clear)} px clear with a player picked (at least ${least})`);
  if (shots === undefined) check((await steps.first().boundingBox()).height >= 34, 'step numbers are big enough to tap');

  // Ten steps: the one they're on stays in view.
  for (let i = 0; i < 7; i++) {
    await drag(at(62 + (i % 2) * 12, 40), at(62 + ((i + 1) % 2) * 12, 40));
    await set.tap();
  }
  const last = await page.evaluate(() => {
    const on = document.querySelector('.own-steps .on').getBoundingClientRect();
    const box = document.querySelector('.own-steps').getBoundingClientRect();
    return on.left >= box.left - 1 && on.right <= box.right + 1 && on.top >= box.top - 1 && on.bottom <= box.bottom + 1;
  });
  check((await steps.count()) === 11 && last, 'with ten steps set, the next one is in view');

  // The other team faces left: up is their right. Held while someone runs, it's a shot on the run.
  await chip('right', 1).tap();
  await shoot(-30);
  const them = `B:${p.lineupB[1]}`;
  check((await ways(them)) === 'R', 'a swipe up is the right of someone facing left');
  await chip('left', 1).tap();
  await pic('them');
  await chip('left', 2).tap();
  const third = (await now()).lineupA[2];
  const from = await page.evaluate(() => { const r = document.querySelector('.thumb.shoot').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const spot = await page.evaluate(() => { // where the picked player stands: the middle of their ring
    const st = window.Konva.stages.at(-1); const r = st.container().getBoundingClientRect();
    const q = st.find('Circle').find((n) => n.stroke() === '#06b6d4').getAbsolutePosition();
    return [q.x + r.left, q.y + r.top];
  });
  await send('touchStart', from);
  for (let i = 1; i <= 4; i++) await send('touchMove', [from[0], from[1] + i * 8]);
  const low = [from[0], from[1] + 32];
  await send('touchStart', low, spot);
  for (let i = 1; i <= 10; i++) { await send('touchMove', low, [spot[0] + i * 6, spot[1] + i]); await wait(40); }
  await send('touchEnd');
  await wait(150);
  const ran = (await now()).events.filter((e) => e.player === third);
  check(ran.some((e) => e.kind === 'move' && e.shooting) && ran.some((e) => e.shot?.way === 'R' && !e.shot.still), 'Shoot held and swiped while they run is a shot on the run, that way');
  await pic('run');
  await shoot(-30);
  check((await ways(`A:${third}`)) === 'L', 'a swipe after the run changes that shot’s side');
  await page.locator('.thumb.shoot').tap();
  await shoot(30);
  check((await ways(`A:${third}`)) === 'LR', 'a tap is a new shot from where they stopped, and a swipe then changes that one');
  const tip = await page.evaluate(() => {
    const st = window.Konva.stages.at(-1);
    const r = st.container().getBoundingClientRect();
    const a = st.find('Arrow').filter((n) => n.fill() === '#fde047').at(-2);
    const q = a.getAbsoluteTransform().point({ x: a.points().at(-2), y: a.points().at(-1) });
    return [q.x + r.left, q.y + r.top];
  });
  await tap(tip);
  await shoot(30);
  check((await ways(`A:${third}`)) === 'RR', 'a tapped shot is the one a swipe changes');
  await set.tap();
  await steps.nth(0).tap();
  await shoot(-30);
  const later = (await now()).events.filter((e) => e.player === third && e.shot);
  check(later.map((e) => e.beat + e.shot.way).join() === '1R,1R,2L', 'after Set, even looking at the set step, a swipe is their next step');

  await chip('right', 0).tap();
  await page.locator('.sel-out').tap();
  await page.waitForSelector('.sheet');
  await page.locator('.sheet .btn', { hasText: 'On the break' }).tap();
  await page.locator('.sheet .btn.primary').tap();
  p = await now();
  const out = p.events.find((e) => e.kind === 'out');
  check(out?.phase === 0 && typeof out.t === 'number', 'Out saves when it was tapped, and can be put on the break');
  await chip('left', 0).tap();
  await page.locator('.thumb.undo').tap();
  await page.locator('.thumb.undo').tap();
  check(!(await now()).events.some((e) => e.kind === 'out') && (await chip('right', 0).getAttribute('class')).includes('selected'), 'Undo takes the out back, and goes to that player');

  // SM-D: one row that's always the same height, so the field never changes size under a finger.
  const high = () => page.locator('.match .field-wrap').evaluate((n) => n.getBoundingClientRect().height);
  const picked = await high();
  await tap(at(20, 6));
  check((await page.locator('.slim-row .won-them').count()) === 2 && (await high()) === picked, 'a tap on open field brings back the two won buttons, and the field keeps its size');
  check(!/#\s|undefined/.test(await page.locator('.where-pill').innerText()) && /Point 1 · Live/.test((await page.locator('.where-pill').innerText()).replace(/\s+/g, ' ')), 'the top says Point 1 · Live');
  await page.locator('.match-menu-btn').tap();
  const text = await page.locator('.fm-sheet .mm').innerText();
  check(/Game over[\s\S]*Timeouts[\s\S]*Add a note[\s\S]*Stats and replay[\s\S]*This point[\s\S]*Game settings/.test(text) && !/watched/i.test(text), 'the menu is the short one');
  await pic('menu');
  const fold = page.locator('.mm > details > summary');
  await fold.nth(1).tap();
  const wide = await page.locator('.fm-sheet').evaluate((n) => [n.scrollWidth - n.clientWidth, ...[...n.querySelectorAll('.mm button, .mm label')].filter((b) => b.offsetWidth && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)]);
  check(wide.join() === '0', `Game settings opens, and fits (${wide})`);
  await pic('settings');
  await fold.nth(1).tap();
  await fold.nth(0).tap();
  check(await page.locator('.mm .fm-li', { hasText: 'Back to picking players' }).isVisible(), 'This point has the way back to picking players');
  await page.locator('.mm-to .btn').first().tap();
  check((await saved()).timeoutsA === 1, 'a tap on a team adds a timeout');
  await page.locator('.fm-backdrop').tap({ position: { x: (viewport ?? devices[device].viewport).width - 8, y: 300 } });
  await chip('left', 0).tap();

  // Goldy, Dec 28: no marking who's being watched.
  const c0 = await chip('left', 1).boundingBox();
  await tap([c0.x + 17, c0.y + c0.height / 2], 700);
  check(!(await now()).watch && !(await page.locator('.tchip.watched, .watch-note').count()), 'holding a name marks nobody as watched');
  await chip('left', 0).tap();

  // Two fingers zoom, and log nothing.
  const n = (await now()).events.length;
  const [a, b] = [at(90, 60), at(110, 60)];
  await send('touchStart', a, b);
  for (let i = 1; i <= 6; i++) await send('touchMove', [a[0] - i * 6, a[1]], [b[0] + i * 6, b[1]]);
  await send('touchEnd');
  check((await page.locator('.bk-fit').isVisible()) && (await now()).events.length === n, 'two fingers zoom, and log nothing');
  await page.locator('.bk-fit').tap();

  // From video after all: no times left anywhere. From the point's own sheet, or by starting it over.
  const startOver = async (as) => {
    await page.locator('.match-menu-btn').tap();
    await page.locator('.mm > details > summary').nth(0).tap();
    await page.locator('.mm .fm-li', { hasText: 'Back to picking players' }).tap();
    await page.locator('.film-ask .btn', { hasText: as }).tap();
    await start.tap();
    await page.waitForSelector('.thumb.set');
    await wait(300);
  };
  if (device === 'iPhone 15') await startOver('video');
  else {
    await page.locator('.where-pill').tap();
    await pic('sheet');
    await page.locator('.sheet .btn', { hasText: 'From video' }).tap();
  }
  p = await now();
  check(p.film && Object.values(p.steps).flat().every((t) => t === null) && p.events.every((e) => e.t === undefined) && !p.clock && !p.began, 'switching to video takes every time away');
  if (device === 'iPhone 15') {
    await startOver('Live');
    p = await now();
    check(!p.film && p.cut && !p.began, 'started over live, its real start isn’t known, so none is saved');
  }
  await ctx.close();
}
await Promise.all([
  ['iPhone SE (3rd gen)', 215, { width: 375, height: 553 }],
  ['iPhone 15', 320, { width: 393, height: 659 }],
  ['iPhone 15 landscape', 255, { width: 734, height: 343 }],
  ['iPad Pro 11', 600],
  ['iPad Pro 11 landscape', 600],
  ['iPad Mini landscape', 560],
  ['iPad Mini landscape', 540, { width: 1133, height: 665 }],
  ['iPad Mini landscape', 440, { width: 1024, height: 560 }],
].map(([d, least, v]) => run(d, least, v).catch((e) => (failures++, console.log(`FAIL: ${d}: ${e.message.slice(0, 500)}`)))));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exitCode = failures ? 1 : 0;
