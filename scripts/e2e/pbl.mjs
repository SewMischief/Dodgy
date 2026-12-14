// Plan B step 5 (PBLeagues numbers as a label), on the built app (run after `npm run build`):
//   node scripts/e2e/pbl.mjs [--device="Pixel 7"]
// Library › a team: the team number and a player's number save; only a player's first 5 digits are kept;
// search finds them; a second team with the same number asks first, and "They're different" stops asking;
// keeping one merges them (tournaments point at the kept one) and Your profile › Undo a data move puts it back;
// two people with the same number merge into one Dodgy ID.
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPad Pro 11')], serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const db = () =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const o = indexedDB.open('keyval-store');
        o.onsuccess = () => {
          const s = o.result.transaction('keyval').objectStore('keyval');
          const ks = s.getAllKeys();
          const vs = s.getAll();
          vs.onsuccess = () => done(Object.fromEntries(ks.result.map((k, i) => [k, vs.result[i]])));
        };
      }),
  );
const rail = (label) => page.evaluate((l) => [...document.querySelectorAll('.side-rail button')].find((b) => b.textContent.trim() === l)?.click(), label);
const openTeam = async (name) => {
  await page.locator('.lib-row', { hasText: name }).first().click();
  await page.waitForSelector('text=Team name');
};
const save = async () => {
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(600);
};
const back = () => page.getByRole('button', { name: '‹ All teams' }).click();

await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.waitForTimeout(2500); // startup steps (Library, IDs)
await rail('Library');
await page.waitForSelector('.lib-row');
const names = await page.locator('.lib-row b').allTextContents();
const [A, B, C] = names.filter((n) => !n.startsWith('★')).slice(0, 3);
console.log('  teams:', A, '|', B, '|', C);

// 1. Team A: its number, and a player's number typed in full.
await openTeam(A);
await page.getByPlaceholder('Team number').fill('T-4410');
await page.locator('.lib-players button').first().click();
await page.getByPlaceholder('First 5 digits').fill('12345-6789');
check((await page.getByPlaceholder('First 5 digits').inputValue()) === '12345', 'a player number shows only its first 5 digits');
await page.getByRole('button', { name: 'Done' }).click();
await save();
let m = await db();
const libA = m['library:teams'].find((t) => t.name === A);
const pA = libA.players.find((p) => p.pbl);
check(libA.pbl === '4410' && pA?.pbl === '12345', `the team and player numbers saved (${libA.pbl}, ${pA?.pbl})`);
check(!JSON.stringify(m).includes('6789'), 'the last 4 digits are stored nowhere on the device');
const tourA = m['track:tournaments'].flatMap((t) => t.teams).filter((t) => t.lib === libA.id);
await back();

// 2. Search finds a number.
await page.getByPlaceholder(/Search teams/).fill('441');
check((await page.locator('.lib-row').count()) === 1, 'search by team number finds the team');
await page.getByPlaceholder(/Search teams/).fill('1234');
check((await page.locator('.lib-row', { hasText: A }).count()) === 1, 'search by player number finds the team');
await page.getByPlaceholder(/Search teams/).fill('');

// 3. Team B with the same number: asked, "They're different", and not asked again.
await openTeam(B);
await page.getByPlaceholder('Team number').fill('4410');
await save();
check(await page.getByText('Same team?').isVisible(), 'a second team with the same number asks first');
await page.getByRole('button', { name: 'They’re different' }).click();
await page.getByPlaceholder('City').fill('Somewhere');
await save();
check(!(await page.getByText('Same team?').isVisible()), '"They’re different" stops the question');
await back();

// 4. Team C with the same number: keep A, and C folds into it.
await openTeam(C);
const libC = (await db())['library:teams'].find((t) => t.name === C);
await page.getByPlaceholder('Team number').fill('4410');
await save();
await page.locator('.merge-card', { hasText: A }).getByRole('button', { name: 'Keep this one' }).click();
await page.waitForTimeout(800);
m = await db();
const lib = m['library:teams'];
const linked = m['track:tournaments'].flatMap((t) => t.teams);
check(!lib.some((t) => t.id === libC.id) && lib.some((t) => t.id === libA.id), `keeping ${A} folds ${C} into it`);
check(!linked.some((t) => t.lib === libC.id) && linked.filter((t) => t.lib === libA.id).length >= tourA.length, 'tournaments now point at the kept team');
check(!!m['backup:last-merge'], 'a copy was kept first');
const libSize = lib.length;

// 5. Undo the merge from Your profile.
await page.evaluate(() => document.querySelector('.side-rail .rail-logo-btn')?.click());
await page.getByText('Undo a data move').click();
const row = page.locator('.arc-move', { hasText: 'Merged' });
check(await row.isVisible(), 'Your profile lists the last merge');
await row.getByRole('button', { name: /Undo/ }).click();
await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Undo', exact: true }).click()]);
await page.waitForSelector('.app-shell');
m = await db();
check(m['library:teams'].length === libSize + 1 && m['library:teams'].some((t) => t.id === libC.id), 'Undo brings the other team back');
check(m['track:tournaments'].flatMap((t) => t.teams).some((t) => t.lib === libC.id), 'and its tournaments point at it again');

// 6. Two people with the same number: keep one Dodgy ID.
await rail('Library');
await page.waitForSelector('.lib-row');
await openTeam(B);
await page.locator('.lib-players button').first().click();
await page.getByPlaceholder('First 5 digits').fill('12345');
await page.getByRole('button', { name: 'Done' }).click();
await save();
// ${C} still has the same team number as ${B}: that's asked first.
check(await page.getByText('Same team?').isVisible(), 'the team question comes first');
await page.getByRole('button', { name: 'They’re different' }).click();
check(await page.getByText('Same person?').waitFor({ timeout: 3000 }).then(() => true, () => false), 'a second person with the same number asks first');
await page.locator('.merge-card', { hasText: A }).getByRole('button', { name: 'Keep this one' }).click();
await page.waitForTimeout(800);
m = await db();
const keepPid = m['library:teams'].find((t) => t.id === libA.id).players.find((p) => p.pbl === '12345');
const other = m['library:teams'].find((t) => t.name === B).players.find((p) => p.pbl === '12345');
check(!!keepPid && (other.pid ?? other.id) === (keepPid.pid ?? keepPid.id), 'both roster spots now share one Dodgy ID');
check(errors.length === 0, `no page errors${errors.length ? ': ' + errors[0] : ''}`);

await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
