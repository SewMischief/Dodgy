// The message ticker on Home (Goldy, Dec 23), on the built app (run after `npm run build`):
//   node scripts/e2e/ticker.mjs [--device="iPhone 15"] [--shots=/some/folder]
// Messages are made up here. The real app is never contacted.
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const message = (id, name, text, files = []) => ({ id, name, text, files, at: '2026-12-24T01:00:00Z' });
const said = [
  message('4', 'Jordan', 'Walk on the field moved to 8:30. Meet at the dead box.'),
  message('3', 'Alex', '@Sam can you grab ice and water on the way?'),
  message('2', 'Riley', '', [{ picture: true, name: 'x.jpg', url: 'https://cdn.discordapp.com/x.jpg' }]),
  message('1', 'Casey', '<img src=x onerror=alert(1)>'),
];
const server = await serveDist();
const origin = server.url.slice(0, -1);
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')], serviceWorkers: 'block' });
let reply = { status: 200, body: { messages: said } };
let asked = 0;
await ctx.route('https://logistics.sewmischief.com/**', (r) => {
  if (!r.request().url().endsWith('/api/messages')) return r.fulfill({ contentType: 'text/html', body: '<h1>Team logistics</h1>' });
  asked++;
  if (!reply) return r.abort();
  return r.fulfill({ status: reply.status, json: reply.body, headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' } });
});
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const home = async () => {
  await page.goto(server.url);
  await page.locator('.start-mode-team').waitFor();
};
const strip = page.locator('.ticker');
const box = (sel) => page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
}, sel);

await home();
await page.waitForTimeout(500);
check(asked === 0 && (await strip.count()) === 0, 'never opened the team app here: no strip, and nothing is asked');

await page.locator('.start-mode-team').click();
await page.locator('.team-row', { hasText: 'Messages' }).click();
await page.locator('.lg-page').getByRole('button', { name: 'Team' }).click();
await page.locator('.fm-back', { hasText: 'Home' }).click();
await page.locator('.ticker-track').waitFor();
check((await page.locator('.ticker-run').first().innerText()).replace(/\s+/g, ' ').includes('Jordan Walk on the field moved to 8:30.'), 'signed in: the newest messages show');
check((await strip.innerText()).includes('sent a picture') && (await strip.locator('img').count()) === 0, 'pictures are named, and message text is only text');
const [t, team, tag, size] = [await box('.ticker'), await box('.start-mode-team'), await box('.version-tag'), await page.evaluate(() => [innerWidth, innerHeight, document.documentElement.scrollWidth])];
check(t.left === 0 && t.right === size[0] && t.bottom === size[1] && size[2] <= size[0], 'it runs the whole width along the very bottom');
check(team.bottom <= t.top && tag.bottom <= t.top, 'the Team button and the release number sit above it');
const x = () => page.evaluate(() => document.querySelector('.ticker-track').getBoundingClientRect().left);
const x1 = await x();
await page.waitForTimeout(1000);
const moved = x1 - (await x());
check(moved > 40 && moved < 120, `it slides at a readable speed (${Math.round(moved)} points in a second)`);
if (shots) await page.screenshot({ path: `${shots}/ticker.png` });

await page.emulateMedia({ reducedMotion: 'reduce' });
check((await x()) === 0, 'with Reduce Motion on, it stands still on the newest');
await page.emulateMedia({ reducedMotion: 'no-preference' });

await home();
const before = await box('.start-mode-team');
await page.locator('.ticker-track').waitFor();
check((await box('.start-mode-team')).top === before.top, 'next time, nothing on Home jumps when messages arrive');
check(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('Walk on'), 'no message is saved on the device');

await strip.click();
await page.frameLocator('.lg-page iframe').getByText('Team logistics').waitFor();
check((await page.locator('.lg-page iframe').getAttribute('src')).endsWith('/#messages'), 'a tap opens Messages');
await page.locator('.lg-page').getByRole('button', { name: 'Home' }).click();
check(await strip.isVisible(), 'and Back returns to Home');

reply = null;
await home();
await strip.waitFor({ state: 'detached' });
check(true, 'no signal: the strip goes away');
reply = { status: 401, body: { error: 'Sign in first.' } };
await home();
await strip.waitFor({ state: 'detached' });
asked = 0;
await home();
await page.waitForTimeout(500);
check(asked === 0 && (await strip.count()) === 0, 'signed out: no strip, and Home stops asking');
check(!errors.length, `no errors ${errors.join('; ')}`);
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
