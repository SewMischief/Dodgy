// Leaning in Play (Dec 22), on the built app (run after `npm run build:field`):
//   node scripts/e2e/lean.mjs [folder for screenshots]
// Crouches with the button, then leans left and right, standing, crouched, and through the player's eyes, on an iPhone and an iPad, with no page errors.
import { chromium, devices, fieldDist, serveDist } from './serve.mjs';

const shots = process.argv[2];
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
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => check(false, `${device} page error: ${e.message}`));
  const shot = async (n) => {
    // Long enough for the lean to finish and the view to settle on a slow machine.
    await page.waitForTimeout(2000);
    if (shots) await page.screenshot({ path: `${shots}/${device.split(' ')[0]}-${n}.jpg`, type: 'jpeg', quality: 85 });
  };
  const lean = (side) => page.getByRole('button', { name: `Lean ${side}` }).dispatchEvent('click');
  const fold = () => page.locator('.fc-zone.z-play').getByRole('button', { name: 'Fold into a chip' }).click();
  await page.goto(server.url);
  await page.getByRole('button', { name: 'Walk', exact: true }).click();
  await page.waitForSelector('.dm-btn');
  await page.click('.dm-btn');
  await page.locator('.dm-bubble', { hasText: 'Play' }).click();
  await page.waitForSelector('.view3d.playing');
  check((await page.locator('.pc-s.on').first().innerText()) === 'Eyes', `${device}: Play opens through your eyes`);
  await page.getByRole('button', { name: 'Behind', exact: true }).click();
  // Fold the Play card away, and step out from behind the start bunker.
  await fold();
  await page.keyboard.down('w');
  await page.waitForTimeout(1500);
  await page.keyboard.up('w');
  await shot('straight');
  // The Crouch button by Shoot ducks you, then says Stand and gets you back up.
  const crouch = (name) => page.locator(`.crouch-arcs [aria-label="${name}"]`).locator('visible=true');
  await crouch('Crouch').click();
  check((await crouch('Stand').count()) === 1, `${device}: Crouch ducks, and offers Stand`);
  await crouch('Stand').click();
  check((await crouch('Crouch').count()) === 1, `${device}: Stand gets back up`);
  for (const pose of ['stand', 'crouch', 'eyes']) {
    if (pose === 'crouch') await page.locator('.stick').click();
    if (pose === 'eyes') {
      await page.locator('.fc-chip', { hasText: 'Play' }).click();
      await page.getByRole('button', { name: 'Eyes', exact: true }).click();
      await fold();
    }
    for (const side of ['left', 'right']) {
      await lean(side);
      check((await page.locator('.lean-arc[aria-label^="Lean"].on').getAttribute('aria-label')) === `Lean ${side}`, `${device}: leans ${side}, ${pose}`);
      await shot(`${pose}-${side}`);
      await lean(side);
    }
  }
  await ctx.close();
}
await Promise.all(['iPhone 13 landscape', 'iPad Pro 11 landscape'].map(run));
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
