// The height sliders on a drawn lane or bounce shot (Dec 22), on the built app (run after `npm run build`):
//   node scripts/e2e/markheights.mjs [folder for screenshots]
// Drawn in 2D, heights slid in 2D and 3D, kept when the line moves, one Undo step a slide, and gone once Set.
import { chromium, devices, serveDist } from './serve.mjs';

const shots = process.argv[2];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();

async function run(device) {
  const tag = device.replace(/\W+/g, '-').toLowerCase();
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${tag}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  await page.goto(server.url);
  await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'last' })));
  await page.reload();
  const tap = async (t) => (await page.locator('button:visible', { hasText: t }).first().click(), page.waitForTimeout(700));
  const snap = async (n) => shots && (await page.waitForTimeout(900), await page.screenshot({ path: `${shots}/${tag}-${n}.png` }));
  const slider = (name) => page.getByRole('slider', { name: name + ' height', exact: true });
  /** Field feet to the 2D screen, from the field's own drawing (turned on an upright phone). */
  const at2d = (x, y) =>
    page.evaluate(([x, y]) => {
      const st = window.Konva.stages[0], g = st.find('Group').find((n) => n.scaleX() > 1.7), c = st.container().getBoundingClientRect();
      const p = g.getAbsoluteTransform().point({ x, y });
      return [c.left + p.x, c.top + p.y];
    }, [x, y]);
  const trace = async (...feet) => {
    const pts = [];
    for (const [x, y] of feet) pts.push(await at2d(x, y));
    await page.mouse.move(...pts[0]);
    await page.mouse.down();
    for (let k = 1; k < pts.length; k++)
      for (let i = 1; i <= 8; i++) await page.mouse.move(pts[k - 1][0] + ((pts[k][0] - pts[k - 1][0]) * i) / 8, pts[k - 1][1] + ((pts[k][1] - pts[k - 1][1]) * i) / 8);
    await page.mouse.up();
    await page.waitForTimeout(500);
  };
  /** The field's lines as saved on the device (it saves shortly after a change). */
  const marks = () =>
    page.evaluate(async () => {
      const db = await new Promise((ok) => (indexedDB.open('keyval-store').onsuccess = (e) => ok(e.target.result)));
      const all = await new Promise((ok) => (db.transaction('keyval').objectStore('keyval').getAll().onsuccess = (e) => ok(e.target.result)));
      const found = [];
      const look = (v) => {
        if (!v || typeof v !== 'object') return;
        if (Array.isArray(v.marks) && Array.isArray(v.bunkers)) found.push(v);
        else Object.values(v).forEach(look);
      };
      all.forEach(look);
      return found.sort((a, b) => b.updatedAt - a.updatedAt)[0]?.marks ?? [];
    });
  const inches = (m) => (m?.heights ?? []).map((h) => Math.round(h * 12));
  /** The newest line once it's as expected (or as it is after 8 s). */
  const last = async (ok) => {
    for (let i = 0; ; i++) {
      const m = (await marks()).at(-1);
      if ((m && ok(m)) || i > 32) return m ?? { points: [] };
      await page.waitForTimeout(250);
    }
  };

  await page.getByText('Event fields').click();
  await tap('Try on a copy');
  await page.waitForTimeout(1200);
  await page.locator('.dm-btn:visible').last().click();
  await tap(/^\W*Plan\W*$/);
  await tap(/^\W*2D\W*$/);
  await page.waitForTimeout(700);

  await tap('Lane');
  await trace([14, 60], [110, 40]);
  check((await slider('Barrel').count()) === 1 && (await slider('Target').count()) === 1 && !(await slider('Bounce').count()), 'a new lane shows Barrel and Target sliders');
  await slider('Barrel').fill('24');
  await slider('Target').fill('66');
  let m = await last((x) => inches(x).join() === '24,66');
  check(inches(m).join() === '24,66' && m.hand.join() === '0,1', 'both heights are saved: ' + inches(m));
  await snap('lane-2d');
  await trace([110, 40], [104, 46]);
  m = await last((x) => Math.abs(x.points[2] - 104) < 2);
  check(Math.abs(m.points[2] - 104) < 2 && inches(m).join() === '24,66', 'dragging the target keeps the heights: ' + m.points + ' / ' + inches(m));
  await tap(/^\W*3D\W*$/);
  await page.waitForTimeout(1500);
  check((await slider('Barrel').inputValue()) === '24', '3D shows the same card and heights');
  await snap('lane-3d');
  await slider('Target').fill('12');
  m = await last((x) => inches(x)[1] === 12);
  check(inches(m).join() === '24,12', '3D slides it too: ' + inches(m));
  await snap('lane-3d-low');
  // A slide is many steps for the finger but one for Undo.
  const box = await slider('Target').boundingBox();
  await page.mouse.move(box.x + 12 + (box.width - 24) * (9 / 93), box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + 12 + (box.width - 24) * (0.1 + i * 0.05), box.y + box.height / 2);
  await page.mouse.up();
  const slid = inches(await last((x) => inches(x)[1] > 40))[1];
  await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
  const back = inches(await last((x) => inches(x)[1] < 40))[1];
  check(slid > 40 && back === 12, `one Undo takes back a whole slide (${slid} to ${back})`);

  await tap(/^\W*2D\W*$/);
  await tap('Bounce');
  await trace([14, 60], [60, 47], [100, 62]);
  check((await slider('Bounce').count()) === 1, 'a bounce shot has a Bounce slider too');
  await slider('Bounce').fill('20');
  m = await last((x) => inches(x)[1] === 20);
  check(m.layer === 'bounce' && inches(m)[1] === 20, 'the bounce height is saved: ' + inches(m));
  await snap('bounce-2d');
  await tap(/^\W*3D\W*$/);
  await page.waitForTimeout(1200);
  await snap('bounce-3d');
  await page.locator('.mark-set').click();
  await page.waitForTimeout(400);
  check(!(await page.locator('.mark-heights').count()), 'Set puts the sliders away');
  await ctx.close();
}
await Promise.all(['iPad Pro 11 landscape', 'iPhone 14', 'iPhone 14 landscape'].map((d) => run(d).catch((e) => (failures++, console.log('FAIL: ' + d + ': ' + e.message)))));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
