// The Team pages (Goldy, Dec 23 and 26), on the built app (run after `npm run build`):
//   node scripts/e2e/logistics.mjs [--device="iPhone 15"] [--shots=/some/folder]
// Trip, Chat, and Money are the team's own app under Dodgy's header, run from Dodgy's menu. The real app is never
// contacted: a stand-in says who is signed in, and writes down what Dodgy asks it for.
import { chromium, devices, openMenuItem, openPage, openSettings, sectionPages, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')], serviceWorkers: 'block' });
let asked = 0;
let who = { signedIn: false, approved: false, owner: false, title: '' };
await ctx.route('https://logistics.sewmischief.com/**', (r) => {
  asked++;
  return r.fulfill({
    contentType: 'text/html',
    body: `<h1>Team logistics</h1><ol></ol><script>
      onmessage = (e) => { document.querySelector('ol').innerHTML += '<li>' + e.data.dodgy.tab + ' ' + (e.data.dodgy.act ?? '') + '</li>'; };
      parent.postMessage({ logistics: ${JSON.stringify(who)} }, '*');
    </script>`,
  });
});
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const app = page.frameLocator('.tm-page iframe');
/** What Dodgy asked the app for last, once it says `want`. */
const told = (want) => app.locator('li', { hasText: want }).last().waitFor({ timeout: 3000 }).then(() => true, () => false);
const title = () => page.locator('.pg-head h1').innerText();
const add = page.locator('.pg-add');

await page.goto(server.url);
await page.locator('.start-mode-team').waitFor();
check(asked === 0, 'nothing loads before it is opened');
await page.locator('.start-mode-team').click();
await app.getByText('Team logistics').waitFor();
const src = await page.locator('.tm-page iframe').getAttribute('src');
check((await title()) === 'Trip' && src === 'https://logistics.sewmischief.com/?dodgy=light#team', 'Team opens on Trip, and tells the app to leave out its own header');
check((await add.count()) === 0, 'signed out, there is nothing to add');
check(JSON.stringify((await sectionPages(page)).names) === '["Trip","Chat","Money","Roster"]', 'its pages are the round buttons');
const fills = await page.evaluate(() => {
  const [h, f] = ['.pg-head', '.tm-page iframe'].map((q) => document.querySelector(q).getBoundingClientRect());
  return f.width === innerWidth && Math.abs(f.top - h.bottom) < 1 && Math.abs(f.bottom - innerHeight) < 1;
});
check(fills, 'the app fills everything under the header');

who = { signedIn: true, approved: true, owner: true, title: 'World Cup 2026' };
await page.reload();
await add.waitFor();
check((await page.locator('.pg-sub').innerText()) === 'World Cup 2026', 'the trip’s name is under the title');
if (shots) await page.screenshot({ path: `${shots}/1-trip.png` });
await add.click();
check(await told('team trip'), '+ on Trip adds my travel');
await openMenuItem(page, 'My travel');
check((await title()) === 'My info' && (await told('me travel')), 'My travel opens my own page at my travel');
await page.locator('.pg-link', { hasText: 'Trip' }).click();
await openMenuItem(page, 'The house');
check(await told('team house'), 'The house opens on Trip');
await openMenuItem(page, 'Who can get in');
check(await told('team people'), 'the owner finds Who can get in there');
// Someone's profile takes over Trip's header, and ‹ Trip goes back to the list.
const say = (more) => app.locator('body').evaluate((_, w) => parent.postMessage({ logistics: w }, '*'), { ...who, ...more });
await say({ person: 'Sparky' });
await page.locator('.pg-head h1', { hasText: 'Sparky' }).waitFor();
check((await add.count()) === 0, 'a profile has its name on top, and nothing to add');
await page.locator('.pg-link', { hasText: 'Trip' }).click();
check(await told('team list'), '‹ Trip asks for the list again');
await say({ person: '' });
await add.waitFor();
await openMenuItem(page, 'My info');
await say({ person: 'Sparky' });
await page.locator('.pg-head h1', { hasText: 'Sparky' }).waitFor();
await page.locator('.pg-link', { hasText: 'Trip' }).click();
await say({ person: '' });
await add.waitFor();
check((await title()) === 'Trip', 'on an iPad, a profile opened beside My info goes back to the list too');
const loads = asked;
await openPage(page, 'Chat');
check((await title()) === 'Chat' && (await told('messages')) && (await add.count()) === 0, 'Chat shows the messages');
await openPage(page, 'Money');
await add.click();
check((await title()) === 'Money' && (await told('expenses expense')), '+ on Money adds an expense');
check(asked === loads, 'changing pages never loads the app again');
await openPage(page, 'Roster');
await page.locator('.ro-page').waitFor();
check((await sectionPages(page)).on === 'Roster', 'Roster keeps Team’s round buttons');

// My info, kept for notes and the 3D walk, and one form for all of it (Goldy, Dec 26).
await openPage(page, 'Trip');
who = { ...who, me: { key: 'k1', first: 'Sam', last: 'Rivera', nickname: 'Sparky', initials: 'SR', staff: false, number: '24', height: 70, phone: '555-0142', pbl: '543210000' } };
await say({});
await openSettings(page, 'Profile');
const you = page.locator('.pf-me');
await you.getByText('Sam “Sparky” Rivera').waitFor();
check((await you.locator('.muted').innerText()) === 'SR, Player, #24, 5′10″' && (await title()) === 'Sparky', 'Your profile sums up my info');
check((await page.locator('.pf-play .pf-step b').innerText()) === '5′10″', 'the 3D walk uses my height');
if (shots) await page.screenshot({ path: `${shots}/2-profile.png` });
await you.getByRole('button', { name: 'Edit my info' }).click();
check((await title()) === 'My info' && (await told('me edit')), 'Edit my info opens the form');
who = { signedIn: false, approved: false, owner: false, title: '' };
await say({});
await openSettings(page, 'Profile');
check((await you.locator('input').first().inputValue()) === 'Sparky', 'signed out, what was saved stays, and can be changed here');
await page.locator('.dm-btn:visible').first().click();
await page.keyboard.press('Escape');
await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'team' })));
who = { signedIn: true, approved: true, owner: false, title: 'World Cup 2026', me: { key: 'k2', first: 'Kim', last: '', nickname: '', initials: '', number: '' } };
await page.reload();
await add.waitFor();
await openSettings(page, 'Profile');
await page.locator('.pg-head h1', { hasText: 'Kim' }).waitFor();
check((await you.locator('.muted').innerText()) === 'Player', 'someone else signing in here gets none of the last person’s info');
await you.getByRole('button', { name: 'Edit my info' }).click();
await openPage(page, 'Roster');
await page.locator('.ro-page').waitFor();

await ctx.setOffline(true);
await openPage(page, 'Trip');
check(await page.getByText('needs internet').isVisible(), 'offline, it says so');
await openPage(page, 'Chat');
await ctx.setOffline(false);
await app.getByText('Team logistics').waitFor();
check(true, 'it loads by itself once there is signal');
check((await title()) === 'Chat' && (await told('messages')), 'and shows the page that was picked meanwhile');
// Online, as far as the device knows, but the team's app never answers. The clock is moved on, so this doesn't wait.
let dead = true;
await ctx.route('https://logistics.sewmischief.com/**', (r) => (dead ? r.abort('timedout') : r.fallback()));
await page.clock.install();
await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'team' })));
await page.reload();
await page.locator('.tm-page iframe').waitFor();
const cant = page.getByText('Can’t reach the team’s app');
await page.clock.runFor(5000);
check(!(await cant.isVisible()), 'the team’s app gets a while to answer');
await page.clock.runFor(6000);
check(await cant.isVisible(), 'when it can’t be reached, Team says so instead of staying blank');
if (shots) await page.screenshot({ path: `${shots}/3-cant-reach.png` });
dead = false;
await page.getByRole('button', { name: 'Try again' }).click();
await app.getByText('Team logistics').waitFor();
await add.waitFor();
await page.clock.runFor(12000);
check(!(await cant.isVisible()), 'Try again opens it, and the message goes');
check(ctx.pages().length === 1, 'nothing opens in the browser');
check(!errors.length, `no errors ${errors.join('; ')}`);
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
