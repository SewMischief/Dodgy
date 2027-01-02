// App settings › Controls beyond inverting (invert.mjs has that), on the built app (run after `npm run build`, and `npm run build:field` for --field):
//   node scripts/e2e/controlspage.mjs [--field] [--device="iPhone 15"] [--shots=/some/folder]
// Your own viewing heights move the walk as you set them and are where the height stick stops; look speed turns more or less for
// the same drag; the sticks go to the right with nothing under them; all of it is kept after a reload, and Reset puts it back.
import { chromium, devices, fieldDist, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const device = arg('device', 'iPhone 15');
const shots = arg('shots');
const field = process.argv.includes('--field');
let failures = 0;
const ok = (v, m) => {
  console.log(`${v ? 'PASS' : 'FAIL'}: ${field ? 'Field Day, ' : ''}${device}: ${m}`);
  if (!v) failures++;
};
const server = await serveDist(undefined, field ? { dir: fieldDist } : {});
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
page.on('pageerror', (e) => ok(false, 'page error: ' + e.message));
const shot = (n) => shots && page.screenshot({ path: `${shots}/${field ? 'field-' : ''}${device.replace(/\W+/g, '-')}-${n}.png` });

const walk = async () => {
  if (!field) {
    await page.waitForSelector('.app-shell');
    await page.evaluate(() => {
      localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'shelf' }));
      sessionStorage.setItem('dodgy:open', '1');
    });
    await page.reload();
  }
  await page.locator(':is(.fh-hero, .field-start)').getByText('Walk', { exact: true }).click();
  await page.locator('.fm-dim').click();
  await page.waitForSelector('.nipple-zone .front', { state: 'attached' });
  await page.waitForTimeout(1500);
};
const logo = async () => {
  await page.locator('.dm-btn:visible').first().click();
  await page.waitForTimeout(400);
};
const controls = async () => {
  if (!(await page.locator('.fm-sheet').count())) await logo();
  if (!(await page.locator('.dm-more').count())) await page.getByRole('button', { name: 'App settings' }).click();
  await page.locator('.dm-more .fm-li', { hasText: 'Controls' }).click();
  await page.locator('.ct-reset').waitFor();
};
const eye = async () => Number(await page.locator('.hstick-knob').getAttribute('aria-valuenow'));
const says = (name) => page.locator('.ct-part .dm-row', { hasText: name }).locator('b').innerText();
const near = (a, b) => Math.abs(a - b) < 0.06;
const cdp = await ctx.newCDPSession(page);
const { width, height } = page.viewportSize();
/** Which way you face after a drag, read off the picture: the same drag at another speed has to match a longer or shorter one. */
const look = async (dx) => {
  const go = async (d) => {
    const at = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: height * 0.42 }] });
    await at('touchStart', width / 2);
    for (let i = 1; i <= 5; i++) await at('touchMove', width / 2 + (d * i) / 5);
    await at('touchEnd');
    await page.waitForTimeout(400);
  };
  await go(dx);
  const pic = await page.locator('.view3d-canvas').screenshot();
  await go(-dx);
  return pic.toString('base64');
};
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
  }, [a, b]);
/** Controls on the field that lie over each other. */
const overlaps = () =>
  page.evaluate(() => {
    const names = ['.stick', '.hstick', '.fm-dim', '.undo-circles', '.dm-btn', '.minimap', '.zoom-badge'];
    const r = names.map((n) => [n, document.querySelector(n)?.getBoundingClientRect()]).filter(([, b]) => b?.width);
    const hit = [];
    for (const [i, [n, a]] of r.entries()) {
      if (a.left < 0 || a.right > innerWidth || a.top < 0 || a.bottom > innerHeight) hit.push(n + ' off screen');
      for (const [m, b] of r.slice(i + 1)) if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hit.push(n + ' on ' + m);
    }
    return hit;
  });
const stickSide = () => page.evaluate(() => (document.querySelector('.stick').getBoundingClientRect().left > innerWidth / 2 - 85 ? 'right' : 'left'));

await page.goto(server.url);
await walk();
const slowWant = await look(62);
const fastWant = await look(155);

await controls();
const was = { Stand: await says('Stand'), Kneel: await says('Kneel') };
ok(was.Stand === `5'7"` && was.Kneel === `3'7"` && (await page.locator('.ct-reset').isDisabled()), `starts from your height: Stand ${was.Stand}, Kneel ${was.Kneel}, nothing to reset`);
for (let i = 0; i < 5; i++) await page.getByLabel('Kneel lower').click();
await page.waitForTimeout(300);
ok((await says('Kneel')) === `3'2"` && near(await eye(), 38 / 12), `Kneel down 5 inches: says ${await says('Kneel')}, and the walk went to ${await eye()} ft`);
for (let i = 0; i < 3; i++) await page.getByLabel('Stand higher').click();
await page.waitForTimeout(300);
ok(near(await eye(), 70 / 12), `Stand up 3 inches: the walk went to ${await eye()} ft`);
await page.locator('.ct-part').first().scrollIntoViewIfNeeded();
await shot('controls-top');
await page.getByRole('button', { name: 'Slow' }).click();
await page.locator('.ct-reset').scrollIntoViewIfNeeded();
await shot('controls-bottom');
await logo();
await page.locator('.hstick-arrow.down').click();
await page.waitForTimeout(400);
await page.locator('.hstick-arrow.down').click();
await page.waitForTimeout(700);
ok(near(await eye(), 38 / 12) && (await page.locator('.hstick-knob > span').innerText()) === 'Kneel', `the height stick stops at your own Kneel, ${await eye()} ft`);
await page.locator('.hstick-arrow.up').click();
await page.waitForTimeout(400);
await page.locator('.hstick-arrow.up').click();
await page.waitForTimeout(1200);

// Back to the height the pictures were taken from, keeping the speed.
await controls();
for (let i = 0; i < 3; i++) await page.getByLabel('Stand lower').click();
await logo();
await page.waitForTimeout(800);
const gap = await diff(slowWant, fastWant);
const slow = await diff(await look(100), slowWant);
await controls();
await page.getByRole('button', { name: 'Fast' }).click();
await logo();
const fast = await diff(await look(100), fastWant);
ok(slow < gap / 4 && fast < gap / 4, `Slow and Fast turn .62 and 1.55 times as far (${slow.toFixed(1)} and ${fast.toFixed(1)} off, against ${gap.toFixed(1)})`);

ok((await stickSide()) === 'left' && !(await overlaps()).length, `sticks on the left: ${(await overlaps()).join(', ') || 'nothing overlaps'}`);
await controls();
await page.getByLabel('Sticks on the right').check();
await logo();
ok((await stickSide()) === 'right' && !(await overlaps()).length, `sticks on the right: ${(await overlaps()).join(', ') || 'nothing overlaps'}`);
await shot('right');
// With the minimap on too, after the reload.
await page.evaluate(() => localStorage.setItem('dodgy.minimapOn.v2', '1'));

await page.waitForTimeout(800);
await page.reload();
// Dodgy comes back to the walk or to Home, and Field Day to the layout from above.
await page.locator('.stick, .fm-dim, .fh-hero, .field-start').first().waitFor();
if (await page.locator(':is(.fh-hero, .field-start)').count()) await walk();
else if (!(await page.locator('.stick').count())) await page.locator('.fm-dim').click();
await page.locator('.stick').waitFor();
await page.waitForTimeout(1500);
ok((await page.locator('.minimap').isVisible()) && !(await overlaps()).length, `sticks on the right with the minimap: ${(await overlaps()).join(', ') || 'nothing overlaps'}`);
await shot('right-minimap');
// Pinch to zoom in: the badge that takes you back to 1× has to be clear too.
const pinch = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [-d, d].map((x, id) => ({ x: width / 2 + x, y: height * 0.35, id })) });
await pinch('touchStart', 30);
for (let i = 1; i <= 6; i++) await pinch('touchMove', 30 + i * 10);
await pinch('touchEnd');
await page.locator('.zoom-badge').waitFor();
await page.waitForTimeout(600);
ok(!(await overlaps()).length, `zoomed in, "${await page.locator('.zoom-badge').innerText()}": ${(await overlaps()).join(', ') || 'nothing overlaps'}`);
await shot('right-zoom');
await page.locator('.zoom-badge').click();
await page.locator('.zoom-badge').waitFor({ state: 'detached' });
// Overhead View fits the field beside the sticks (sideways) or above them (upright).
const overhead = async () => {
  await logo();
  await page.locator('.fm-sheet').getByText('Overhead View', { exact: true }).click();
  if (await page.locator('.fm-sheet').count()) await logo();
  await page.waitForTimeout(2500);
};
await overhead();
ok(!(await overlaps()).length, `Overhead View: ${(await overlaps()).join(', ') || 'nothing overlaps'}`);
await shot('right-above');
await overhead();
await controls();
const kept = [await says('Kneel'), await page.locator('.ct-speeds .on').innerText(), await page.getByLabel('Sticks on the right').isChecked(), await stickSide()].join(', ');
ok(kept === `3'2", Fast, true, right`, `after a reload: ${kept}`);
await page.locator('.ct-reset').click();
await page.waitForTimeout(300);
const reset = [await says('Stand'), await says('Kneel'), await page.locator('.ct-speeds .on').innerText(), await page.getByLabel('Sticks on the right').isChecked(), await stickSide()].join(', ');
ok(reset === `5'7", 3'7", Medium, false, left` && (await page.locator('.ct-reset').isDisabled()), `Reset controls: ${reset}`);

await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
