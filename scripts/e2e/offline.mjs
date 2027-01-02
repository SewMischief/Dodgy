// Dodgy with no internet at all (Goldy, Dec 23), on the built app (run after `npm run build`):
//   node scripts/e2e/offline.mjs [--device="iPhone 15"] [--shots=/some/folder]
// Opens Dodgy once with internet, taps Save everything for offline on Your profile, cuts the internet, and then
// opens every section, Play, the physics deck with its films, and the voice listener.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices, dist, gameIn, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')] });
// The team's app is never told about a check.
await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
let errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// The app sends its usage report later if it can't now, so that one isn't an error. Anything else it can't get is.
const USAGE = 'https://logistics.sewmischief.com/api/usage';
page.on('requestfailed', (r) => r.url() !== USAGE && !/ERR_ABORTED/.test(r.failure()?.errorText ?? '') && errors.push('no ' + r.url().replace(server.url, '')));
page.on('response', (r) => r.status() >= 400 && errors.push(r.status() + ' ' + r.url().replace(server.url, '')));
const shot = (n) => shots && page.screenshot({ path: `${shots}/${n}.jpg`, type: 'jpeg', quality: 75 });
/** Opens the app at a saved place, as a reload there would. */
const open = async (place) => {
  await page.evaluate((p) => {
    localStorage.setItem('dodgy:place', JSON.stringify(p));
    sessionStorage.setItem('dodgy:open', '1');
  }, place);
  await page.reload();
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(900);
};

await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.evaluate(() => navigator.serviceWorker.ready);
await open({ name: 'profile' });
const save = page.getByRole('button', { name: /Save everything for offline/ });
if (await save.count()) {
  await save.scrollIntoViewIfNeeded();
  await shot('before');
  await save.click();
  await page.getByText('Everything is saved for offline').waitFor({ timeout: 60000 });
  await shot('saved');
  check(true, 'one tap saves everything');
} else check(false, 'there is a Save everything for offline button');

server.cut();
check(await page.evaluate(() => fetch('./nope-' + Date.now()).then(() => false, () => true)), 'the internet is really cut');
const places = {
  Home: { name: 'start' }, Profile: { name: 'profile' }, Library: { name: 'libhome' }, 'Bunker kits': { name: 'library' }, Rules: { name: 'rules' },
  Teams: { name: 'teams' }, Rosters: { name: 'rosters' }, Archive: { name: 'archive' }, Events: { name: 'home' }, Build: { name: 'layouts' },
  Fields: { name: 'sandbox', open: 'shelf' },
  Scout: { name: 'track', start: { name: 'home' }, title: 'Scout' }, Stats: { name: 'track', start: { name: 'stats' }, title: 'Stats' },
};
for (const [name, place] of Object.entries(places)) {
  errors = [];
  await open(place);
  const text = await page.locator('.app-shell').innerText();
  check(!errors.length && text.trim().length > 20, `${name} opens offline${errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(', ') : ''}`);
}

errors = [];
await open({ name: 'sandbox', open: 'shelf' });
await page.locator('.fh-hero').getByText('Walk', { exact: true }).click();
await page.click('.fm-dim');
await page.waitForSelector('.view3d canvas');
await page.waitForTimeout(1500);
check(!errors.length, `walking a field opens offline${errors.length ? ': ' + errors[0] : ''}`);
// Play, on a field made with no internet.
await open({ name: 'sandbox', open: 'shelf' });
await page.getByRole('button', { name: 'New field' }).click();
await page.getByText('Blank field', { exact: true }).click();
await page.waitForTimeout(1200);
await page.locator('.dm-btn:visible').first().click();
await page.locator('.dm-bubble:visible', { hasText: 'Play' }).click();
const game = await gameIn(page);
await game.locator('#play').tap();
await game.locator('#bF').waitFor();
await page.waitForTimeout(1500);
check(!errors.length, `Play opens offline${errors.length ? ': ' + [...new Set(errors)].join(', ') : ''}`);
await shot('play');

errors = [];
await open({ name: 'libhome' });
await page.getByRole('button', { name: /Physics deck/ }).first().click();
const hero = await page.waitForSelector('.deck-hero img', { timeout: 5000 }).catch(() => null);
check(!!hero, 'the physics deck opens offline');
if (hero) {
  await page.click('.deck-hero');
  let films = 0;
  let good = 0;
  let pics = 0;
  let safe = 0;
  for (;;) {
    // The shadow slides' other picture: flip to dark = safe on the first one, and it stays flipped.
    if (/slides\/24\.webp/.test(await page.locator('.ss-slide img').getAttribute('src'))) {
      await page.locator('button[aria-label="Slideshow menu"]').click();
      await page.getByRole('button', { name: 'Dark = safe' }).click();
    }
    if (/-safe\.webp/.test(await page.locator('.ss-slide img').getAttribute('src'))) safe += await page.locator('.ss-slide img').evaluate((i) => i.decode().then(() => 1, () => 0));
    pics += await page.locator('.ss-slide img').evaluate((i) => i.decode().then(() => 1, () => 0));
    const v = page.locator('.ss-slide video');
    if (await v.count()) {
      films++;
      // This Chromium may not play mp4, so ask for a piece of the file the way Safari does.
      good += await v.evaluate((e) => fetch(e.src, { headers: { range: 'bytes=0-99' } }).then(async (r) => (r.status === 206 && (await r.arrayBuffer()).byteLength === 100 ? 1 : 0), () => 0));
    }
    if (await page.locator('.ss-next').isDisabled()) break;
    await page.click('.ss-next');
  }
  check(pics > 50 && films > 5 && good === films, `every slide (${pics}) and film (${good} of ${films}) is there offline`);
  check(safe === 4, `the shadow slides flip to dark = safe offline (${safe} of 4)`);
}

const workerFile = readdirSync(join(dist, 'assets')).find((f) => f.startsWith('voiceWorker-'));
const heard = await page.evaluate(
  (f) =>
    new Promise((done) => {
      const w = new Worker('./assets/' + f, { type: 'module' });
      w.onerror = () => done('worker did not load');
      w.onmessage = ({ data }) => {
        if (data.type === 'failed') done(data.error);
        if (data.type === 'ready') w.postMessage({ type: 'hear', id: 1, pcm: new Float32Array(16000), hint: [] });
        if (data.type === 'heard') done('ok');
      };
      w.postMessage({ type: 'load', base: new URL('voice/', document.baseURI).href });
    }),
  workerFile,
);
check(heard === 'ok', `the voice listener runs offline (${heard})`);

await browser.close();
process.exitCode = failures ? 1 : 0;
