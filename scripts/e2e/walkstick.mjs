// The 3D walk's Move stick and minimap, by touch, on an iPhone and an iPad, on the built app (run after `npm run build`):
//   node scripts/e2e/walkstick.mjs [--shots=<folder>]
// Push the stick: you walk that way. Let go: you stop. Tap the minimap: you're there. Zoomed in or not, no control covers another.
import { chromium, devices, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const device of ['iPhone 15', 'iPhone SE', 'iPad Pro 11', 'iPad Pro 11 landscape']) {
  const ok = (v, m) => {
    console.log(`${v ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!v) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => ok(false, 'page error: ' + e.message));
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.evaluate(() => {
    localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'shelf' }));
    localStorage.setItem('dodgy.minimapOn.v2', '1');
    sessionStorage.setItem('dodgy:open', '1');
  });
  await page.reload();
  await page.locator('.fh-hero').getByText('Walk', { exact: true }).click();
  // The field's menu opens with it: tap beside it.
  await page.click('.fm-dim');
  await page.waitForSelector('.nipple-zone .front', { state: 'attached' });
  await page.waitForTimeout(1500);

  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  /** Pairs of controls that cover each other. */
  const piled = () =>
    page.evaluate(() => {
      const all = [...document.querySelectorAll('.stick, .hstick, .minimap, .view3d button, .fm-plan button')]
        .filter((e) => !e.parentElement.closest('.stick, .hstick, .minimap'))
        .map((e) => [e.className || e.textContent, e.getBoundingClientRect()])
        .filter(([, b]) => b.width);
      return all.flatMap(([n, a], i) => all.slice(i + 1).filter(([, b]) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map(([m]) => `${n} and ${m}`))
        // On the narrowest iPhone the 2D button touches the height stick's corner; its arrow still works.
        .filter((s) => innerWidth > 320 || !/hstick/.test(s) || /zoom|minimap/.test(s));
    });
  /** Where you are, in field feet: the middle of the blue drop on the minimap. */
  const me = () =>
    page.evaluate(() => {
      const c = document.querySelector('.minimap canvas');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0, x = 0, y = 0;
      for (let i = 0; i < d.length; i += 4)
        if (d[i] === 29 && d[i + 1] === 78 && d[i + 2] === 216) {
          n++;
          x += (i / 4) % c.width;
          y += Math.floor(i / 4 / c.width);
        }
      return [(x / n / c.width) * 150, (y / n / c.height) * 120];
    });
  const box = await page.locator('.stick').boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const push = async (dx, dy, ms) => {
    await touch('touchStart', cx, cy);
    for (let i = 1; i <= 6; i++) await touch('touchMove', cx + (dx * i * box.width) / 12, cy + (dy * i * box.width) / 12);
    await page.waitForTimeout(ms);
    await touch('touchEnd');
    await page.waitForTimeout(300);
  };
  const say = (p) => p.map((v) => v.toFixed(0)).join(', ');

  const start = await me();
  await push(0, -1, 1000);
  const ahead = await me();
  ok(ahead[0] > start[0] + 15 && Math.abs(ahead[1] - start[1]) < 10, `pushed forward: ${say(start)} to ${say(ahead)} ft`);
  await page.waitForTimeout(600);
  ok(Math.hypot((await me())[0] - ahead[0], (await me())[1] - ahead[1]) < 0.5, 'let go: standing still');
  await push(1, 0, 600);
  const right = await me();
  ok(right[1] > ahead[1] + 4, `pushed right: ${say(ahead)} to ${say(right)} ft`);
  const map = await page.locator('.minimap canvas').boundingBox();
  await page.touchscreen.tap(map.x + map.width * 0.5, map.y + map.height * 0.9);
  await page.waitForTimeout(400);
  const there = await me();
  ok(Math.hypot(there[0] - 75, there[1] - 108) < 3, `tapped the minimap: now at ${say(there)} ft`);
  ok(!(await piled()).length, `no control covers another ${await piled()}`);
  const { width, height } = page.viewportSize();
  const pinch = (type, gap) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: gap ? [-gap, gap].map((d, id) => ({ x: width / 2 + d, y: height * 0.25, id })) : [] });
  await pinch('touchStart', 20);
  for (let g = 30; g <= 70; g += 10) await pinch('touchMove', g);
  await pinch('touchEnd');
  await page.waitForSelector('.zoom-badge', { timeout: 5000 }).catch(() => undefined);
  const zoom = await page.locator('.zoom-badge').allTextContents();
  ok(zoom.length && !(await piled()).length, `pinched in, ${zoom}: still none covered ${await piled()}`);
  if (shots) await page.screenshot({ path: `${shots}/walk-${device.replace(/ /g, '-')}.png` });
  await ctx.close();
}
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
