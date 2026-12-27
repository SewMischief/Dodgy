// Dodgy's lock, on the built app (run after `npm run build`):
//   node scripts/e2e/lock.mjs
// An Uprising name opens it, typed or picked. Other names do too while ANYONE in src/lib/guests.ts is on; with it off
// they're refused, and this checks that instead. Letting go of the logo early doesn't, a 3-second
// hold does, and the device stays open.
// A device that was opened before stays open too. Each name entered is emailed to Goldy, later if there's no signal; the
// real app is never contacted. An update goes in while the lock shows, but never over a name being typed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, dist, serveDist } from './serve.mjs';
import { ANYONE } from '../../src/lib/guests.ts';

let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
let swExtra = ''; // anything here makes sw.js a "new version"
const server = await serveDist((path) => (path === 'sw.js' ? readFileSync(join(dist, 'sw.js'), 'utf8') + swExtra : undefined), { locked: true });
const browser = await chromium.launch();
const got = [];
let signal = true;
const mail = (ctx) => ctx.route('https://logistics.sewmischief.com/**', (r) => {
  if (!signal) return r.abort();
  if (r.request().url().endsWith('/api/notes')) got.push(r.request().postDataBuffer()?.toString() ?? '');
  return r.fulfill({ json: {}, headers: { 'access-control-allow-origin': new URL(server.url).origin, 'access-control-allow-credentials': 'true' } });
});
const arrives = async (page, words) => {
  for (let i = 0; i < 50 && !got.some((g) => g.includes(words)); i++) await page.waitForTimeout(100);
  return got.filter((g) => g.includes(words)).length === 1;
};
for (const name of ['iPhone 15 Pro', 'iPad Pro 11']) {
  const ctx = await browser.newContext({ ...devices[name], deviceScaleFactor: 1, serviceWorkers: 'block' });
  await mail(ctx);
  const page = await ctx.newPage();
  await page.goto(server.url);
  const logo = page.locator('.team-lock-logo');
  await logo.waitFor();
  check(await page.getByRole('button', { name: 'Open' }).isDisabled(), `${name}: an empty name can't open it`);
  if (!ANYONE) {
    await page.getByLabel('Name', { exact: true }).fill('Goldy');
    await page.getByRole('button', { name: 'Open' }).click();
    check(await page.getByRole('alert').isVisible() && await logo.isVisible(), `${name}: a name off the team is refused`);
    check(await arrives(page, '“Goldy” tried to open Dodgy and was refused.'), `${name}: Goldy is told who was refused`);
    got.length = 0;
  }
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
for (const how of ['typed', 'picked']) {
  const ctx = await browser.newContext({ ...devices['iPhone 15 Pro'], deviceScaleFactor: 1, serviceWorkers: 'block' });
  await mail(ctx);
  const page = await ctx.newPage();
  await page.goto(server.url);
  signal = how === 'typed';
  if (how === 'typed') {
    await page.getByLabel('Name', { exact: true }).fill('graham arnold ');
    await page.getByRole('button', { name: 'Open' }).click();
  } else await page.getByLabel('Pick your name').selectOption('Jimmy Vuong');
  await page.waitForSelector('.app-shell');
  if (!signal) {
    await page.waitForTimeout(1000);
    check(!got.some((g) => g.includes('Jimmy Vuong')), 'with no signal it still opens, and the name waits');
    signal = true;
  }
  await page.reload();
  await page.waitForSelector('.app-shell');
  check(await arrives(page, how === 'typed' ? 'Graham Arnold opened Dodgy. On the Uprising list.' : 'Jimmy Vuong opened Dodgy. On the Uprising list.'), `Goldy is told once who got in (${how})`);
  check(!(await page.locator('.team-lock').count()), `an Uprising name ${how} opens it, and it stays open`);
  await ctx.close();
}
if (ANYONE) {
  const ctx = await browser.newContext({ ...devices['iPhone 15 Pro'], deviceScaleFactor: 1, serviceWorkers: 'block' });
  await mail(ctx);
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.getByLabel('Name', { exact: true }).fill(' Bart ');
  await page.getByRole('button', { name: 'Open' }).click();
  await page.waitForSelector('.app-shell');
  check(await arrives(page, 'Bart opened Dodgy. Not on the Uprising list.'), 'any name opens it for now, and Goldy is told it is not on the list');
  await page.reload();
  await page.waitForSelector('.app-shell');
  check(!(await page.locator('.team-lock').count()), 'and it stays open');
  await ctx.close();
} else {
  const ctx = await browser.newContext({ ...devices['iPhone 15 Pro'], deviceScaleFactor: 1, serviceWorkers: 'block' });
  await mail(ctx);
  const page = await ctx.newPage();
  await page.goto(server.url);
  const enter = async (name, times = 1) => {
    await page.getByLabel('Name', { exact: true }).fill(name);
    for (let i = 0; i < times; i++) await page.getByRole('button', { name: 'Open' }).click();
  };
  got.length = 0;
  await enter('Bart', 8);
  await enter('Homer');
  await arrives(page, '“Homer”');
  check(got.length === 2, `the same wrong name 8 times is one email, and another name is its own (${got.length})`);
  signal = false;
  await enter('Marge');
  await page.waitForTimeout(500);
  signal = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  check(await arrives(page, '“Marge”'), 'a name refused with no signal goes out from the lock when signal comes back');
  signal = false;
  await enter('Lisa');
  await page.waitForTimeout(500);
  signal = true;
  await page.reload();
  check(await arrives(page, '“Lisa”') && await page.locator('.team-lock').count() === 1, 'or when the lock is opened again');
  await ctx.close();
}
for (const typing of [false, true]) {
  const ctx = await browser.newContext({ ...devices['iPhone 15 Pro'], deviceScaleFactor: 1 });
  await mail(ctx);
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  swExtra += '\n// newer';
  await page.reload();
  const box = page.getByLabel('Name', { exact: true });
  if (typing) await box.fill('Gra');
  await page.evaluate(() => void (window.before = true));
  const fresh = () => page.waitForFunction(() => !window.before, undefined, { timeout: typing ? 4000 : 15000 }).then(() => true, () => false);
  if (typing) {
    await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.waiting, undefined, { timeout: 15000 });
    check(!(await fresh()) && await box.inputValue() === 'Gra', 'an update waits while a name is being typed');
    await box.fill('');
  }
  check(await fresh(), typing ? 'and goes in once the box is empty' : 'an update goes in by itself while the lock shows');
  await page.waitForTimeout(1500);
  check(await page.locator('.team-lock').count() === 1 && !(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting)), 'the new version is in, with the lock still showing');
  await ctx.close();
}
const old = await browser.newContext({ serviceWorkers: 'block' });
await mail(old);
await old.addInitScript(() => localStorage.setItem('dodgy:guest', '{"key":"held-logo"}'));
const page = await old.newPage();
await page.goto(server.url);
await page.waitForSelector('.app-shell');
check(!(await page.locator('.team-lock').count()), 'a device opened before the change stays open');
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All good');
process.exit(failures ? 1 : 0);
