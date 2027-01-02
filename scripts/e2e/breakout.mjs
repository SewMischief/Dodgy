// The Breakouts editor (list 44 + 46), on the built app (run after `npm run build`):
//   node scripts/e2e/breakout.mjs
// Every control is on screen on each device. A drag runs the drawn route, even after a rest; Shoot, a delay, redrawing a
// part, removing one shot, Set for one player, tapping a bunker, and a pinch (real touches) each save what they should.
// A new breakout doesn't wait for everyone, an older one still does and is unchanged by playing, and Plan's own
// breakout plays but can't be changed here.
import { chromium, devices, serveDist } from './serve.mjs';

let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const LID = 'worldcup-2026';
const KEY = 'track:breakouts:' + LID;
const slots = [
  { label: 'Dorito', steps: [{ beat: 1, x: 19, y: 24, tx: 70, ty: 8 }] },
  { label: 'Can', steps: [{ beat: 1, x: 9, y: 35 }, { beat: 2, x: 28, y: 50 }] },
  { label: 'Center', steps: [] },
  { label: 'Temple', steps: [] },
  { label: 'Snake', steps: [{ beat: 1, x: 19, y: 98 }] },
];
const server = await serveDist();
const browser = await chromium.launch();

/** Reads a saved item, or with `put` changes it (a function's text, given the item). */
const db = (page, key, put) =>
  page.evaluate(
    ([key, put]) =>
      new Promise((done) => {
        const o = indexedDB.open('keyval-store');
        o.onsuccess = () => {
          const t = o.result.transaction('keyval', 'readwrite');
          const s = t.objectStore('keyval');
          let out;
          s.get(key).onsuccess = (e) => {
            out = e.target.result;
            if (put) s.put((0, eval)(`(${put})`)(out), key);
          };
          t.oncomplete = () => done(out);
        };
      }),
    [key, put && String(put)],
  );

async function run(name) {
  const ctx = await browser.newContext({ ...devices[name], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(3000);
  await db(page, KEY, `() => [{ id: 'one', layoutId: '${LID}', name: 'Check', updatedAt: 1, slots: ${JSON.stringify(slots)} }, { id: 'two', layoutId: '${LID}', name: 'New', updatedAt: 1, slots: ${JSON.stringify(slots.map(({ label }) => ({ label, steps: [] })))} }]`);
  await db(page, 'layout:' + LID, `(l) => ({ ...l, marks: [...(l.marks ?? []), { id: 'run1', layer: 'breakout', color: '#f0f', points: [4, 50, 12, 40, 20, 30, 30, 22] }] })`);
  const open = async (id) => {
    await page.evaluate(([LID, id]) => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'breakout', layoutId: LID, id, back: { name: 'home' } }, title: 'Scout' })), [LID, id]);
    await page.reload();
    await page.waitForSelector('.bk-deck');
    await page.waitForTimeout(600);
  };
  await open('one');

  const offScreen = () => page.evaluate(() => [...document.querySelectorAll('.match button:not(.title-btn)')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.height < 40); }).map((e) => e.textContent || e.ariaLabel));
  const off = await offScreen();
  check(!off.length, `${name}: every button is on screen and big enough${off.length ? ' (not: ' + off.join(', ') + ')' : ''}`);

  // The same places on the glass as the app works out: on end (our side at the bottom) only on an upright phone.
  const w = await page.locator('.field-wrap').boundingBox();
  const turn = name.startsWith('iPhone') && w.height > w.width;
  const k = turn ? Math.min(w.width / 124, w.height / 154) : Math.min(w.width / 160, w.height / 130);
  const at = (x, y) => (turn ? [w.x + (w.width - 120 * k) / 2 + y * k, w.y + (w.height + 150 * k) / 2 - x * k] : [w.x + (w.width - 150 * k) / 2 + x * k, w.y + (w.height - 120 * k) / 2 + y * k]);
  check(turn === ['iPhone SE (3rd gen)', 'iPhone 15'].includes(name), `${name}: the field ${turn ? 'stands on end' : 'lies sideways'}`);
  const all = async (i) => (await db(page, KEY))[i];
  const step = async (slot, beat = 1, i = 0) => (await all(i)).slots[slot].steps.find((s) => s.beat === beat);
  const press = (label) => page.getByRole('button', { name: label }).click();
  const drag = async (...P) => {
    await page.mouse.move(...at(...P[0]));
    await page.mouse.down();
    for (const p of P.slice(1)) await page.mouse.move(...at(...p), { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(150);
  };
  const hold = async (x, y, ms = 650) => {
    await page.mouse.move(...at(x, y));
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
    await page.waitForTimeout(150);
  };
  const told = () => page.locator('.bk-said').innerText();
  const nearTo = (x, y, a, b, r = 1) => Math.hypot(x - a, y - b) < r;

  // An older breakout: a change saves in the new way, and Undo puts back exactly what was there.
  await drag([9, 35], [30, 40], [30, 60]);
  let c = await step(1, 2);
  check(nearTo(c.x, c.y, 28, 50), `${name}: a drag that starts off the player does nothing`);
  await hold(28, 50);
  await drag([28, 50], [40, 50], [40, 62]);
  c = await step(1, 2);
  check(nearTo(c.x, c.y, 40, 62) && c.path?.length >= 6, `${name}: holding a player opens their last set step, and a drag runs them on along the drawn line`);
  check(!(await all(0)).own, `${name}: an older breakout still waits for each moment`);
  await page.getByLabel('Undo').click();
  await page.waitForTimeout(150);
  check(JSON.stringify((await all(0)).slots) === JSON.stringify(slots), `${name}: Undo puts it all back`);

  // A new one.
  await open('two');
  const off2 = await offScreen();
  check(!off2.length, `${name}: with nobody highlighted too${off2.length ? ' (not: ' + off2.join(', ') + ')' : ''}`);
  await press('Shoot');
  check((await page.locator('.bk-said').innerText()) === 'Tap a player first', `${name}: Shoot asks for a player first`);
  await page.mouse.move(...at(3.2, 46));
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.move(...at(12, 30), { steps: 10 });
  await page.mouse.move(...at(40, 28), { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  c = await step(0, 1, 1);
  check(c && nearTo(c.x, c.y, 40, 28) && c.path.length >= 6 && !c.shots && c.tx === undefined, `${name}: a drag runs, even after resting on the player`);
  check((await all(1)).own === true, `${name}: a new breakout doesn’t wait for everyone`);
  await press('Shoot');
  await press('Shoot');
  await page.waitForTimeout(150); // the second one's save
  c = await step(0, 1, 1);
  check(c.shots?.length === 2 && c.shots.every((s) => s.a === 1 && s.still) && Math.hypot(c.shots[0].tx - c.shots[1].tx, c.shots[0].ty - c.shots[1].ty) > 8, `${name}: two taps on Shoot are two shots with their own targets`);
  await drag([c.shots[0].tx, c.shots[0].ty], [100, 60]);
  c = await step(0, 1, 1);
  check(nearTo(c.shots[0].tx, c.shots[0].ty, 100, 60) && c.shots.length === 2, `${name}: a target drags`);
  // Its X goes wherever is clearest, so look for its red on the players' layer.
  await page.mouse.click(...at(100, 60));
  await page.waitForTimeout(100);
  const x = await page.evaluate(([x, y]) => {
    const canvas = [...document.querySelectorAll('.field-wrap canvas')].at(-1);
    const r = canvas.getBoundingClientRect();
    const k = canvas.width / r.width;
    for (let q = 0; q < 8; q++) {
      const at = [x + 34 * Math.cos((q * Math.PI) / 4), y + 34 * Math.sin((q * Math.PI) / 4)];
      const [red, green, , a] = canvas.getContext('2d').getImageData((at[0] - r.left) * k, (at[1] - r.top - 10) * k, 1, 1).data;
      if (red === 220 && green === 38 && a === 255) return at;
    }
  }, at(100, 60));
  if (x) await page.mouse.click(...x);
  await page.waitForTimeout(150);
  c = await step(0, 1, 1);
  check(c.shots.length === 1 && !nearTo(c.shots[0].tx, c.shots[0].ty, 100, 60), `${name}: tap a shot, then its X, removes only that one`);
  // The part between two spots on the line.
  const before = (await step(0, 1, 1)).path;
  await drag([20, 29.3], [24, 45], [32, 28.6]);
  c = await step(0, 1, 1);
  check(nearTo(c.x, c.y, 40, 28) && Math.max(...c.path.filter((_, q) => q % 2 && q > 5)) > 36 && JSON.stringify(before) !== JSON.stringify(c.path), `${name}: starting on the line redraws a part, and the end stays`);
  await press(/^Set/);
  await press(/^Set/);
  check((await page.locator('.bk-said').innerText()).includes('Draw step 2 first') && (await page.locator('.bk-moment').count()) === 2, `${name}: Set readies one player for step 2, and a second tap adds nothing`);
  await press('Shoot');
  await drag([40, 28], [58, 40]);
  c = await step(0, 2, 1);
  check(c.shots?.[0].a === 0 && c.shots[0].still && nearTo(c.x, c.y, 58, 40), `${name}: Shoot, then a drag, is a delay`);
  check((await all(1)).slots.slice(1).every((s) => !s.steps.length), `${name}: and nobody else changed`);
  // Set steps are locked: nothing changes one until it's held open.
  await press(/^Set/);
  await page.locator('.bk-moment').first().click();
  check((await page.locator('.bk-moment.on').innerText()).trim() === '1', `${name}: a number goes back to that step`);
  const locked = JSON.stringify(await all(1));
  await drag([40, 28], [60, 90]);
  check((await told()) === 'Step 1 is set. Hold Dorito to edit', `${name}: a drag on a set step says to hold`);
  await press('Shoot');
  await drag([24, 40], [30, 60]);
  check(JSON.stringify(await all(1)) === locked && (await page.getByRole('button', { name: 'Clear' }).isDisabled()), `${name}: and nothing changes a set step`);
  await hold(40, 28);
  await page.waitForTimeout(1900);
  check((await told()) === 'Editing Dorito step 1' && (await page.locator('.bk-moment.edit').count()) === 1, `${name}: holding the player opens it, and says so`);
  await drag([40, 28], [50, 22]);
  c = await step(0, 1, 1);
  const c2 = await step(0, 2, 1);
  check(nearTo(c.x, c.y, 50, 22) && nearTo(c2.x, c2.y, 58, 40) && c2.shots.length === 1, `${name}: the change saves, and step 2 still ends where it did`);
  await press(/^Set/);
  check((await told()) === 'Dorito step 1 saved' && (await page.locator('.bk-moment.on').innerText()).trim() === '3', `${name}: Set closes it and goes back to the step they were on`);
  await page.locator('.bk-moment').first().scrollIntoViewIfNeeded();
  const num = await page.locator('.bk-moment').first().boundingBox();
  await page.mouse.move(num.x + num.width / 2, num.y + num.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
  await page.waitForTimeout(100);
  check((await page.locator('.bk-moment.edit').innerText()).trim() === '1', `${name}: holding a step's number opens that step`);
  await press(/^Set/);
  // Their name, tapped with a finger: the sheet that opens stays open.
  const label = page.locator('.bk-man, .bk-name').filter({ visible: true }).first();
  await label.tap();
  await page.waitForTimeout(400);
  check(await page.getByText('Player spot name').isVisible(), `${name}: tapping the highlighted player's name renames them`);
  await page.getByRole('button', { name: 'Cancel' }).click();
  if (await page.locator('.bk-man').first().isVisible()) {
    const man = await page.locator('.bk-man').first().boundingBox();
    await page.mouse.move(man.x + man.width / 2, man.y + man.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(650);
    await page.mouse.up();
    await page.waitForTimeout(100);
    check((await page.locator('.bk-moment.edit').innerText()).trim() === '2' && !(await page.getByText('Player spot name').count()), `${name}: holding their name opens their last set step, not Rename`);
    await press(/^Set/);
  }
  // Undo goes back to the player it was about.
  await hold(58, 40);
  await drag([58, 40], [62, 44]);
  await press(/^Set/);
  await drag([3.2, 74], [20, 90]);
  for (let i = 0; i < 2; i++) await page.getByLabel('Undo').click();
  await page.waitForTimeout(1900);
  check((await step(4, 1, 1)) === undefined && nearTo((await step(0, 2, 1)).x, (await step(0, 2, 1)).y, 58, 40) && (await told()) === 'Editing Dorito step 2', `${name}: Undo goes back to the player it changes (${await told()})`);
  // Reopening locks what was drawn too: a drag is their next step.
  await open('two');
  const reopened = (await step(0, 2, 1)).path;
  await page.mouse.move(...at(58, 40));
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.move(...at(75, 50), { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  c = await step(0, 3, 1);
  check(c && nearTo(c.x, c.y, 75, 50) && JSON.stringify((await step(0, 2, 1)).path) === JSON.stringify(reopened), `${name}: after reopening, a rest then a drag is a new step, and the set one stays`);
  const shows = await page.evaluate(() => { const r = document.querySelector('.bk-time').getBoundingClientRect(); const q = document.querySelector('.bk-moment.on').getBoundingClientRect(); return q.top >= r.top - 1 && q.bottom <= r.bottom + 1 && q.left >= r.left - 1 && q.right <= r.right + 1; });
  check(shows, `${name}: the step being worked on is in view`);

  // A tap on the line, then a button, says how they go from there (Goldy, Jan 1). Done on a new one, and then it's put back.
  await open('two');
  await page.mouse.click(...at(75, 50));
  await drag([75, 50], [100, 50]);
  const plain = JSON.stringify((await step(0, 4, 1)) ?? (await step(0, 3, 1)));
  const beat = (await step(0, 4, 1)) ? 4 : 3;
  const line = async (x) => { await page.mouse.click(...at(x, 50)); await page.waitForTimeout(100); };
  const how = async (label) => { await press(label); await page.waitForTimeout(150); };
  await line(88);
  const five = (await page.locator('.bk-how .btn').allInnerTexts()).join();
  const off3 = [...(await offScreen()), ...(await page.evaluate(() => [...document.querySelectorAll('.bk-how .btn')].filter((e) => { const r = e.getBoundingClientRect(); return [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].some(([u, v]) => !e.contains(document.elementFromPoint(r.left + r.width * u, r.top + r.height * v))); }).map((e) => e.textContent + ' (covered)')))];
  check(five === 'Delay,Slide,Dive,Crawl,Run' && !off3.length, `${name}: a tap on the line shows Delay, Slide, Dive, Crawl, and Run (${five}${off3.length ? ', not on screen: ' + off3.join(', ') : ''})`);
  await how('Dive');
  c = await step(0, beat, 1);
  check(c.marks?.length === 1 && c.marks[0].k === 'dive' && Math.abs(c.marks[0].at - 0.52) < 0.03 && (await page.locator('.bk-how .on').innerText()) === 'Dive', `${name}: Dive is saved where the line was tapped (${JSON.stringify(c.marks)})`);
  await how('Slide');
  check((await told()) === 'They crawl in. Tap Run first' && (await step(0, beat, 1)).marks.length === 1, `${name}: nobody slides in from a crawl`);
  await how('Dive');
  check(!(await step(0, beat, 1)).marks, `${name}: the same button takes it off`);
  await how('Slide');
  await how(/^Delay/);
  await how(/^Delay/);
  c = await step(0, beat, 1);
  check(c.marks?.[0].k === 'slide' && c.marks[0].at === 1 && c.shots?.[0].secs === 2 && c.shots[0].still && (await page.locator('.bk-how .btn').first().innerText()) === 'Delay 2 s', `${name}: a slide ends the run, and Delay again is longer`);
  const kept = JSON.stringify(c);
  await open('two');
  check(JSON.stringify(await step(0, beat, 1)) === kept, `${name}: they're still there after opening it again`);
  await hold(100, 50);
  await line(88);
  for (let i = 0; i < 3; i++) await how(/^Delay/);
  await how('Slide');
  check(JSON.stringify(await step(0, beat, 1)) === plain, `${name}: with all of them off, the step is just as it was`);
  // The player at the end of the line is its end: a dive from there lands them in, and a slide ends there.
  await page.mouse.click(...at(100, 50));
  await page.waitForTimeout(100);
  check(await page.locator('.bk-how').getByText('Crawl').isDisabled(), `${name}: a tap on the player picks the end of their run`);
  await how('Dive');
  c = await step(0, beat, 1);
  check(c.marks?.[0].k === 'dive' && Math.abs(c.marks[0].at - 0.64) < 0.02, `${name}: a dive from there ends there (${JSON.stringify(c.marks)})`);
  await how('Dive');
  check(!(await step(0, beat, 1)).marks, `${name}: and again takes it off`);
  for (let i = 0; i < 3; i++) await page.getByLabel('Undo').click();
  await page.waitForTimeout(150);
  check((await step(0, beat, 1)).marks?.[0].k === 'slide', `${name}: Undo brings the last one back`);
  await press('Clear');
  await press(/^Set/);

  // Two fingers: one drags the snake player, the other holds Shoot from a quarter to three quarters of the way.
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const btn = await page.locator('.bk-shoot').boundingBox();
  const thumb = [btn.x + btn.width / 2, btn.y + btn.height / 2];
  const run = (t) => at(3.2 + 32.8 * t, 74 + 29 * t);
  await touch('touchStart', run(0));
  for (let i = 1; i <= 8; i++) {
    if (i === 3) await touch('touchStart', run(0.25), thumb);
    if (i === 7) {
      await page.waitForTimeout(350);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: thumb[0], y: thumb[1], id: 1 }] });
    }
    await touch('touchMove', run(i / 8), ...(i >= 3 && i < 7 ? [thumb] : []));
  }
  await touch('touchEnd');
  await page.waitForTimeout(250);
  let sn = await step(4, 1, 1);
  check(sn.shots?.length === 1 && Math.abs(sn.shots[0].a - 0.25) < 0.05 && Math.abs(sn.shots[0].b - 0.75) < 0.05 && !sn.shots[0].still, `${name}: holding Shoot marks that part of the run (${sn.shots?.map((s) => [s.a, s.b])})`);
  // A pinch zooms and logs nothing, even from beside a player.
  const was = JSON.stringify(await all(1));
  const [px, py] = at(36, 103);
  await touch('touchStart', [px, py]);
  await touch('touchStart', [px, py], [px + 40, py - 40]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [px - 6 * i, py + 2 * i], [px + 40 + 6 * i, py - 40 - 6 * i]);
  await touch('touchEnd');
  await page.waitForTimeout(150);
  check(JSON.stringify(await all(1)) === was && (await page.getByRole('button', { name: 'Fit field' }).count()) === 1, `${name}: a pinch zooms and changes nothing`);
  await press('Fit field');
  // Tapping a bunker (the center can, by the 50) sends the highlighted player.
  await page.mouse.click(...at(3.2, 60));
  const can = (await db(page, 'layout:' + LID)).bunkers.find((q) => q.x > 20 && q.x < 70 && q.y > 45 && q.y < 75);
  await page.mouse.click(...at(can.x, can.y));
  await page.waitForTimeout(150);
  c = await step(2, 1, 1);
  check(c && Math.hypot(c.x - can.x, c.y - can.y) < 9 && c.x < can.x, `${name}: a tap on a bunker sends them behind it`);
  await page.getByLabel('Play', { exact: true }).click();
  await page.getByLabel('Pause').waitFor();
  await page.getByLabel('Play', { exact: true }).waitFor({ timeout: 15000 });
  check(await page.getByRole('button', { name: /^Set/ }).isEnabled(), `${name}: it plays, then goes back to drawing`);

  await open('one');
  await page.getByLabel('Play', { exact: true }).click();
  await page.getByLabel('Pause').waitFor();
  const t0 = Date.now();
  await page.getByLabel('Play', { exact: true }).waitFor({ timeout: 15000 });
  check(Date.now() - t0 > 1000, `${name}: Play runs, then stops at the end (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  const idle = await page.evaluate(() => new Promise((r) => { let n = 0; const p = CanvasRenderingContext2D.prototype; const o = p.clearRect; p.clearRect = function (...a) { n++; return o.apply(this, a); }; setTimeout(() => { p.clearRect = o; r(n); }, 800); }));
  check(idle === 0, `${name}: nothing redraws once it has stopped (${idle})`);
  check(JSON.stringify((await db(page, KEY))[0].slots) === JSON.stringify(slots), `${name}: playing changes nothing`);

  await open('plan:' + LID);
  check((await page.locator('.bk-moment').count()) === 1 && !(await page.getByRole('button', { name: 'Shoot' }).count()) && !(await page.getByLabel('Undo').count()), `${name}: Plan's breakout only plays`);
  await page.getByLabel('Play', { exact: true }).click();
  await page.getByLabel('Pause').waitFor();
  await page.getByLabel('Play', { exact: true }).waitFor({ timeout: 15000 });
  const l = await db(page, 'layout:' + LID);
  check(l.marks.at(-1).points.length === 8, `${name}: and Plan's drawing is untouched`);
  // The same from Plan's own menu, and Done comes back to Plan.
  await page.evaluate((LID) => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: { id: LID, mode: 'plan' } })), LID);
  await page.reload();
  await page.waitForSelector('.editor');
  await page.locator('.dm-btn:visible').click();
  await page.getByRole('button', { name: 'Breakouts', exact: true }).click();
  await page.getByRole('button', { name: 'Drawn in Plan' }).click();
  await page.waitForSelector('.bk-deck');
  await page.getByLabel('Play', { exact: true }).click();
  await page.getByLabel('Pause').waitFor();
  await page.getByRole('button', { name: '‹ Done' }).click();
  await page.waitForSelector('.editor');
  check(await page.locator('.dm-btn:visible').isVisible(), `${name}: Plan's menu plays them, and Done goes back to Plan`);
  check(!errors.length, `${name}: no page errors${errors.length ? ': ' + errors[0] : ''}`);
  await ctx.close();
}
await Promise.all(['iPhone SE (3rd gen)', 'iPhone 15', 'iPhone 15 landscape', 'iPad Pro 11', 'iPad Pro 11 landscape'].map(run));
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
