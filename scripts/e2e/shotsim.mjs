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
await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'editor', id: 'worldcup-2026', walk: true, review: true })));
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

await B('Dodgy menu').click();
await B('Shot Dynamics').click();
await B('+ Add a shot').click();
let s = await saved();
check(s && s.x === 10 && s.tx === 85, 'a shot is added in 2D and saved');
await B('Velocity down').click();
check((await saved()).fps.v === 285, 'velocity steps down to 285');
for (let i = 0; i < 5; i++) await B('Velocity up').click();
check((await saved()).fps.v === 300, 'velocity stops at the 300 fps limit');
await B('Barrel height up').click();
await B('Loose').click();
s = await saved();
check(s.height === 4.25 && s.spread === 2, 'barrel height and spread change');
await B('Medium').click();
await B('Dodgy menu').click();
await drag(await at2d(s.tx, s.ty), await at2d(100, 48));
s = await saved();
check(Math.abs(s.tx - 100) < 1 && Math.abs(s.ty - 48) < 1, `the target drags in 2D (${s.tx}, ${s.ty})`);
await drag(await at2d(s.x, s.y), await at2d(14, 46));
s = await saved();
check(Math.abs(s.x - 14) < 1 && Math.abs(s.y - 46) < 1, `the shooter drags in 2D (${s.x}, ${s.y})`);
await snap('sim-2d');

await page.locator('button:visible', { hasText: /^3D$/ }).first().click();
await page.waitForTimeout(2500);
await snap('sim-3d');
// A fresh shot from where you stand is aimed straight ahead, so its target's foot is on the screen's center line.
await B('Dodgy menu').click();
if (!(await B('Remove').isVisible())) await B('Shot Dynamics').click();
await B('Remove').click();
check((await saved()) === null, 'Remove takes the shot away');
await B('+ Shot from here').click();
await snap('sim-3d-menu');
await B('Dodgy menu').click();
await page.waitForTimeout(500);
const before = await saved();
const { width, height } = page.viewportSize();
const target = [width / 2, height * 0.525];
await drag(target, [target[0] + 90, target[1] + 14]);
s = await saved();
check(s.tx !== before.tx || s.ty !== before.ty, `the target drags in 3D (${before.tx}, ${before.ty} to ${s.tx}, ${s.ty}, ${s.th} ft up)`);
check(s.x === before.x && s.y === before.y, 'and the shooter stays put');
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
await tap('Shot Dynamics');
await tap('+ Shot from here');
check(await B('Barrel height up').isVisible(), 'the field menu has it in Options');
await snap('sim-fields');

await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
