// The team's bunker logos on the built app (run after `npm run build`), against a stand-in for the team's app (teamLogoShelf.mjs):
//   node scripts/e2e/teamlogos.mjs [--device="iPad Pro 11"] [--shots=/some/folder]
import { chromium, devices, serveDist } from './serve.mjs';
import { teamLogoShelf } from './teamLogoShelf.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const headers = { 'access-control-allow-origin': server.url.slice(0, -1), 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET, PUT, DELETE', 'access-control-allow-headers': 'content-type' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const team = teamLogoShelf();
const answer = async (who, method, url, body) => team.answer(who, method, url, body);

async function phone(who) {
  const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')], deviceScaleFactor: Number(arg('scale', 1)), serviceWorkers: 'block' });
  const d = { signal: true };
  await ctx.route('https://logistics.sewmischief.com/**', async (r) => {
    const q = r.request();
    if (!d.signal) return r.abort();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (!new URL(q.url()).pathname.startsWith('/api/logos')) return r.fulfill({ status: 404, json: { error: 'Not found.' }, headers });
    if (q.method() === 'PUT' && d.slow) await new Promise((go) => setTimeout(go, d.slow));
    if (d.signal === 'gone') return r.abort();
    const a = await answer(who, q.method(), q.url(), q.postData() ?? undefined);
    return r.fulfill({ status: a.status, json: a.body, headers });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  await ctx.addInitScript(() => localStorage.getItem('team-plans') ?? localStorage.setItem('team-plans', '1'));
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  const B = (name) => page.getByRole('button', { name, exact: true });
  return Object.assign(d, {
    page, B,
    async logos() {
      await page.evaluate(() => { localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'shelf' })); sessionStorage.setItem('dodgy:open', '1'); });
      await page.reload();
      await page.locator('.fh-hero').getByText('Walk', { exact: true }).click();
      await page.click('.fm-dim');
      await page.waitForTimeout(1200);
      await page.locator('.dm-btn:visible').first().click();
      if (!(await B('Logos').isVisible())) await B('Options').click();
      await B('Logos').click();
      await page.waitForTimeout(800);
    },
    async add(name) {
      const png = await page.evaluate((word) => {
        const c = Object.assign(document.createElement('canvas'), { width: 900, height: 400 });
        const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 400);
        x.fillStyle = '#062'; x.fillRect(100, 60, 700, 280);
        x.fillStyle = '#fff'; x.font = '900 150px sans-serif'; x.textAlign = 'center'; x.fillText(word, 450, 255);
        return c.toDataURL('image/png').split(',')[1];
      }, name.toUpperCase());
      await page.setInputFiles('input[type=file][accept="image/*"][hidden]', { name: name + '.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
      await page.waitForSelector('.lg-seen img');
      await page.waitForTimeout(1200);
    },
    tile: (name) => page.locator(`.lg-tile[aria-label="${name}"]`),
    note: () => page.locator('.lg-note').first().textContent(),
    shot: async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); },
  });
}

try {
  const [coach, player] = await Promise.all([phone({ id: 'c', name: 'Casey', level: 'game' }), phone({ id: 'p', name: 'Pat', level: 'send' })]);
  await Promise.all([coach.logos(), player.logos()]);

  await player.add('mine');
  check((await player.B('Save').isVisible()) && !(await player.B('Whole team').isVisible()), 'someone without the Game plan level only saves on their device');
  await player.B('Save').click();
  await player.tile('mine').waitFor();

  await coach.add('acme');
  await coach.shot('team-add');
  await coach.B('Whole team').click();
  await coach.tile('acme').waitFor();
  check((await coach.tile('acme').getAttribute('aria-pressed')) === 'true', 'a sent logo joins your own mix');
  await coach.B('Edit added logos').click();
  await coach.tile('acme').click();
  check(await coach.page.getByText('The whole team has it, from Casey.').isVisible(), 'it says the team has it');
  await coach.shot('team-mine');
  await coach.page.getByRole('button', { name: '‹ Logos' }).click();

  coach.signal = false;
  await coach.add('late');
  await coach.B('Whole team').click();
  await coach.tile('late').waitFor();
  check(/only\. .*signal/.test(await coach.note()), 'with no signal it stays here, and says so');
  coach.signal = true;
  await coach.B('Edit added logos').click();
  await coach.tile('late').click();
  await coach.shot('team-send');
  await coach.B('Send to the whole team').click();
  await coach.B('Edit added logos').waitFor();

  await player.logos();
  check((await player.tile('acme').isVisible()) && (await player.tile('late').isVisible()) && (await player.tile('mine').isVisible()), 'a teammate gets both, and keeps their own');
  check((await player.tile('acme').getAttribute('aria-pressed')) === 'false', 'unchecked until they pick it');
  await player.tile('acme').click();
  await player.page.waitForTimeout(900);
  await player.shot('team-got');
  await player.B('Edit added logos').click();
  check(!(await player.tile('acme').isVisible()) && (await player.tile('mine').isVisible()), 'and can’t remove the team’s');

  // Bad signal: what you check while a logo is still sending stays checked, and you stay where you are.
  coach.slow = 5000;
  await coach.add('slowpoke');
  await coach.B('Whole team').click();
  await coach.page.getByRole('button', { name: '‹ Logos' }).click();
  await coach.tile('DBS').click();
  await coach.tile('Kinetic').click();
  await coach.B('Edit added logos').click();
  await coach.page.waitForTimeout(6000);
  check(await coach.B('Done').isVisible(), 'a logo that finishes sending leaves you on the page you went to');
  await coach.B('Done').click();
  const on = await Promise.all(['DBS', 'Kinetic', 'slowpoke'].map((n) => coach.tile(n).getAttribute('aria-pressed')));
  check(on.join() === 'true,true,true', `logos checked while one is sending stay checked (${on})`);

  // Left for Home and back on the same field while one sends: that field's checks stay, saved and on screen.
  const savedOn = () => coach.page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const s = o.result.transaction('keyval').objectStore('keyval');
      const [k, v] = [s.getAllKeys(), s.getAll()];
      v.onsuccess = () => done(v.result.find((_, i) => String(k.result[i]).startsWith('logos:'))?.on.length);
    };
  }));
  const menu = () => coach.page.locator('.dm-btn:visible').first().click();
  const openList = async () => {
    await menu();
    if (!(await coach.B('Logos').isVisible())) await coach.B('Options').click();
    await coach.B('Logos').click();
  };
  const was = await savedOn();
  coach.slow = 9000;
  await coach.add('homebody');
  const sent = coach.page.waitForResponse((r) => r.request().method() === 'PUT');
  await coach.B('Whole team').click();
  await menu(); // closes it
  await menu();
  await coach.page.locator('.dm-bubble', { hasText: 'Home' }).click();
  await coach.page.getByRole('button', { name: 'Field', exact: true }).click();
  await coach.page.locator('.fm-dim').waitFor(); // the field again
  await openList();
  await coach.tile('Findlay').click();
  await coach.tile('Planet Eclipse').click();
  await sent;
  await coach.page.waitForTimeout(1000);
  check((await savedOn()) === was + 3, `leaving the field and coming back while one sends keeps every check saved (${await savedOn()} of ${was + 3})`);
  check((await coach.tile('homebody').getAttribute('aria-pressed')) === 'true', 'and the sent one is checked on screen too');
  await coach.B('Undo').click();
  check((await savedOn()) === was + 2, 'Undo takes back only that one');

  // It fails after the menu is closed: Logos stays shut, and a note still says so.
  coach.slow = 3000;
  await coach.add('nope');
  await coach.B('Whole team').click();
  coach.signal = 'gone';
  await menu();
  await coach.page.locator('.lg-seen').waitFor({ state: 'detached' });
  const note = await coach.page.locator('.toast', { hasText: 'on this device only' }).waitFor({ timeout: 8000 }).then(() => true, () => false);
  check(note, 'a send that fails after the menu is closed still says so');
  await coach.shot('team-late-note');
  coach.signal = true;
  coach.slow = 0;
  await menu();
  check((await coach.page.locator('.lg-grid').count()) === 0, 'and Logos doesn’t open by itself');

  // The same from Edit added logos, when it does go.
  await menu();
  await openList();
  await coach.B('Edit added logos').click();
  await coach.tile('nope').click();
  coach.slow = 2000;
  const went = coach.page.waitForResponse((r) => r.request().method() === 'PUT');
  await coach.B('Send to the whole team').click();
  await menu();
  await went;
  coach.slow = 0;
  await coach.page.waitForTimeout(1000);
  await menu();
  check((await coach.page.locator('.lg-grid').count()) === 0, 'nor after one that goes');
  await menu();
  await openList();

  await coach.B('Edit added logos').click();
  await coach.tile('acme').click();
  await coach.B('Remove for everyone').click();
  await coach.B('Tap again to remove it for everyone').click();
  await coach.B('Edit added logos').waitFor();
  check(!(await coach.tile('acme').isVisible()), 'removed here');
  await player.logos();
  check(!(await player.tile('acme').isVisible()) && (await player.tile('late').isVisible()) && (await player.tile('mine').isVisible()), 'and on the teammate’s, with the rest still there');
} catch (e) {
  check(false, e.message.split('\n').slice(0, 4).join(' '));
}
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All good');
process.exit(failures ? 1 : 0);
