// Dodgy's lock, on the built app (run after `npm run build`):
//   node scripts/e2e/lock.mjs
// A name never opens it, letting go of the logo early doesn't either, a 3-second hold does, and the device stays open.
// A device that was opened before stays open too.
import { chromium, devices, serveDist } from './serve.mjs';

let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist(undefined, { locked: true });
const browser = await chromium.launch();
for (const name of ['iPhone 15 Pro', 'iPad Pro 11']) {
  const ctx = await browser.newContext({ ...devices[name], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(server.url);
  const logo = page.locator('.team-lock-logo');
  await logo.waitFor();
  await page.getByLabel('Name').fill('Goldy');
  await page.getByRole('button', { name: 'Open' }).click();
  check(await page.getByRole('alert').isVisible() && await logo.isVisible(), `${name}: a name is refused`);
  const box = await logo.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(2000);
  await page.mouse.up();
  await page.waitForTimeout(1800);
  check(await logo.isVisible(), `${name}: letting go after 2 seconds keeps it locked`);
  await page.mouse.down();
  await page.waitForTimeout(3400);
  check(!(await logo.count()), `${name}: a 3-second hold opens it`);
  await page.mouse.up();
  await page.reload();
  await page.waitForSelector('.app-shell');
  check(!(await logo.count()), `${name}: it stays open after a reload`);
  await ctx.close();
}
const old = await browser.newContext({ serviceWorkers: 'block' });
await old.addInitScript(() => localStorage.setItem('dodgy:guest', '{"key":"held-logo"}'));
const page = await old.newPage();
await page.goto(server.url);
await page.waitForSelector('.app-shell');
check(!(await page.locator('.team-lock').count()), 'a device opened before the change stays open');
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All good');
process.exit(failures ? 1 : 0);
