// Plan's 2D field stands on end on an upright iPhone (Goldy's pick CH-A, Dec 29), on the built app (run after `npm run build`):
//   node scripts/e2e/planonend.mjs [--shots=<folder>]
// It's bigger, clear of the tools, and everything a finger does still lands on the right spot of the field.
import { chromium, devices, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const ok = (v, m) => {
  console.log(`${v ? 'PASS' : 'FAIL'}: ${m}`);
  if (!v) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const saved = (page) => page.evaluate(() => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => {
    const r = o.result.transaction('keyval').objectStore('keyval').get('layout:worldcup-2026');
    r.onsuccess = () => done(r.result);
  };
}));
/** How the field sits on the glass: its corner, its scale, and its turn, and a way to find any spot of it. */
const fieldAt = async (page) => {
  const f = await page.evaluate(() => {
    const st = window.Konva.stages.at(-1), g = st.findOne('.bg').getParent(), r = st.container().getBoundingClientRect(), m = g.getAbsoluteTransform().getMatrix();
    return { m, left: r.left, top: r.top };
  });
  const [a, b, c, d, e, g] = f.m;
  const at = (x, y) => [f.left + a * x + c * y + e, f.top + b * x + d * y + g];
  const ends = [at(0, 0), at(150, 120)];
  return { at, scale: Math.hypot(a, b), onEnd: Math.abs(a) < 0.01, left: Math.min(ends[0][0], ends[1][0]), right: Math.max(ends[0][0], ends[1][0]), top: Math.min(ends[0][1], ends[1][1]), bottom: Math.max(ends[0][1], ends[1][1]) };
};
const near = (a, b, by = 0.8) => a && Math.hypot(a[0] - b[0], a[1] - b[1]) < by;
const drag = async (page, ...pts) => {
  await page.mouse.move(...pts[0]);
  await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(...p, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(300);
};
const open = async (device, more = {}) => {
  const ctx = await browser.newContext({ ...devices[device], ...more, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => ok(false, `${device}: page error: ${e.message}`));
  await page.goto(server.url);
  await page.waitForSelector('.start-mode-field');
  await page.waitForTimeout(1200);
  await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } })));
  await page.reload();
  await page.waitForSelector('.fm-plan-tools');
  await page.waitForTimeout(900);
  return { ctx, page };
};

for (const device of ['iPhone SE (3rd gen)', 'iPhone 17 Pro', 'iPhone 17 Pro Max']) {
  const { ctx, page } = await open(device);
  const say = (v, m) => ok(v, `${device}: ${m}`);
  const shot = (name) => shots && page.screenshot({ path: `${shots}/${device.replace(/\W+/g, '-')}-${name}.png` });
  let f = await fieldAt(page);
  const wide = page.viewportSize().width;
  const tools = await page.locator('.fm-plan-tools').boundingBox();
  say(f.onEnd && f.at(0, 60)[1] > f.at(150, 60)[1], 'the field stands on end, our side at the bottom');
  say(f.scale / (wide / 164) > 1.15, `bigger than lying down (${Math.round((f.scale / (wide / 164) - 1) * 100)}%)`);
  say(f.left >= 0 && f.right <= wide && f.top >= 58 && f.bottom <= tools.y, 'all of it shows, clear of the tools');
  await shot('open');
  // A breakout from our base to the snake lands on the same spots of the field.
  const had = (await saved(page)).marks?.length ?? 0;
  await page.getByRole('button', { name: 'Breakout', exact: true }).click();
  await page.waitForTimeout(300);
  await drag(page, f.at(4, 60), f.at(20, 80), f.at(40, 104));
  await page.waitForTimeout(700);
  let m = (await saved(page)).marks.at(-1);
  say(near(m.points, [4, 60]) && near(m.points.slice(-2), [40, 104]), `a breakout lands where it was drawn (${m.points.slice(0, 2)} to ${m.points.slice(-2)})`);
  await shot('drawn');
  // Its end drags with the finger.
  await drag(page, f.at(...m.points.slice(-2)), f.at(46, 98), f.at(50, 95));
  await page.waitForTimeout(700);
  m = (await saved(page)).marks.at(-1);
  say(near(m.points.slice(-2), [50, 95]), `its end drags with the finger (${m.points.slice(-2)})`);
  // Its card sits under the field, not on it, for a lane or bounce with heights to set too. Set brings the tools back.
  const clear = async (what) => {
    const c = await page.locator('.mark-card').boundingBox(), d = await page.locator('.fm-dim').boundingBox();
    const cut = await page.evaluate(() => [...document.querySelectorAll('.mark-card b, .mark-card .btn')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    say(c.y > f.at(5, 60)[1] && c.x + c.width <= d.x, `the ${what}'s card covers neither the field nor 2D/3D`);
    say(!cut.length, `its words fit ${cut.join(', ')}`);
    await shot(what);
    await page.getByRole('button', { name: 'Set', exact: true }).click();
  };
  await clear('breakout');
  await page.getByRole('button', { name: 'Lane', exact: true }).click();
  await page.waitForTimeout(250);
  const tip = await page.locator('.plan-field > .hint').boundingBox(), done = await page.locator('.fm-plan-done').boundingBox(), bar = await page.locator('.fit-bar').boundingBox();
  say(tip.y > f.bottom && tip.x + tip.width <= done.x && tip.y + tip.height <= bar.y, 'the drawing tip sits under the field, beside Done');
  await shot('tip');
  await drag(page, f.at(6, 56), f.at(118, 50));
  await clear('lane');
  // A line that is already set opens its card without taking the tools away.
  await page.mouse.click(...f.at((m.points[0] + m.points[2]) / 2, (m.points[1] + m.points[3]) / 2));
  await page.waitForTimeout(250);
  const under = await page.evaluate(() => [...document.querySelectorAll('.fm-plan-tools button, .fm-dim, .mark-card .btn')].filter((e) => { const b = e.getBoundingClientRect(); return !e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); }).map((e) => e.textContent));
  say((await page.locator('.mark-card').getByRole('button', { name: 'Unlock' }).isVisible()) && !under.length, `a set line's card leaves the tools to tap ${under.join(', ')}`);
  await shot('set-line');
  await page.getByRole('button', { name: 'Bounce', exact: true }).click();
  await page.waitForTimeout(250);
  await drag(page, f.at(6, 64), f.at(75, 65), f.at(110, 98));
  await clear('bounce shot');
  // Zoomed in, then a drag on the grass moves the field with the finger, and Fit brings it back.
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.waitForTimeout(200);
  const z = await fieldAt(page);
  const mid = [(f.left + f.right) / 2, (f.top + f.bottom) / 2];
  say(Math.abs(z.scale / f.scale - 1.69) < 0.01 && near(z.at(75, 60), f.at(75, 60), 1), 'zooming in keeps the middle in the middle');
  await drag(page, z.at(75, 88), [z.at(75, 88)[0] - 40, z.at(75, 88)[1] + 60]);
  const p = await fieldAt(page);
  say(near(p.at(75, 60), [mid[0] - 40, mid[1] + 60], 1.5), 'a drag moves the field with the finger');
  await shot('zoomed');
  // Two fingers: the spot between them stays there.
  const cdp = await ctx.newCDPSession(page);
  const [cx, cy] = [200, 300];
  const touch = (type, gap) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: gap ? [-gap, gap].map((d, id) => ({ x: cx + d, y: cy, id })) : [] });
  const spot = (q) => [(q.at(0, 0)[1] - cy) / q.scale, (cx - q.at(0, 0)[0]) / q.scale];
  const before = spot(p);
  await touch('touchStart', 40);
  for (const g of [40, 50, 60, 70, 80]) await touch('touchMove', g);
  await touch('touchEnd');
  await page.waitForTimeout(300);
  const q = await fieldAt(page);
  say(q.scale / p.scale > 1.5 && near(spot(q), before, 1), `pinching keeps the spot between the fingers (${(q.scale / p.scale).toFixed(2)}x)`);
  await page.getByRole('button', { name: 'Fit the whole field' }).click();
  await page.waitForTimeout(200);
  const back = await fieldAt(page);
  say(Math.abs(back.scale - f.scale) < 0.001 && near(back.at(75, 60), f.at(75, 60), 0.5), 'Fit shows the whole field again');
  // A note's box opens over the top, and all of the field moves down under it.
  await page.locator('.nt-btn').click();
  await page.waitForSelector('.nt-box');
  await page.waitForTimeout(400);
  const n = await fieldAt(page), box = await page.locator('.nt-box').boundingBox();
  say(n.top >= box.y + box.height && n.bottom <= page.viewportSize().height && n.scale / (wide / 164) > 0.95, `all of it shows under a note's box (${Math.round((n.scale / (wide / 164) - 1) * 100)}% against lying down)`);
  say(!(await page.locator('.fm-plan-tools').isVisible()) && !(await page.locator('.fit-bar').isVisible()), 'with nothing else over it');
  await shot('note');
  // The box grows as you type, and the field stays under it.
  await page.locator('.nt-box textarea').fill('One\nTwo\nThree\nFour\nFive\nSix');
  await page.locator('.nt-status', { hasText: 'Saved' }).waitFor();
  await page.waitForTimeout(300);
  const long = await fieldAt(page), tall = await page.locator('.nt-box').boundingBox();
  say(tall.height > box.height + 40 && long.top >= tall.y + tall.height && long.bottom <= page.viewportSize().height, `and under six lines (${Math.round(tall.height - box.height)} px more)`);
  await shot('long-note');
  await page.locator('.nt-box textarea').fill('');
  await page.waitForTimeout(300);
  say(near((await fieldAt(page)).at(75, 60), n.at(75, 60), 0.5), 'and back up as the words go');
  await page.locator('.nt-box').getByRole('button', { name: 'Done' }).click();
  await page.waitForTimeout(400);
  say(near((await fieldAt(page)).at(75, 60), f.at(75, 60), 0.5), 'and back up when it closes');
  // On its side the field lies down, and stands up again.
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: height, height: width });
  await page.waitForTimeout(500);
  say(!(await fieldAt(page)).onEnd, 'lies down when the phone is on its side');
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(500);
  f = await fieldAt(page);
  say(f.onEnd, 'and stands up again');
  say((await saved(page)).marks.length === had + 3, 'three lines were added, and nothing else');
  await ctx.close();
}
for (const device of ['iPad Pro 11', 'iPad Pro 11 landscape', 'iPad Mini']) {
  const { ctx, page } = await open(device);
  const f = await fieldAt(page);
  ok(!f.onEnd, `${device}: the field lies down, as before`);
  await page.getByRole('button', { name: 'Breakout', exact: true }).click();
  await page.waitForTimeout(250);
  await drag(page, f.at(4, 60), f.at(40, 104));
  ok((await page.locator('.mark-card').isVisible()) && (await page.locator('.fm-plan-tools').isVisible()), `${device}: the tools stay beside a picked line's card`);
  await ctx.close();
}
// Pictures and slides still show the field lying down: a slide made on an upright iPhone is the iPad's.
const slide = async (device) => {
  const { ctx, page } = await open(device);
  if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
  if (!(await page.locator('.fm-tile', { hasText: 'Make slide' }).count())) await page.locator('.fm-fold', { hasText: 'Options' }).click();
  await page.locator('.fm-tile', { hasText: 'Make slide' }).click();
  await page.waitForSelector('.fc-slides');
  if (await page.locator('.fm-sheet').count()) await page.locator('.dm-btn:visible').first().click();
  await page.locator('.fc-slides').first().click();
  const px = await page.locator('img[alt="Slide 1"]').evaluate(async (i) => {
    await i.decode();
    const g = Object.assign(document.createElement('canvas'), { width: 160, height: 90 }).getContext('2d');
    g.drawImage(i, 0, 0, 160, 90);
    return [...g.getImageData(0, 0, 160, 90).data];
  });
  await ctx.close();
  return px;
};
const [phone, pad] = [await slide('iPhone 17 Pro'), await slide('iPad Pro 11')];
const apart = phone.reduce((sum, v, i) => sum + Math.abs(v - pad[i]), 0) / phone.length;
ok(apart < 1, `a slide made on an upright iPhone shows the field lying down, as on an iPad (${apart.toFixed(2)} of 255 apart)`);
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
