// App settings › Controls (Goldy, Dec 27), on the built app (run after `npm run build`, and `npm run build:field` for --field):
//   node scripts/e2e/invert.mjs [--field] [--device="iPhone 15"] [--shots=/some/folder]
// Each checkbox starts off and flips only its own control: looking (by finger, or by mouse on a computer) and both sticks in the 3D walk.
// Looking is compared by picture: inverted, a drag one way has to show what the opposite drag showed before.
import { chromium, devices, fieldDist, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const device = arg('device', 'iPhone 15');
const shots = arg('shots');
const field = process.argv.includes('--field');
const mouse = device === 'mouse';
let failures = 0;
const ok = (v, m) => {
  console.log(`${v ? 'PASS' : 'FAIL'}: ${field ? 'Field Day, ' : ''}${device}: ${m}`);
  if (!v) failures++;
};
const server = await serveDist(undefined, field ? { dir: fieldDist } : {});
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...(mouse ? { viewport: { width: 1000, height: 700 } } : devices[device]), deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
page.on('pageerror', (e) => ok(false, 'page error: ' + e.message));
await page.goto(server.url);
if (!field) {
  await page.waitForSelector('.app-shell');
  await page.evaluate(() => {
    localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'shelf' }));
    sessionStorage.setItem('dodgy:open', '1');
  });
  await page.reload();
}
await page.evaluate(() => localStorage.setItem('dodgy.minimapOn.v2', '1'));
await page.locator('.fh-hero').getByText('Walk', { exact: true }).click();
await page.locator('.fm-dim').click();
await page.waitForSelector('.nipple-zone .front', { state: 'attached' });
await page.waitForTimeout(2500);

const boxes = page.locator('.dm-inverts input');
/** Leaves only these switched on, through the menu. */
const invert = async (...names) => {
  await page.locator('.dm-btn:visible').first().click();
  if (!(await page.locator('.dm-more').count())) await page.getByRole('button', { name: 'App settings' }).click();
  await page.locator('.dm-controls').click();
  for (const row of await page.locator('.dm-inverts label').all()) await row.locator('input').setChecked(names.includes((await row.innerText()).trim()));
  if (shots) {
    await page.locator('.dm-inverts').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${shots}/${field ? 'field-' : ''}${device.replace(/\W+/g, '-')}-${names.length}.png` });
  }
  await page.locator('.dm-btn:visible').first().click();
  await page.waitForTimeout(400);
};

const cdp = await ctx.newCDPSession(page);
const down = (x, y) => (mouse ? page.mouse.move(x, y).then(() => page.mouse.down()) : cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }));
const move = (x, y) => (mouse ? page.mouse.move(x, y) : cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }));
const up = () => (mouse ? page.mouse.up() : cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }));
const drag = async (x, y, dx, dy, hold = 0) => {
  await down(x, y);
  for (let i = 1; i <= 5; i++) await move(x + (dx * i) / 5, y + (dy * i) / 5);
  await page.waitForTimeout(hold);
  await up();
  await page.waitForTimeout(500);
};
const { width, height } = page.viewportSize();
/** What the view looks like after a drag. Then it's dragged back, so the next one starts the same. */
const looked = async (dx, dy) => {
  await drag(width / 2, height * 0.42, dx, dy);
  const pic = await page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return null;
  }).then(() => page.locator('.view3d-canvas').screenshot());
  await drag(width / 2, height * 0.42, -dx, -dy);
  return pic;
};
/** How different two pictures are, 0 to 255. */
const diff = (a, b) =>
  page.evaluate(async ([a, b]) => {
    const px = async (s) => {
      const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob());
      const c = new OffscreenCanvas(160, 160).getContext('2d');
      c.drawImage(i, 0, 0, 160, 160);
      return c.getImageData(0, 0, 160, 160).data;
    };
    const [p, q] = [await px(a), await px(b)];
    return p.reduce((s, v, i) => s + Math.abs(v - q[i]), 0) / p.length;
  }, [a.toString('base64'), b.toString('base64')]);
/** Where you are, in field feet: the middle of the blue drop on the minimap. */
const me = () =>
  page.evaluate(() => {
    const c = document.querySelector('.minimap canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0, x = 0, y = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] === 29 && d[i + 1] === 78 && d[i + 2] === 216) (n++, (x += (i / 4) % c.width), (y += Math.floor(i / 4 / c.width)));
    return [(x / n / c.width) * 150, (y / n / c.height) * 120];
  });
const mid = async (sel) => {
  const b = await page.locator(sel).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
/** How far a push of the Move stick takes you, in feet. */
const walked = async (dx, dy) => {
  const a = await me();
  await drag(...(await mid('.stick')), dx * 80, dy * 80, 350);
  const b = await me();
  return [b[0] - a[0], b[1] - a[1]];
};
const eye = async () => Number(await page.locator('.hstick-knob').getAttribute('aria-valuenow'));
/** Pushes the height knob up from standing, then back to where it was: how far it took you, and what the knob said. */
const climbed = async (dy) => {
  const [x, y] = await mid('.hstick-knob');
  const a = await eye();
  await down(x, y);
  await move(x, y + dy);
  await page.waitForTimeout(400);
  const says = (await page.locator('.hstick-knob > span').innerText()).trim();
  await up();
  await page.waitForTimeout(500);
  return [(await eye()) - a, says];
};

await page.locator('.dm-btn:visible').first().click();
await page.getByRole('button', { name: 'App settings' }).click();
await page.locator('.dm-controls').click();
ok((await boxes.count()) === 5 && !(await page.locator('.dm-inverts input:checked').count()), 'five checkboxes, all off');
await page.locator('.dm-btn:visible').first().click();
await page.waitForTimeout(400);

const D = 70;
const was = { up: await looked(0, -D), down: await looked(0, D), left: await looked(-D, 0), right: await looked(D, 0) };
/** a looks like b, and not like c. */
const same = async (a, b, c, m) => {
  const [near, far] = [await diff(a, b), await diff(a, c)];
  ok(far > 3 && near < far / 4, `${m} (${near.toFixed(1)} off, against ${far.toFixed(1)})`);
};
await invert('Look up and down');
await same(await looked(0, D), was.up, was.down, 'Look up and down: dragging down shows what dragging up did');
await same(await looked(D, 0), was.right, was.left, 'Look up and down: left and right stay as they were');
await invert('Look left and right');
await same(await looked(D, 0), was.left, was.right, 'Look left and right: dragging right shows what dragging left did');
await same(await looked(0, D), was.down, was.up, 'Look left and right: up and down stay as they were');

await invert();
const fwd = await walked(0, -1);
const back = await walked(0, 1);
const right = await walked(1, 0);
const left = await walked(-1, 0);
ok(fwd[0] > 2 && back[0] < -2 && right[1] > 1 && left[1] < -1, `not inverted: forward ${fwd[0].toFixed(0)}, back ${back[0].toFixed(0)}, right ${right[1].toFixed(0)}, left ${left[1].toFixed(0)} ft`);
await invert('Move ahead and back');
const f2 = await walked(0, 1);
const r2 = await walked(1, 0);
ok(f2[0] > 2 && r2[1] > 1, `Move ahead and back: pulling back goes ahead ${f2[0].toFixed(0)} ft, and right is still right ${r2[1].toFixed(0)} ft`);
await invert('Move left and right');
const l3 = await walked(1, 0);
const b3 = await walked(0, 1);
ok(l3[1] < -1 && b3[0] < -2, `Move left and right: pushing right goes left ${l3[1].toFixed(0)} ft, and back is still back ${b3[0].toFixed(0)} ft`);

await invert();
// The minimap, on only for this check, covers the height stick on an upright phone.
await page.addStyleTag({ content: '.minimap { display: none; }' });
const [h1, s1] = await climbed(-40);
ok(h1 > 0.3 && s1 === 'rising', `not inverted: pushing the height stick up rises ${h1.toFixed(1)} ft and says "${s1}"`);
await invert('Height stick');
const [h2, s2] = await climbed(-40);
ok(h2 < -0.3 && s2 === 'lowering', `Height stick: pushing it up sinks ${h2.toFixed(1)} ft and says "${s2}"`);

// Play's Settings has the two for looking. It's a page of its own, so its change has to reach the walk that's still open under it.
await invert();
await page.evaluate((k) => {
  const f = document.body.appendChild(document.createElement('iframe'));
  f.contentWindow.localStorage.setItem(k, '{"lookY":true}');
  f.remove();
}, (field ? 'dodgy-field:' : '') + 'dodgy:invert');
await page.waitForTimeout(300);
await same(await looked(0, D), was.up, was.down, 'switched in Play: the walk has it too');

await invert('Look up and down', 'Height stick');
// Field Day and Dodgy sit at the same address but keep their own: what the other one has switched on must not show up here.
await page.evaluate((k) => {
  const f = document.body.appendChild(document.createElement('iframe'));
  f.contentWindow.localStorage.setItem(k, '{"lookX":true}');
  f.remove();
}, field ? 'dodgy:invert' : 'dodgy-field:dodgy:invert');
await page.reload();
await page.locator('.dm-btn:visible').first().waitFor();
await page.waitForTimeout(1500);
if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
await page.getByRole('button', { name: 'App settings' }).click();
await page.locator('.dm-controls').click();
const kept = (await page.locator('.dm-inverts label:has(input:checked)').allInnerTexts()).map((t) => t.trim()).join(', ');
ok(kept === 'Look up and down, Height stick', `after a reload, on screen: ${kept || 'none'}`);

await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
