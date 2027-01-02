// Opps' fog and lit safe ground in the 3D walk (Goldy, Dec 29), on the built app (run after `npm run build`):
//   node scripts/e2e/oppfog.mjs [folder for screenshots]
// On an iPad and an iPhone: adds an opp where you stand, picks each look from the Opps card, crouches, looks from above,
// reloads, and checks that nothing draws while you hold still. Field Day hides Opps (Goldy, Jan 2; fieldhides.mjs).
import { chromium, devices, in3D, serveDist } from './serve.mjs';

const shots = process.argv[2];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function run(device) {
  const app = device;
  const server = await serveDist();
  const page = await (await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' })).newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => /THREE|shader|WebGL.*error/i.test(m.text()) && m.type() === 'error' && errors.push(m.text()));
  // Counts what's drawn in 3D.
  await page.addInitScript(() => {
    window.__draws = 0;
    const put = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (...a) {
      window.__draws++;
      return put.apply(this, a);
    };
  });
  await page.goto(server.url);
  await page.evaluate(() => {
    localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } }));
    sessionStorage.setItem('dodgy:open', '1');
    localStorage.setItem('dodgy:opps:worldcup-2026', JSON.stringify([56, 60, 64].map((y, i) => ({ id: 'o' + i, x: 146, y, dir: 180, width: 120, pose: 'standing', on: true, color: '#ffd84a' }))));
  });
  const walk = async () => {
    await page.reload();
    await in3D(page);
    await page.waitForSelector('.view3d .hstick');
    await page.waitForTimeout(2500);
  };
  const card = async () => {
    await page.locator('.dm-btn:visible').first().click();
    // Options may already be the open fold.
    const options = page.locator('.fm-fold', { hasText: 'Options' });
    if ((await options.getAttribute('aria-expanded')) !== 'true') await options.click();
    await page.locator('button:visible', { hasText: /^Opps$/ }).first().click();
  };
  const shot = (n) => shots && page.screenshot({ path: `${shots}/oppfog-${app}-${n}.png` });
  const still = async () => {
    await page.waitForTimeout(700);
    return page.evaluate(async () => {
      const a = window.__draws;
      await new Promise((r) => setTimeout(r, 1200));
      return window.__draws - a;
    });
  };
  const look = () => page.evaluate(() => localStorage.getItem('dodgy:opps:look'));

  await walk();
  await card();
  const on = () => page.locator('[aria-label="Look on the field"] button.on').innerText();
  check((await on()) === 'Colors', `${app}: Opps still starts on Colors`);
  // A new opp goes where you stand, and its post covered the whole view (Dec 29). One flat color makes a tiny picture.
  const { width } = page.viewportSize();
  const seen = async () => (await page.screenshot({ clip: { x: width - 90, y: 80, width: 90, height: 380 } })).length;
  const before = await seen();
  await page.getByRole('button', { name: /^\+ Opp here/ }).click();
  await page.waitForTimeout(900);
  const after = await seen();
  check(after > before / 2, `${app}: a new opp where you stand doesn’t cover the view (${after} bytes of picture, ${before} before)`);
  await shot('opp-here');
  await page.getByRole('button', { name: 'Remove opp' }).last().click();
  for (const [name, key] of [['Lit', 'lit'], ['Fog', 'fog']]) {
    const b = page.locator('[aria-label="Look on the field"] button', { hasText: name });
    await b.click();
    await page.waitForTimeout(500);
    check((await look()) === key && (await on()) === name, `${app}: ${name} is picked`);
    await b.scrollIntoViewIfNeeded();
    await shot(key + '-card');
  }
  await walk();
  await shot('fog');
  check((await look()) === 'fog', `${app}: the fog is still on after a reload`);
  check((await still()) === 0, `${app}: nothing draws while you hold still`);
  await page.getByRole('button', { name: 'Next height down' }).click();
  await page.waitForTimeout(900);
  await shot('fog-crouched');
  for (let i = 0; i < 20 && (await still()); i++); // a slow computer is still going down to your knees
  check((await still()) === 0, `${app}: nothing draws once you've crouched`);
  check(!errors.length, `${app}: no errors${errors.length ? ': ' + errors[0].slice(0, 200) : ''}`);
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Next height up' }).click({ timeout: 1500 }).catch(() => {});
  await page.waitForTimeout(1500);
  await shot('fog-high');
}
await Promise.all(['iPad Pro 11 landscape', 'iPhone 15'].map(run));
await browser.close();
process.exit(failures ? 1 : 0);
