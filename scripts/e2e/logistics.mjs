// Logistics, Messages, and Expenses on the Team page (Goldy, Dec 23), on the built app (run after `npm run build`):
//   node scripts/e2e/logistics.mjs [--device="iPhone 15"] [--shots=/some/folder]
// It opens as a full page inside Dodgy, loads only then, and Back returns to the Team page. The real app is never contacted.
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')] });
let asked = 0;
await ctx.route('https://logistics.sewmischief.com/**', (r) => {
  asked++;
  return r.fulfill({ contentType: 'text/html', body: '<h1>Team logistics</h1>' });
});
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(server.url);
await page.locator('.start-mode-team').click();
const row = page.locator('.team-row', { hasText: 'Logistics' });
await row.scrollIntoViewIfNeeded();
await page.waitForTimeout(400);
if (shots) await page.screenshot({ path: `${shots}/1-team.png` });
check(asked === 0, 'nothing loads before it is opened');
await row.click();
const box = page.getByRole('dialog', { name: 'Logistics' });
await page.frameLocator('.lg-page iframe').getByText('Team logistics').waitFor();
const fills = await page.evaluate(() => {
  const r = document.querySelector('.lg-page').getBoundingClientRect();
  return r.width === innerWidth && r.height === innerHeight;
});
check(fills, 'it fills the screen');
const onTop = await page.evaluate(() => !!document.elementFromPoint(30, 30)?.closest('.lg-page') && !!document.elementFromPoint(innerWidth / 2, innerHeight - 6)?.closest('.lg-page'));
check(onTop, 'nothing of Dodgy covers it');
if (shots) await page.screenshot({ path: `${shots}/2-open.png` });
await box.getByRole('button', { name: 'Team' }).click();
check((await box.count()) === 0 && (await row.isVisible()), 'Back returns to the Team page');
await ctx.setOffline(true);
await row.click();
check(await box.getByText('needs internet').isVisible(), 'offline, it says so');
await ctx.setOffline(false);
await page.frameLocator('.lg-page iframe').getByText('Team logistics').waitFor();
check(true, 'it loads by itself once there is signal');
await box.getByRole('button', { name: 'Team' }).click();
for (const name of ['Messages', 'Expenses']) {
  await page.locator('.team-row', { hasText: name }).click();
  await page.frameLocator('.lg-page iframe').getByText('Team logistics').waitFor();
  check((await page.locator('.lg-page iframe').getAttribute('src')).endsWith(`/#${name.toLowerCase()}`), `${name} opens inside Dodgy, on its own tab`);
  await page.getByRole('dialog', { name }).getByRole('button', { name: 'Team' }).click();
}
check(ctx.pages().length === 1, 'nothing opens in the browser');
check(!errors.length, `no errors ${errors.join('; ')}`);
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
