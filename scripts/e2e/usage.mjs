// What Dodgy tells Goldy's Dodgy use page (Goldy, Dec 26), on the built app (run after `npm run build`):
//   node scripts/e2e/usage.mjs [--device="iPhone 15"] [--shots=/some/folder]
// Sections go out once a day, wait without signal, and never show an error. The real app is never contacted.
import { chromium, devices, openMode, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist(undefined, { locked: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')], serviceWorkers: 'block' });
const got = [];
let signal = true;
await ctx.route('https://logistics.sewmischief.com/**', (r) => {
  if (!r.request().url().endsWith('/api/usage')) return r.fulfill({ json: {} });
  if (!signal) return r.abort();
  got.push({ ...JSON.parse(r.request().postData()), type: r.request().headers()['content-type'], cookie: r.request().headers().cookie });
  return r.fulfill({ json: {}, headers: { 'access-control-allow-origin': new URL(server.url).origin } });
});
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const until = async (n) => { for (let i = 0; i < 80 && got.length < n; i++) await page.waitForTimeout(100); return got.length; };

await page.goto(server.url);
await page.waitForTimeout(3500);
check(got.length === 0, 'nothing is sent from the lock screen');
await page.getByLabel('Name', { exact: true }).fill('Robin Example');
await page.getByRole('button', { name: 'Open', exact: true }).click();
await page.locator('.start-mode-team').waitFor();
await until(1);
const { day, name, version, sections, type, cookie, ...more } = got[0] ?? {};
const today = await page.evaluate(() => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); });
check(day === today && name === 'Robin Example' && /^v\d/.test(version) && sections?.join() === 'Home', `Home goes out with the day, name, and version: ${JSON.stringify(got[0])}`);
check(!Object.keys(more).length && type?.startsWith('text/plain') && !cookie, 'and nothing else');

await page.reload();
await page.locator('.start-mode-team').waitFor();
await page.waitForTimeout(4000);
check(got.length === 1, 'opening it again the same day sends nothing');

signal = false;
await openMode(page, 'Review');
await page.waitForTimeout(4000);
check(got.length === 1 && !(await page.locator('[role=alert]').count()), 'with no signal it waits, and says nothing');
signal = true;
await page.evaluate(() => dispatchEvent(new Event('online')));
check((await until(2)) === 2 && got[1].sections.join() === 'Home,Review', 'it goes out once there is signal');

await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'shelf' })));
await page.reload();
check((await until(3)) === 3 && got[2].sections.join() === 'Home,Review,Fields', 'Fields says so itself');

if (shots) {
  await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'start' })));
  await page.reload();
  await page.locator('.dm-btn:visible').first().click();
  await page.getByRole('button', { name: 'App settings' }).click();
  await page.locator('.dm-told').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}/told.png` });
}
check(!errors.length, `no errors ${errors.join('; ')}`);
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
