// Expenses in the Dodgy menu (Goldy's pick E3, Dec 23), on the built app (run after `npm run build`):
//   node scripts/e2e/expenses.mjs [--device="iPhone 15"] [--shots=/some/folder]
// The first tap asks for the Spliit link, a wrong one is refused, and after that one tap opens the group. Spliit itself is never contacted.
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const LINK = 'https://spliit.app/groups/sample-group';
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')] });
await ctx.route('https://spliit.app/**', (r) => r.fulfill({ contentType: 'text/html', body: 'Spliit' }));
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = async (n) => {
  await page.waitForTimeout(400);
  if (shots) await page.screenshot({ path: `${shots}/${n}.png` });
};
const openMenu = async () => {
  await page.locator('.dm-btn').first().click();
  await page.locator('.dm-other').click();
};
/** Runs `tap` and returns the address of the page it opens. */
const opens = async (tap) => {
  const [p] = await Promise.all([ctx.waitForEvent('page'), tap()]);
  await p.waitForURL('https://spliit.app/**');
  const url = p.url();
  await p.close();
  return url;
};

await page.goto(server.url);
await openMenu();
const row = page.locator('.dm-more').getByText('Expenses');
await row.scrollIntoViewIfNeeded();
await shot('1-menu');
check((await page.getByText('Change link').count()) === 0, 'no Change link before there is a link');
await row.click();
const box = page.getByLabel('Spliit link');
await box.fill('https://example.com/groups/abc');
await page.getByRole('button', { name: 'Save and open' }).click();
check(await page.getByRole('alert').isVisible(), 'a link that is not Spliit is refused');
await shot('2b-wrong');
await box.fill(`Join us: ${LINK}/expenses?ref=share`);
await shot('2-paste');
check((await opens(() => page.getByRole('button', { name: 'Save and open' }).click())) === LINK, 'Save and open opens the group');
await page.getByText('Change link').scrollIntoViewIfNeeded();
await shot('3-after');
await page.reload();
await openMenu();
check((await opens(() => row.click())) === LINK, 'after a restart, one tap opens the group');
await page.getByText('Change link').click();
check((await box.inputValue()) === LINK, 'Change link shows the saved link');
await page.waitForTimeout(400); // the page has finished sliding in
const wide = await page.evaluate(() => document.querySelector('.fm-sheet').scrollWidth - document.querySelector('.fm-sheet').clientWidth);
check(wide <= 0, 'nothing sticks out of the menu');
check(!errors.length, `no errors ${errors.join('; ')}`);
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
