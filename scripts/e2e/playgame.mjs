// Play (Dec 25) from inside the app: the first-person game on the field you're on (src/play). On the built apps, after both builds:
//   node scripts/e2e/playgame.mjs [--field] [--device="iPhone 15"] [--shots=/some/folder]
// Opens from the field's Play button, takes the theme and the field as they are, puts the field's own 3D away meanwhile, plays by
// touch, closes back to the same spot, and leaves every saved field exactly as it was. --field checks Field Day instead of Dodgy,
// where Play on Home goes straight to the game.
// What happens inside the game has its own checks in scripts/e2e/play.
import { chromium, devices, dist, fieldDist, gameIn, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
const fieldDay = process.argv.includes('--field');
let failures = 0;
const server = await serveDist(undefined, { dir: fieldDay ? fieldDist : dist });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

/** Every saved thing in the app's own storage, as text. */
const saved = (page) =>
  page.evaluate(async (name) => {
    const db = await new Promise((r) => { const q = indexedDB.open(name); q.onsuccess = () => r(q.result); });
    const s = db.transaction('keyval').objectStore('keyval');
    const all = (q) => new Promise((r) => { q.onsuccess = () => r(q.result); });
    const [keys, values] = [await all(s.getAllKeys()), await all(s.getAll())];
    return JSON.stringify(keys.map((k, i) => [k, values[i]]).filter(([k]) => /^layout/.test(k)));
  }, fieldDay ? 'dodgy-field' : 'keyval-store');

async function run(device) {
  const ok = (v, m) => {
    console.log(`${v ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!v) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(25000);
  page.on('pageerror', (e) => ok(false, 'page error: ' + e.message));
  const asked = [];
  page.on('request', (r) => asked.push(new URL(r.url()).pathname));
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${device.replace(/\W+/g, '-')}-${n}.jpg`, type: 'jpeg', quality: 80 });
  const bubble = async (name) => {
    await page.click('.sandbox .dm-btn:visible');
    await page.locator('.dm-bubble', { hasText: name }).click();
  };

  await page.goto(server.url);
  if (!fieldDay) {
    await page.waitForSelector('.app-shell');
    await page.evaluate(() => {
      localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'shelf' }));
      sessionStorage.setItem('dodgy:open', '1');
    });
    await page.reload();
  }
  await page.waitForSelector(':is(.fh-hero, .field-start)');
  await page.locator(':is(.fh-hero, .field-start)').getByText('Walk', { exact: true }).click();
  // The field's menu opens with it: tap beside it.
  await page.click('.fm-dim');
  await page.waitForSelector('.view3d canvas');
  await page.waitForTimeout(1200);
  await page.keyboard.down('w');
  await page.waitForTimeout(1500);
  await page.keyboard.up('w');
  await page.waitForTimeout(800);
  await shot('walk-before');
  ok(!asked.some((p) => /play\.html|\/game-/.test(p)), 'nothing of the game loads before Play');
  const before = await saved(page);

  // The menu's bar covers the top of the 3D. Chrome then left as much black along the bottom, while the bar was fully solid.
  await page.click('.sandbox .dm-btn:visible');
  await page.waitForTimeout(1200);
  const { width, height } = page.viewportSize();
  const corner = (await page.screenshot({ clip: { x: width - 30, y: height - 30, width: 20, height: 20 } })).toString('base64');
  const light = await page.evaluate(async (png) => {
    const c = new OffscreenCanvas(20, 20).getContext('2d');
    c.drawImage(await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), 0, 0);
    return Math.max(...c.getImageData(0, 0, 20, 20).data.filter((_, i) => i % 4 < 3));
  }, corner);
  ok(light > 40, `the field is drawn to the bottom while the menu is open (${light})`);
  await page.mouse.click(width - 40, height / 2);
  await page.waitForSelector('.fm-backdrop', { state: 'detached' });

  await bubble('Play');
  const t = Date.now();
  const frame = await gameIn(page);
  console.log(`     ${device}: open in ${((Date.now() - t) / 1000).toFixed(1)} s here`);
  ok(!(await page.locator('.view3d').count()), 'the field’s own 3D is put away while the game is open');
  const whole = await page.locator('.play-game iframe').boundingBox();
  const screen = page.viewportSize();
  ok(whole.width === screen.width && whole.height === screen.height, 'it fills the screen');
  const name = await frame.locator('#ln').innerText();
  ok(JSON.parse(before).some(([, l]) => l?.name === name) || /World Cup/.test(name), `it opens on the field you were on (${name})`);
  await frame.waitForFunction(() => document.fonts.check('16px Lexend'));
  const looks = await frame.evaluate(() => [getComputedStyle(document.getElementById('play')).backgroundColor, getComputedStyle(document.body).fontFamily]);
  const want = await page.evaluate(() => { const b = document.createElement('i'); b.style.background = 'var(--primary-bg)'; document.body.append(b); const c = getComputedStyle(b).backgroundColor; b.remove(); return c; });
  ok(looks[0] === want && /Lexend/.test(looks[1]), 'its Play button has the theme’s color, in Lexend');
  ok(!(await page.locator('.play-close').count()), 'only the game’s own Close is there');
  await shot('menu');

  await frame.locator('#play').tap();
  await page.waitForTimeout(5500);
  const phone = /iPhone/.test(device);
  const seen = {};
  for (const id of ['bF', 'bZ', 'bL', 'bD', 'bP', 'vb', 'bR', 'pause', 'mini']) seen[id] = await frame.locator('#' + id).isVisible();
  ok(seen.bF && seen.bZ && seen.bR && seen.pause && seen.mini, 'Shoot, Zoom, paint, Pause, and the minimap are on screen');
  ok(['bL', 'bD', 'bP', 'vb'].every((id) => seen[id] !== phone), phone ? 'Crouch, Dive, Post Up, and View start hidden' : 'Crouch, Dive, Post Up, and View are there');
  await shot('play');
  await frame.locator('#pause').tap();
  await frame.locator('#card').waitFor();
  await shot('pause');
  ok(/Quit\s*Settings\s*View/.test(await frame.locator('#nav').innerText()), 'the logo opens Pause, with Quit, Settings, and View beside it');
  await frame.locator('#nav button', { hasText: 'Quit' }).tap();
  await frame.locator('#leave').tap();
  await page.waitForSelector('.play-game', { state: 'detached' });
  await page.waitForSelector('.view3d canvas');
  await page.waitForTimeout(2500);
  await shot('walk-after');
  ok(true, 'Close goes back to the field');
  ok((await saved(page)) === before, 'every saved field is exactly as it was');
  const kept = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('fps')));
  ok(kept.every((k) => k.startsWith((fieldDay ? 'dodgy-field:' : '') + 'dodgy:fps:')), 'the game’s settings are kept under the app’s own names: ' + kept.join(', '));

  // The round buttons beside the logo leave the game and go there, as in the app's own menu.
  for (const [to, there] of [['plan', '.dm-bubble[aria-pressed="true"]:has-text("Plan")'], ['home', fieldDay ? '.field-start' : '.start-modes']]) {
    await bubble('Play');
    await (await gameIn(page)).locator(`[data-go=${to}]`).tap();
    await page.waitForSelector('.play-game', { state: 'detached' });
    if (to === 'plan') await page.click('.sandbox .dm-btn:visible');
    await page.waitForSelector(there);
    ok(true, `its ${to} button goes there`);
    if (to === 'plan') await page.click('.sandbox .dm-btn:visible');
  }
  await ctx.close();
}

/** Play on Field Day's Home goes straight to the game: the field's own screen loads after it, and the game's buttons go to that screen. */
async function fromHome(device) {
  const ok = (v, m) => {
    console.log(`${v ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!v) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.addInitScript(() => addEventListener('message', (e) => e.data?.play === 'open' && (window.openAt = performance.now())));
  const page = await ctx.newPage();
  page.setDefaultTimeout(25000);
  page.on('pageerror', (e) => ok(false, 'page error: ' + e.message));
  await page.goto(server.url);
  await page.waitForSelector('.field-start');
  const before = await saved(page);
  const play = () => page.locator('.start-mode', { hasText: 'Play' }).tap();
  await play();
  await gameIn(page);
  await page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => /\/Editor-/.test(r.name)));
  const first = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.startTime < window.openAt).map((r) => r.name.split('/').pop()));
  ok(!first.some((f) => /^(Editor|View3D)-/.test(f)), 'Play on Home opens the game with nothing of the field’s own screen loaded first');
  for (const [to, name] of [['make', 'Build'], ['walk', 'Walk'], ['plan', 'Plan'], ['home', '']]) {
    if (to !== 'make') await play();
    await (await gameIn(page)).locator(`[data-go=${to}]`).tap();
    await page.waitForSelector('.play-game', { state: 'detached' });
    if (to !== 'home') {
      await page.click('.sandbox .dm-btn:visible');
      await page.waitForSelector(`.dm-bubble[aria-pressed="true"]:has-text("${name}")`);
      await page.locator('.dm-bubble', { hasText: 'Home' }).click();
    }
    await page.waitForSelector('.field-start');
    ok(true, `from there, its ${to} button goes to ${name || 'Home'}`);
  }
  ok((await saved(page)) === before, 'and every saved field is exactly as it was');
  await ctx.close();
}

/** The game's files can't load (no internet and nothing stored, or a bad moment): the app's own Close still gets you out. */
async function stuck(device, files, what) {
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(server.url);
  if (!fieldDay) {
    await page.waitForSelector('.app-shell');
    await page.evaluate(() => {
      localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'shelf' }));
      sessionStorage.setItem('dodgy:open', '1');
    });
    await page.reload();
  }
  await page.locator(':is(.fh-hero, .field-start)').getByText('Walk', { exact: true }).click();
  await page.click('.fm-dim');
  await page.waitForSelector('.view3d canvas');
  await page.route(files, (r) => r.abort());
  await page.click('.sandbox .dm-btn:visible');
  await page.locator('.dm-bubble', { hasText: 'Play' }).click();
  await page.locator('.play-close').tap();
  await page.waitForSelector('.play-game', { state: 'detached' });
  await page.waitForSelector('.view3d canvas');
  console.log(`PASS: ${device}: ${what}, and Close still goes back to the field`);
  await ctx.close();
}

for (const [files, what] of [['**/assets/play-*.js', 'the game’s page can’t start'], ['**/assets/game-*.js', 'the game can’t load']])
  await stuck(arg('device', 'iPhone 15'), files, what).catch((e) => { failures++; console.log(`FAIL: ${what}: ${e.message.split('\n')[0]}`); });
if (fieldDay) await fromHome(arg('device', 'iPhone 15 landscape')).catch((e) => { failures++; console.log(`FAIL: Play on Home: ${e.message.split('\n').slice(0, 3).join(' ')}`); });
for (const d of arg('device') ? [arg('device')] : ['iPhone 15', 'iPad Pro 11 landscape']) await run(d).catch((e) => { failures++; console.log(`FAIL: ${d}: ${e.message.split('\n').slice(0, 3).join(' ')}`); });
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
