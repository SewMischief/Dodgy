// Send to team (Dec 28), on the built app (run after `npm run build`):
//   node scripts/e2e/sendtoteam.mjs [--device="iPhone 15"] [--shots=/some/folder]
// An event's name, place, dates, and teams go to Trip in the team's app. The real one is never contacted: a stand-in
// answers /api/tournaments the way AC and we agreed.
import { chromium, devices, openMode, serveDist } from './serve.mjs';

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
const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')], serviceWorkers: 'block' });

const trips = new Map([['world-cup-2026', { id: 'world-cup-2026', name: 'World Cup 2026', place: '', start: '', end: '', teams: [], version: 1, by: 'Goldy', at: 1 }]]);
const puts = [];
let signedIn = false, canSend = true, loseAnswer = false;
await ctx.route('https://logistics.sewmischief.com/**', (r) => {
  const q = r.request();
  const u = new URL(q.url());
  if (!u.pathname.startsWith('/api/tournaments'))
    return r.fulfill({ contentType: 'text/html', body: `<ol></ol><script>onmessage = (e) => { document.querySelector('ol').innerHTML += '<li>' + e.data.dodgy.tab + ' ' + (e.data.dodgy.trip ?? '-') + '</li>'; };
      parent.postMessage({ logistics: { signedIn: true, approved: true, owner: true, title: 'x' } }, '*');</script>` });
  if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
  const say = (status, json) => r.fulfill({ status, json, headers });
  if (!signedIn) return say(401, { error: 'Sign in first.' });
  if (q.method() === 'GET') return say(200, { canSend, trips: [...trips.values()] });
  const id = u.pathname.split('/')[3];
  const { base, ...info } = q.postDataJSON();
  puts.push({ id, base, ...info });
  const was = trips.get(id);
  if ((was?.version ?? 0) !== base) return say(409, { error: 'Changed.', trip: was ?? null });
  const trip = { ...info, id, version: base + 1, by: 'Goldy', at: 2 };
  trips.set(id, trip);
  if (loseAnswer) return r.abort();
  return say(200, { trip });
});
const page = await ctx.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const home = async () => {
  if (page.url().startsWith('http')) await page.evaluate(() => { localStorage.removeItem('dodgy:place'); sessionStorage.clear(); });
  await page.goto(server.url);
  await page.locator('.start-modes').waitFor();
};
const events = async () => {
  await home();
  await openMode(page, 'Prep');
  await page.locator('.ev-card.on').waitFor();
};
const sheet = page.locator('.sheet');
const open = () => page.locator('.ev-event').getByRole('button', { name: 'Send to team' }).click();
const main = sheet.locator('.sheet-actions .primary');
const shot = (n) => shots && page.screenshot({ path: `${shots}/${n}.png` });

await home();
await page.waitForTimeout(1500); // first-start steps
await events();
await page.locator('.pg-add').click();
await page.getByPlaceholder('e.g. Season Opener 2027').fill('Test Open 2027');
await page.getByPlaceholder('e.g. Kissimmee, FL').fill('Test City');
await page.locator('.form-grid textarea').fill('SECRET NOTE');
await page.getByRole('button', { name: 'Create event' }).click();
await page.locator('.ev-left-item', { hasText: 'Add the teams' }).click();
await page.getByRole('button', { name: 'Add teams from Library' }).click();
for (const t of ['Seattle Uprising', 'Houston Heat']) await page.locator('.lib-pick button', { hasText: t }).first().click();
await page.getByRole('button', { name: /^Add 2 picked/ }).click();
await page.locator('.ro-team').nth(1).waitFor();

await events();
await open();
await sheet.getByText('Sign in on Team first').waitFor();
check((await main.innerText()) === 'Open Team' && !puts.length, 'signed out, it says to sign in and sends nothing');

signedIn = true;
canSend = false;
await events();
await open();
await sheet.getByText('you can’t send them').waitFor();
check(await main.isDisabled(), 'someone who can’t send only reads that');

canSend = true;
await events();
await open();
await sheet.getByText('Which trip is this?').waitFor();
check(await main.isDisabled(), 'with no trip of that name, it asks which one before sending');
await shot('ask');
await sheet.getByRole('button', { name: 'A new trip' }).click();
await shot('ready');
loseAnswer = true;
await main.click();
await sheet.getByText('Couldn’t reach').waitFor();
loseAnswer = false;
check(JSON.stringify(Object.keys(puts[0]).sort()) === '["base","end","id","name","place","start","teams"]' && !JSON.stringify(puts).includes('SECRET'), 'only the name, place, dates, and teams go');
check(puts[0].teams.join() === 'Seattle Uprising,Houston Heat' && puts[0].place === 'Test City', 'with the teams from its roster page');
await events();
await open();
await sheet.getByText('The team already has this').waitFor();
check(trips.size === 2, 'a send whose answer was lost isn’t sent as a second trip');
await main.click();
const app = page.frameLocator('.tm-page iframe');
await app.locator('li', { hasText: 'team ' + puts[0].id }).first().waitFor();
check(true, 'Open Trip opens the team’s app on that trip');

// Changed on the team's side while the sheet was open: nothing is overwritten without a second look.
await events();
trips.get(puts[0].id).place = 'Old place';
await open();
await sheet.getByText('The team sees now: Old place, no dates, 2 teams').waitFor();
trips.get(puts[0].id).version = 7;
await main.click();
await sheet.getByText('It changed on the team’s side').waitFor();
await shot('clash');
await main.click();
await sheet.getByText('Sent.').waitFor();
check(puts.at(-1).base === 7 && trips.get(puts[0].id).place === 'Test City', 'after a clash, it sends only on a second tap');
await shot('sent');

// World Cup 2026 is found by its name, so it isn't sent twice.
await events();
await page.locator('.ev-card', { hasText: 'World Cup 2026' }).click();
await page.locator('.ev-title', { hasText: 'World Cup 2026' }).waitFor();
await page.waitForTimeout(400);
await open();
await sheet.getByText('This replaces').waitFor();
await main.click();
await sheet.getByText('Sent.').waitFor();
check(puts.at(-1).id === 'world-cup-2026' && trips.size === 2, 'an event finds the team’s trip of the same name');

// Logistics starts with a trip of nearly the same name: picking it updates that one, from the version it has now.
trips.set('dallas-2027', { id: 'dallas-2027', name: 'Dallas 2027', place: 'Dallas, TX', start: '2027-02-05', end: '2027-02-07', teams: ['Houston Heat'], version: 3, by: 'Goldy', at: 1 });
await events();
await page.locator('.pg-add').click();
await page.getByPlaceholder('e.g. Season Opener 2027').fill('Dallas Open 2027');
await page.getByRole('button', { name: 'Create event' }).click();
await page.locator('.ev-title', { hasText: 'Dallas Open 2027' }).waitFor();
await open();
await sheet.getByRole('button', { name: 'Dallas 2027', exact: true }).click();
await main.click();
await sheet.getByText('Sent.').waitFor();
check(puts.at(-1).id === 'dallas-2027' && puts.at(-1).base === 3 && trips.size === 3, 'a trip of nearly the same name is asked about, then updated, with no second one');
const kept = trips.get('dallas-2027');
check(kept.place === 'Dallas, TX' && kept.start === '2027-02-05' && kept.end === '2027-02-07' && kept.teams.join() === 'Houston Heat' && kept.name === 'Dallas Open 2027', 'an event with no place, dates, or teams erases none of the trip’s');
await events();
await open();
await sheet.getByText('The team already has this').waitFor();
check(true, 'and it’s remembered');

check(!errors.length, `no page errors${errors.length ? ': ' + errors[0] : ''}`);
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
