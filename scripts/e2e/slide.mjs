// Sliding in Play (Dec 24), on the built app (run after `npm run build:field`):
//   node scripts/e2e/slide.mjs [folder for screenshots]
// With a real touch on the stick: walks, flicks each way, and checks that you slide, stay crouched, and that steering, a
// tap, and pushing off from a stop never slide you.
// NOTE: this is the older Play, which has had no button since v3.39 (Dec 25), so this can't get in anymore. The game that replaced
// it has its own checks in scripts/e2e/play. This goes when the older Play does.
import { chromium, devices, fieldDist, serveDist } from './serve.mjs';

const shots = process.argv[2];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist(undefined, { dir: fieldDist });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const device of ['iPhone 13 landscape', 'iPad Pro 11 landscape']) {
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => check(false, `${device} page error: ${e.message}`));
  await page.goto(server.url);
  await page.getByRole('button', { name: 'Walk', exact: true }).click();
  await page.waitForSelector('.sandbox .dm-btn');
  await page.click('.sandbox .dm-btn');
  await page.locator('.dm-bubble', { hasText: 'Play' }).click();
  await page.waitForSelector('.view3d.playing .nipple-zone > *', { state: 'attached' });
  await page.locator('.fc-zone.z-play').getByRole('button', { name: 'Fold into a chip' }).click();
  const box = await page.locator('.stick').boundingBox();
  const R = box.width / 2;
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y, t) =>
    cdp.send('Input.dispatchTouchEvent', { type, timestamp: t, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + R + x * R, y: box.y + R + y * R, id: 1 }] });
  /** Moves the thumb from a to b in `ms`. Sent all at once with those times on them, so a slow computer doesn't stretch it. */
  const swipe = (a, b, ms) => {
    const t0 = Date.now() / 1000;
    const steps = Array.from({ length: Math.floor(ms / 8) + 1 }, (_, i) => i * 8);
    return Promise.all(steps.map((t) => touch('touchMove', a[0] + ((b[0] - a[0]) * t) / ms, a[1] + ((b[1] - a[1]) * t) / ms, t0 + t / 1000)));
  };
  const pose = async () => (await page.locator('.stick-label').textContent()).split(' ·')[0];
  const stand = async () => {
    await touch('touchEnd').catch(() => {}); // already up
    await page.waitForTimeout(900);
    // A slow computer can stretch a tap into a hold, so it gets a few tries.
    for (let i = 0; i < 5 && (await pose()) !== 'Standing'; i++) {
      await Promise.all([touch('touchStart', 0, 0), touch('touchEnd')]);
      await page.waitForTimeout(900);
    }
    check((await pose()) === 'Standing', `${device}: a tap on the stick stands you back up`);
  };
  for (const [name, d] of [['right', [1, 0]], ['left', [-1, 0]], ['up', [0, -1]], ['down', [0, 1]]]) {
    // A walk: a third of the way out, no sprint. A bunker in the way stops you, so it tries walking other ways too.
    for (const w of [[0, -0.35], [0.35, 0], [0, 0.35]]) {
      await touch('touchStart', 0, 0);
      await touch('touchMove', ...w);
      await page.waitForTimeout(700);
      check((await pose()) === 'Standing', `${device}: walking, on your feet`);
      await swipe(w, [w[0] + d[0], w[1] + d[1]], 56);
      if (await page.waitForFunction(() => /^Crouched/.test(document.querySelector('.stick-label').textContent), null, { timeout: 1500 }).then(() => true, () => false)) break;
      await touch('touchEnd');
      await page.waitForTimeout(300);
    }
    check((await pose()) === 'Crouched', `${device}: a flick ${name} at a walk slides`);
    if (shots && name === 'right') await page.screenshot({ path: `${shots}/${device.split(' ')[0]}-slide.jpg`, type: 'jpeg', quality: 85 });
    await page.waitForTimeout(1200);
    check((await pose()) === 'Crouched', `${device}: still low afterward, with the thumb still pushing`);
    await stand();
  }
  await touch('touchStart', 0, 0);
  await swipe([0, 0], [0, -1], 56);
  check((await pose()) !== 'Crouched', `${device}: pushing off fast keeps you on your feet`);
  await page.waitForTimeout(500);
  await swipe([0, -1], [1, 0], 220);
  await page.waitForTimeout(200);
  check(/Sprinting|Standing/.test(await pose()), `${device}: steering hard keeps you on your feet (${await pose()})`);
  await touch('touchEnd');
  await ctx.close();
}
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
