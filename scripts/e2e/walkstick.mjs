// The 3D walk's Move stick and minimap, by touch, on an iPhone and an iPad, on the built app (run after `npm run build`):
//   node scripts/e2e/walkstick.mjs
// Push the stick: you walk that way. Let go: you stop. Tap the minimap: you're there. The map covers none of the controls.
import { chromium, devices, serveDist } from './serve.mjs';

let failures = 0;
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const device of ['iPhone 15', 'iPhone SE', 'iPad Pro 11 landscape']) {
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

  const covered = await page.evaluate(() => {
    const box = (e) => e.getBoundingClientRect();
    const map = box(document.querySelector('.minimap'));
    return [...document.querySelectorAll('.stick, .hstick, button')]
      .filter((e) => !e.closest('.minimap') && box(e).width)
      .filter((e) => { const b = box(e); return b.left < map.right && map.left < b.right && b.top < map.bottom && map.top < b.bottom; })
      .map((e) => e.className || e.textContent);
  });
  ok(!covered.length, `the minimap is clear of the controls ${covered}`);

  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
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
  await ctx.close();
}
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
