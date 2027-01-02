// Logos on the bunkers (Goldy, Dec 29), on the built app (run after `npm run build`):
//   node scripts/e2e/logos.mjs [--field] [--device="iPhone 15"] [--shots=/some/folder]
// Checked in the list, mixed over the field, picked for one bunker by a tap, undone, added from a picture, worn in Play, and
// kept after a reload. --field checks Field Day (after `npm run build:field`): our set logos only, no + Add.
import { chromium, devices, dist, fieldDist, gameIn, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
const fieldDay = process.argv.includes('--field');
let failures = 0;
const ok = (v, m) => {
  console.log(`${v ? 'PASS' : 'FAIL'}: ${m}`);
  if (!v) failures++;
};
const server = await serveDist(undefined, { dir: arg('dir', fieldDay ? fieldDist : dist) });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...devices[arg('device', 'iPad Pro 11')], deviceScaleFactor: +arg('scale', 1), serviceWorkers: 'block' });
const page = await ctx.newPage();
page.setDefaultTimeout(12000);
page.on('pageerror', (e) => ok(false, 'page error: ' + e.message));
const asked = [];
page.on('request', (r) => asked.push(new URL(r.url()).pathname));
const snap = async (n) => shots && (await page.waitForTimeout(500), await page.screenshot({ path: `${shots}/${n}.png` }));
const B = (name) => page.getByRole('button', { name, exact: true });
const saved = (key) =>
  page.evaluate(([db, key]) => new Promise((done) => {
    const o = indexedDB.open(db);
    o.onsuccess = () => {
      const s = o.result.transaction('keyval').objectStore('keyval');
      const [k, v] = [s.getAllKeys(), s.getAll()];
      v.onsuccess = () => done(v.result.filter((_, i) => String(k.result[i]).startsWith(key)));
    };
  }), [fieldDay ? 'dodgy-field' : 'keyval-store', key]);
const picks = async () => (await saved('logos:'))[0];
const menu = async () => {
  await page.locator('.dm-btn:visible').first().click();
  await page.waitForSelector('.fm-sheet');
};

await page.goto(server.url);
if (!fieldDay) {
  await page.waitForSelector('.app-shell');
  await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'shelf' })));
  await page.evaluate(() => sessionStorage.setItem('dodgy:open', '1'));
  await page.reload();
}
await page.waitForSelector(':is(.fh-hero, .field-start)');
await page.locator(':is(.fh-hero, .field-start)').getByText('Walk', { exact: true }).click();
await page.click('.fm-dim');
await page.waitForSelector('.view3d canvas');
await page.waitForTimeout(1500);
ok(!asked.some((p) => /logos\//.test(p)), 'no logo loads on a field without any');

await menu();
if (!(await B('Logos').isVisible())) await B('Options').click();
await B('Logos').click();
ok((await page.locator('.lg-tile').count()) === (fieldDay ? 11 : 12), 'the list has our 11 logos' + (fieldDay ? ', and no + Add' : ' and + Add'));
// The worn kit (Goldy, Dec 29): on with one tap, with DBS logos, and Undo and Normal take it off.
ok((await B('Normal').getAttribute('aria-pressed')) === 'true' && !asked.some((p) => /bunker-wear/.test(p)), 'the bunkers start normal, and the wear picture waits');
await B('Worn DBS').click();
await page.waitForTimeout(1500);
ok((await picks())?.kit === 'dbs' && !(await picks()).on.length, 'the worn kit is saved, with no logos checked by hand');
ok(asked.some((p) => /bunker-wear/.test(p)) && asked.some((p) => /logos\/dbs/.test(p)), 'it loads the wear picture and the DBS logo');
await snap('kit');
await B('Undo').click();
await page.waitForTimeout(300);
ok(!(await picks())?.kit, 'Undo takes the kit off');
await B('Redo').click();
await B('Normal').click();
await page.waitForTimeout(700);
ok((await picks())?.kit === 'normal', 'and so does Normal, which is kept');
await snap('normal');
await B('Check all').click();
await page.waitForTimeout(700);
ok((await picks())?.on.length === 11, 'Check all is saved');
await snap('list');

// A tap on a bunker, straight through beside the open list.
const { width, height } = page.viewportSize();
let hit = false;
for (const [x, y] of [[0.75, 0.62], [0.8, 0.55], [0.7, 0.7], [0.85, 0.5], [0.9, 0.6], [0.8, 0.75], [0.6, 0.55], [0.95, 0.52]]) {
  await page.touchscreen.tap(width * x, height * y);
  await page.waitForTimeout(250);
  if (await page.getByRole('button', { name: '‹ Logos' }).isVisible()) {
    hit = true;
    if (await B('DBS').isVisible()) break;
    await page.getByRole('button', { name: '‹ Logos' }).click();
  }
}
ok(hit, 'a tap on a bunker opens its own card');
await B('DBS').click();
await page.waitForTimeout(400);
ok(Object.values((await picks()).own)[0] === 'dbs', 'its own logo is saved');
await snap('bunker');
await B('Undo').click();
await page.waitForTimeout(300);
ok(Object.keys((await picks()).own).length === 0, 'Undo takes it back');
await B('Redo').click();
await page.waitForTimeout(300);
ok(Object.values((await picks()).own)[0] === 'dbs', 'Redo puts it on again');
await page.getByRole('button', { name: '‹ Logos' }).click();

if (!fieldDay) {
  // A black ring with a white middle, on white: the outside clears, and the middle stays.
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 500;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 900, 500);
    x.fillStyle = '#062';
    x.fillRect(150, 100, 600, 300);
    x.fillStyle = '#fff';
    x.font = '900 150px sans-serif';
    x.fillText('ACME', 215, 305);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.setInputFiles('input[type=file][accept="image/*"][hidden]', { name: 'acme-co.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.waitForSelector('.lg-seen img');
  await page.waitForTimeout(1500);
  ok(await page.getByRole('checkbox', { name: 'Clear its background' }).isChecked(), 'a plain background is offered cleared');
  await snap('add');
  await B('White').click();
  await B('Nothing').click();
  await page.waitForTimeout(600);
  await B('Save').click();
  await page.waitForSelector('.lg-grid');
  const [mine] = await saved('logo:');
  ok(mine?.name === 'acme co' && mine.url.startsWith('data:image/') && Math.abs(mine.w / mine.h - 2) < 0.05, `the added logo is trimmed and saved (${mine?.w}x${mine?.h}, ${Math.round((mine?.url.length ?? 0) / 1365)} KB)`);
  ok((await picks()).on.includes(mine.id), 'and it joins the mix');
  await B('Edit added logos').click();
  await page.locator('.lg-tile').first().click();
  await snap('mine');
  await page.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Tap again to remove it' }).click();
  await page.waitForTimeout(500);
  ok((await saved('logo:')).length === 0, 'a removed logo is gone, and nothing breaks');
}
await page.locator('.dm-btn:visible').first().click();
await page.waitForTimeout(300);
await page.touchscreen.tap(width * 0.8, height * 0.6);
ok(!(await page.locator('.fm-sheet').isVisible()), 'with the menu closed, a tap on a bunker is a plain tap again');
await snap('walk');

await page.reload();
// Field Day opens right on the field you left.
await page.waitForSelector('.fh-hero, .field-start, .sandbox .dm-btn');
if (await page.locator(':is(.fh-hero, .field-start)').isVisible()) await page.locator(':is(.fh-hero, .field-start)').getByText('Walk', { exact: true }).click();
if (await page.locator('.fm-dim').isVisible()) await page.click('.fm-dim');
await page.waitForTimeout(2500);
ok((await picks()).on.length >= 11, 'the logos are still there after a reload');
await snap('reload');
await page.locator('.dm-btn:visible').first().click();
await page.locator('.dm-bubble', { hasText: 'Play' }).click();
const game = await gameIn(page);
await page.waitForTimeout(2500);
ok(asked.filter((p) => /logos\/dbs/.test(p)).length > 1, 'Play loads the logos it needs');
if (shots) await page.screenshot({ path: `${shots}/play.png` });
ok((await game.locator('#segs3 .nt').first().textContent()) === 'This field is set to Normal in Build.', 'Play keeps a field Normal when Build says so');
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All good');
process.exit(failures ? 1 : 0);
