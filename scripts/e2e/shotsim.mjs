// The shot simulator (Dec 22), on the built app (run after `npm run build`):
//   node scripts/e2e/shotsim.mjs [folder for screenshots]
// Set up in 2D, dragged in 2D and 3D, shared between them, kept after a reload, and gone once removed.
import { chromium, devices, serveDist } from './serve.mjs';

const shots = process.argv[2];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPad Pro 11 landscape'], deviceScaleFactor: 1, serviceWorkers: 'block' });
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
await page.goto(server.url);
await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'walk' } })));
await page.reload();
const B = (name) => page.getByRole('button', { name, exact: true });
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('dodgy:shot-sim:worldcup-2026')));
const snap = async (n) => shots && (await page.waitForTimeout(700), await page.screenshot({ path: `${shots}/${n}.png` }));
const drag = async (a, b) => {
  await page.mouse.move(...a);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8);
  await page.mouse.up();
  await page.waitForTimeout(300);
};
/** Field feet to the 2D screen, from the field's own drawing. */
const at2d = (x, y) =>
  page.evaluate(([x, y]) => {
    const st = window.Konva.stages[0], g = st.find('Group').find((n) => n.scaleX() > 1.7), c = st.container().getBoundingClientRect();
    return [c.left + g.x() + x * g.scaleX(), c.top + g.y() + y * g.scaleY()];
  }, [x, y]);

/** Moves a slider, the way a finger does. */
const slide = (name, v) => page.getByRole('slider', { name, exact: true }).fill(String(v));
const openSim = async () => {
  await B('Options').click();
  await B('Shot sim').click();
};
await B('Menu for World Cup 2026').click();
await openSim();
let s = await saved();
check(s && s.x === 10 && s.tx === 85, 'a shot is added in 2D and saved');
await page.locator('.sim-top', { hasText: 'of 60 hit' }).waitFor(); // the 3D shapes load first
check(/^~\d+ of 60 hit$/.test(await page.locator('.sim-top').innerText()), 'the card counts the hits: ' + (await page.locator('.sim-top').innerText()));
await slide('Speed', 285);
check((await saved()).fps.v === 285, 'speed slides to 285');
await slide('Speed', 300);
await slide('Barrel height', 66);
await slide('Target height', 48);
await B('Loose').click();
s = await saved();
check(s.fps.v === 300 && s.height === 5.5 && s.th === 4 && s.spread === 2, 'speed, barrel height, target height, and spread change');
await B('Med').click();
await snap('sim-2d-card');
await B('Menu for World Cup 2026').click();
await drag(await at2d(s.tx, s.ty), await at2d(100, 48));
s = await saved();
check(Math.abs(s.tx - 100) < 1 && Math.abs(s.ty - 48) < 1, `the target drags in 2D (${s.tx}, ${s.ty})`);
await drag(await at2d(s.x, s.y), await at2d(14, 46));
s = await saved();
check(Math.abs(s.x - 14) < 1 && Math.abs(s.y - 46) < 1, `the shooter drags in 2D (${s.x}, ${s.y})`);
/** A handle's middle on screen. */
const handle = async (n) => {
  const b = await B('Drag to move the ' + n).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
let h = await handle('target');
await drag(h, [h[0] - 40, h[1] + 30]);
let moved = await saved();
check(moved.tx < s.tx - 2 && moved.ty > s.ty + 2 && moved.x === s.x, 'the Target handle drags in 2D');
h = await handle('start');
await drag(h, [h[0] + 10, h[1] + 20]);
s = await saved();
check(s.x > moved.x && s.y > moved.y && s.tx === moved.tx, 'the Start handle drags in 2D');
await snap('sim-2d');

await page.locator('button:visible', { hasText: /^3D$/ }).first().click();
await page.waitForTimeout(2500);
await snap('sim-3d');
// A fresh shot from where you stand is aimed straight ahead, so its target's foot is on the screen's center line.
await B('Menu for World Cup 2026').click();
await openSim();
check(/^\d+ of 60 hit$/.test(await page.locator('.sim-top').innerText()), '3D counts the hits: ' + (await page.locator('.sim-top').innerText()));
await B('Close Shot sim').click();
check((await saved()) !== null && !(await page.locator('.sim-card').count()), '✕ closes the card and keeps the shot');
await B('Shot sim').click();
await B('Remove shot').click();
check((await saved()) === null && !(await page.locator('.sim-card').count()), 'Remove shot takes it away');
await B('Shot sim').click();
await snap('sim-3d-menu');
await B('Menu for World Cup 2026').click();
await page.waitForTimeout(500);
const before = await saved();
const { width, height } = page.viewportSize();
const target = [width / 2, height * 0.525];
await drag(target, [target[0] + 90, target[1] + 14]);
s = await saved();
check(s.tx !== before.tx || s.ty !== before.ty, `the target drags in 3D (${before.tx}, ${before.ty} to ${s.tx}, ${s.ty}, ${s.th} ft up)`);
check(s.x === before.x && s.y === before.y, 'and the shooter stays put');
h = await handle('target');
await drag(h, [h[0] - 60, h[1]]);
moved = await saved();
check(moved.ty !== s.ty && moved.th === s.th && moved.x === s.x, 'the Target handle drags in 3D, at the same height');
s = moved;
await page.waitForTimeout(400);
await snap('sim-3d-dragged');
await page.reload();
await page.waitForTimeout(1500);
check(JSON.stringify(await saved()) === JSON.stringify(s), 'the shot is still there after a reload');

// A field of your own: the same simulator, inside Options in the field menu.
await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'last' })));
await page.reload();
const tap = async (t) => (await page.locator('button:visible', { hasText: t }).first().click(), page.waitForTimeout(900));
await page.getByText('Event fields').click();
await tap('Try on a copy');
await page.waitForTimeout(2000);
await page.mouse.click(40, 45);
await tap(/^\W*Walk\W*$/);
await page.waitForTimeout(1000);
await page.mouse.click(40, 45);
await tap('Options');
await tap('Shot sim');
check(await page.getByRole('slider', { name: 'Barrel height' }).isVisible(), 'the field menu has it in Options');
await snap('sim-fields');

await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
