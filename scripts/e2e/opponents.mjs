// Play against opponents (Dec 24), on the built app (run after `npm run build:field`):
//   node scripts/e2e/opponents.mjs [folder for screenshots] [--device="iPad Pro 11 landscape"]
// Starts a round against 5 on an iPhone and an iPad, turns away from them, and checks that an arrow points at the shots.
// NOTE: this is the older Play, which has had no button since v3.39 (Dec 25), so this can't get in anymore. The game that replaced
// it has its own checks in scripts/e2e/play. This goes when the older Play does.
import { chromium, devices, fieldDist, serveDist } from './serve.mjs';

const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith('--device='))?.split('=')[1];
const shots = args.find((a) => !a.startsWith('--'));
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist(undefined, { dir: fieldDist });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function run(device) {
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => check(false, `${device} page error: ${e.message}`));
  await page.goto(server.url);
  await page.getByRole('button', { name: 'Walk', exact: true }).click();
  await page.waitForSelector('.sandbox .dm-btn');
  await page.click('.sandbox .dm-btn');
  await page.locator('.dm-bubble', { hasText: 'Play' }).click();
  await page.waitForSelector('.view3d.playing');
  await page.locator('.pc-opp').getByRole('button', { name: '5', exact: true }).click();
  // Turning away: drag across the field, so the shooters end up off screen.
  const turnAway = async () => {
    const { width, height } = page.viewportSize();
    for (let i = 0; i < 3; i++) {
      await page.mouse.move(width * 0.65, height * 0.3); // clear of the Crouch button
      await page.mouse.down();
      await page.mouse.move(width * 0.2, height * 0.3, { steps: 4 });
      await page.mouse.up();
    }
  };
  // Watches the arrows from the start of the round, because the shot that shows one can also end the round.
  const watch = () => page.evaluate(() => {
    clearInterval(window.watching);
    window.arrowSeen = false;
    window.watching = setInterval(() => {
      if ([...document.querySelectorAll('.threats svg')].some((e) => Number(e.style.opacity) > 0.4)) window.arrowSeen = true;
    }, 30);
  });
  const arrow = (ms) => page.waitForFunction(() => window.arrowSeen, null, { timeout: ms, polling: 50 }).then(() => true, () => false);
  let seen = false;
  // They shoot when they can see you, so it gets three tries.
  for (let i = 0; i < 3 && !seen; i++) {
    if (i) await page.locator('.fc-chip', { hasText: 'Play' }).click().catch(() => {});
    const end = page.getByRole('button', { name: 'End round' });
    if (await end.count()) await end.click();
    await page.locator('.pc-opp .opp-btn, .play-note .pc-go').first().click();
    await page.waitForSelector('.threats', { state: 'attached' });
    if (i === 0) check((await page.locator('.threats svg').count()) === 5, `${device}: one arrow for each of 5 opponents`);
    await page.locator('.fc-zone.z-play').getByRole('button', { name: 'Fold into a chip' }).click();
    await watch();
    await turnAway();
    // Out into the open, back toward them: a different way each round, in case a bunker is in front.
    for (const k of [['d', 's'], ['a', 's'], ['s', 'd']][i]) {
      if (seen) break;
      await page.keyboard.down(k);
      seen = await arrow(3000);
      if (seen && shots) await page.screenshot({ path: `${shots}/${device.split(' ')[0]}-arrow.jpg`, type: 'jpeg', quality: 85 });
      await page.keyboard.up(k);
    }
    seen ||= await arrow(12000);
  }
  check(seen, `${device}: an arrow shows for shots from off screen`);
  // Paint: shots come out of the hopper, and a pod goes back in.
  const hopper = async () => Number(await page.locator('.hopper').textContent());
  // An iPhone only shows how many: they pour in by themselves once a whole pod fits, which is too much shooting to wait for here.
  const phone = device.startsWith('iPhone');
  const pods = phone ? page.locator('.hopper-pods') : page.locator('.shoot-ring [aria-label="Load a pod"]').locator('visible=true');
  check((await hopper()) === 200 && (await pods.textContent()) === '4 pods', `${device}: a round starts with 200 and 4 pods`);
  await page.locator('.shoot-btn').dispatchEvent('pointerdown', { pointerId: 7 });
  await page.waitForFunction(() => Number(document.querySelector('.hopper').textContent) < 188, null, { timeout: 60000 });
  await page.locator('.shoot-btn').dispatchEvent('pointerup', { pointerId: 7 });
  check((await hopper()) < 188, `${device}: shooting uses paint`);
  if (phone) return ctx.close();
  await pods.click();
  check((await pods.textContent()) === 'Filling', `${device}: tapping the pods pours one in`);
  await page.waitForFunction(() => document.querySelector('.hopper').textContent === '200', null, { timeout: 60000 });
  check((await pods.textContent()) === '3 pods', `${device}: back to 200, with 3 pods left`);
  await ctx.close();
}
// One at a time: a round needs all the drawing speed a computer without a graphics card has.
for (const d of only ? [only] : ['iPhone 13 landscape', 'iPad Pro 11 landscape']) await run(d);
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
