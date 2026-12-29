// A finished event stops being next up (Dec 29, 2026), on the built app (run after `npm run build`):
//   node scripts/e2e/finished.mjs [--device="iPhone 15"] [--shots=/some/folder]
// A new device on World Cup 2026's last day, then the day after, where it's still easy to reach, and opens when picked.
import { chromium, devices, openMode, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const errors = [];
const WC = 'World Cup 2026';

async function device(at) {
  const ctx = await browser.newContext({ ...devices[arg('device', 'iPad Pro 11')], serviceWorkers: 'block', timezoneId: 'America/Los_Angeles' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://logistics.sewmischief.com/**', (r) => r.abort());
  await page.clock.setFixedTime(new Date(at));
  const home = async () => {
    if (page.url().startsWith('http')) await page.evaluate(() => { localStorage.removeItem('dodgy:place'); sessionStorage.clear(); });
    await page.goto(server.url);
    await page.locator('.start-modes').waitFor();
    await page.waitForTimeout(1000);
  };
  /** What the Dodgy menu, Prep, and Scout say. */
  const says = async (shot) => {
    const pic = (n) => shots && shot && page.screenshot({ path: `${shots}/${shot}-${n}.png` });
    await home();
    const field = await page.locator('.start-field').getAttribute('aria-label');
    await page.locator('.dm-btn').click();
    await page.locator('.fm-name b', { hasText: /\w/ }).waitFor();
    const menu = await page.locator('.fm-name').innerText();
    await pic('menu');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Scout', exact: true }).click();
    await page.locator('.now-card, .layout-open, .home .empty').first().waitFor();
    const scout = await page.locator('.home').innerText();
    await pic('scout');
    await home();
    await openMode(page, 'Prep');
    await page.locator('.ev-main .ev-panel').first().waitFor();
    const prep = await page.locator('.menu').innerText();
    await pic('prep');
    return { field, menu, scout, prep };
  };
  return { page, home, says, close: () => ctx.close() };
}
const all = (o) => JSON.stringify(o).slice(0, 700);

async function lastDay() {
  const d = await device('2026-11-16T07:30:00Z'); // 11:30 PM on November 15 in Seattle, already the 16th in London.
  const s = await d.says();
  check(s.menu.includes(WC) && s.menu.includes('Next up') && s.scout.includes('NOW') && s.scout.includes(WC) && s.prep.includes('Next up'), 'on its last day it’s still next up and on now');
  await d.close();
}

async function dayAfter() {
  const d = await device('2026-11-16T08:30:00Z'); // 12:30 AM on November 16 in Seattle.
  const { page } = d;
  const s = await d.says('after');
  check(s.field === `Plan on ${WC}`, `Home’s field stays ${WC}’s (${s.field})`);
  check(s.menu.includes('Nothing coming up') && !s.menu.includes(WC), `the day after, the menu says so (${s.menu.replace(/\n/g, ' / ')})`);
  check(s.scout.includes('Nothing on now or coming up.') && !s.scout.includes(WC) && !s.scout.includes('NOW'), 'and Scout');
  check(s.prep.includes('Nothing coming up') && s.prep.startsWith('Events') && !s.prep.includes('Next up'), 'and Prep, titled Events, not Next up');
  const card = page.locator('.ev-strip .ev-card', { hasText: WC });
  const seen = await card.evaluate((c) => { const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; });
  check(seen && /finished/i.test(await card.innerText()), 'where the finished one is in view, and says Finished');

  // Its games and scouting, from Scout.
  await d.home();
  await page.getByRole('button', { name: 'Scout', exact: true }).click();
  await page.getByRole('button', { name: 'Old scouting' }).click();
  await page.locator('.arc-old .lib-row').filter({ hasText: WC }).filter({ hasText: / [1-9]\d* matches/ }).first().click();
  await page.locator('.match-open').first().waitFor();
  check((await page.locator('.match-open').count()) > 0 && (await page.locator('body').innerText()).includes(WC), 'Old scouting opens its games');

  // Picked on purpose, it opens everywhere, and stays after the app is opened again.
  await d.home();
  await openMode(page, 'Prep');
  await card.click();
  await page.locator('.ev-title', { hasText: WC }).waitFor();
  check((await page.locator('.pg-head').innerText()).includes('Finished'), 'picked on purpose it opens, as Finished');
  const p = await d.says('picked');
  check(p.menu.includes(WC) && p.menu.includes('Finished') && p.scout.includes(WC) && !p.scout.includes('NOW') && p.prep.includes(WC), `and stays picked (${all(p.menu)})`);

  // Closed, then reopened from the same page.
  await page.getByRole('button', { name: 'Close out' }).click();
  await page.getByRole('button', { name: 'Reopen' }).click();
  await page.getByRole('button', { name: 'Close out' }).waitFor();
  const r = await d.says();
  check(r.menu.includes(WC) && r.scout.includes(WC), 'closed and reopened, it opens again');

  // Closed, then reopened from the Archive.
  await page.getByRole('button', { name: 'Close out' }).click();
  await page.getByRole('button', { name: 'Reopen' }).waitFor();
  await page.evaluate(() => { localStorage.removeItem('dodgy:currentEvent'); localStorage.setItem('dodgy:place', '{"name":"archive"}'); });
  await page.reload();
  await page.locator('.arc-body .lib-row', { hasText: WC }).click();
  await page.locator('.arc-open').getByRole('button', { name: 'Reopen' }).click();
  await page.locator('.sheet, .sheet-backdrop').getByRole('button', { name: 'Reopen' }).last().click();
  await page.locator('.event-screen').waitFor();
  const a = await d.says();
  check(a.menu.includes(WC) && a.menu.includes('Finished') && a.scout.includes(WC) && a.prep.includes(WC), 'and so it does reopened from the Archive');

  // The next one takes over.
  await page.locator('.pg-add').click();
  await page.getByPlaceholder('e.g. Season Opener 2027').fill('Test Open 2027');
  await page.getByRole('button', { name: 'Create event' }).click();
  await page.locator('.ev-title', { hasText: 'Test Open 2027' }).waitFor();
  const n = await d.says('next');
  check(n.menu.includes('Test Open 2027') && n.menu.includes('Next up') && n.prep.includes('Next up'), 'a new one is next up');
  check(n.scout.includes('Test Open 2027 has no teams yet.') && !n.scout.includes(WC), 'and Scout waits for its teams, not on World Cup');
  await d.close();
}

await Promise.all([lastDay(), dayAfter()]);
check(errors.length === 0, `no page errors${errors.length ? ': ' + errors[0] : ''}`);
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
