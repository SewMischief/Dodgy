// The team's rulebooks on the built app (run after `npm run build`), against a stand-in for the team's app (teamBooks.mjs):
//   node scripts/e2e/teamrulebooks.mjs [--device="iPad Pro 11"] [--shots=/some/folder]
import { chromium, devices, openSettings, serveDist } from './serve.mjs';
import { teamBooks } from './teamBooks.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const headers = { 'access-control-allow-origin': server.url.slice(0, -1), 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET, PUT, DELETE', 'access-control-allow-headers': 'content-type' };
const browser = await chromium.launch();
const team = teamBooks();

const maker = await (await browser.newContext()).newPage();
await maker.setContent([1, 2, 3, 4].map((c) => `<h2>${c}. Part ${c}</h2>${[1, 2, 3, 4].map((r) => `<p>${c}.${r} Made up flamingo rule ${r}, with enough words in it to fill a line.</p>`).join('')}`).join(''));
const pdf = await maker.pdf({ format: 'Letter' });

async function phone(who) {
  const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')], serviceWorkers: 'block' });
  const d = { signal: true };
  await ctx.route('https://logistics.sewmischief.com/**', (r) => {
    const q = r.request();
    if (!d.signal) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (!new URL(q.url()).pathname.startsWith('/api/rulebooks')) return r.fulfill({ status: 404, json: { error: 'Not found.' }, headers });
    const a = team.answer(who, q.method(), q.url(), q.postData() ?? undefined);
    return r.fulfill({ status: a.status, json: a.body, headers });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  await ctx.addInitScript(() => localStorage.getItem('team-plans') ?? localStorage.setItem('team-plans', '1'));
  const home = async () => {
    if (page.url().startsWith('http')) await page.evaluate(() => { localStorage.removeItem('dodgy:place'); sessionStorage.clear(); });
    await page.goto(server.url);
    await page.locator('.start-modes').waitFor();
  };
  await home();
  await page.waitForTimeout(1500); // first-start steps
  return Object.assign(d, {
    page, home,
    sheet: page.locator('.sheet'),
    row: page.locator('.lib-own'),
    books: async () => {
      await home();
      await openSettings(page, 'Library');
      await page.locator('.lib-tab', { hasText: 'Rulebooks' }).click();
      await page.locator('.lib-book').first().waitFor();
    },
    pick: (name) => page.locator('.lib-panel input[type=file]').setInputFiles({ name, mimeType: 'application/pdf', buffer: pdf }),
    shot: async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); },
  });
}

try {
  const [coach, player] = await Promise.all([phone({ id: 'c', name: 'Casey', level: 'game' }), phone({ id: 'p', name: 'Pat', level: 'send' })]);
  await coach.books();
  await coach.pick('league.pdf');
  await coach.sheet.getByRole('button', { name: 'Whole team' }).waitFor();
  await coach.shot('team-add');
  await coach.sheet.getByRole('button', { name: 'Whole team' }).click();
  await coach.row.getByText('Team, from Casey').waitFor();
  await coach.shot('team-added');
  check(team.books.size === 1, 'someone at the Game plan level adds one for the whole team');

  coach.signal = false;
  await coach.pick('later.pdf');
  await coach.sheet.getByRole('button', { name: 'Whole team' }).click();
  await coach.page.getByRole('alert').getByText('Try again with signal').waitFor();
  coach.signal = true;
  await coach.page.getByRole('button', { name: 'Send later to the team' }).click();
  await coach.row.filter({ hasText: 'later' }).getByText('Team, from Casey').waitFor();
  check(team.books.size === 2, 'with no signal it stays here, and can be sent after');

  await player.home(); // Dodgy opening gets them
  // Asked over and over from here: waitForFunction lets go at once when it's given a promise.
  const saved = () => player.page.evaluate(() => new Promise((ok) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval').get('rules:own').onsuccess = (e) => ok(e.target.result?.length ?? 0));
  }));
  for (let i = 0; i < 60 && (await saved()) < 2; i++) await player.page.waitForTimeout(250);
  player.signal = false;
  await player.books();
  await player.row.nth(1).waitFor();
  check((await player.row.count()) === 2 && !(await player.page.getByRole('button', { name: /^(Delete|Rename|Send)/ }).count()), 'a teammate has both with no signal, and can’t change them');
  await player.shot('team-mate');
  await player.row.first().locator('.lib-book').click();
  await player.page.locator('.rule-card').first().waitFor();
  check((await player.page.locator('.rule-card').count()) === 16, 'and reads them');
  player.signal = true;
  await player.books();
  await player.pick('mine.pdf');
  await player.sheet.getByRole('button', { name: 'Add', exact: true }).click();
  await player.row.filter({ hasText: 'mine' }).waitFor();
  check(team.books.size === 2 && !(await player.page.getByRole('button', { name: /^Send/ }).count()), 'what a teammate adds stays on their device');

  // Reading one as it's removed for everyone.
  await player.row.first().locator('.lib-book').click();
  await player.page.locator('.rule-card').first().waitFor();
  await coach.page.getByRole('button', { name: 'Delete league' }).click();
  await coach.sheet.getByText('goes away for everyone').waitFor();
  await coach.shot('team-delete');
  await coach.sheet.getByRole('button', { name: 'Delete for everyone' }).click();
  await coach.row.filter({ hasText: 'league' }).getByText('Not the team’s anymore').waitFor();
  check(team.books.size === 1, 'removed for everyone, it asks first, and whoever added it keeps a copy');
  await player.page.reload();
  await player.page.locator('.rules-foot', { hasText: 'NXL Pro X-Ball' }).waitFor();
  check(!(await player.page.locator('.pg-pick option').allInnerTexts()).includes('league'), 'it’s gone for the teammate who was reading it');

  // One that can't be read: only whoever may delete it sees it.
  team.answer({ id: 'c', name: 'Casey', level: 'game' }, 'PUT', 'https://x/api/rulebooks/bad', JSON.stringify({ name: 'mangled', has: '', text: { chapters: 'x' } }));
  await coach.books();
  const bad = coach.row.filter({ hasText: 'mangled' });
  await bad.getByText('Can’t be read').waitFor();
  check((await bad.getByRole('button').count()) === 2 && (await bad.locator('.lib-book').isDisabled()), 'one that can’t be read has only Delete');
  await coach.shot('team-broken');
  await player.books();
  await player.row.filter({ hasText: 'later' }).waitFor();
  await player.page.waitForTimeout(1000);
  check(!(await player.row.filter({ hasText: 'mangled' }).count()), 'and a teammate doesn’t see it');
  await bad.getByRole('button', { name: 'Delete mangled' }).click();
  await coach.sheet.getByRole('button', { name: 'Delete for everyone' }).click();
  await bad.waitFor({ state: 'detached' });
  check(team.books.size === 1, 'deleting it makes room for another');
} catch (e) {
  check(false, e.message.split('\n').slice(0, 3).join(' '));
}
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All good');
process.exit(failures ? 1 : 0);
