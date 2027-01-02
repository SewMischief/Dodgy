// The device takes the 3D away while another app is in front, as iPads and iPhones can, and gives it back (Dec 29), on the
// built apps (run after `npm run build` and `npm run build:field`):
//   node scripts/e2e/comeback.mjs [folder for screenshots]
// In Dodgy on an iPad and Field Day on an iPhone: the walk, then a paused game, look just like they did without a touch,
// nothing keeps drawing afterward, and the game plays on. Leaving the walk while the 3D is gone doesn't leave Fields a black picture.
import { chromium, devices, fieldDist, gameIn, serveDist } from './serve.mjs';

const shots = process.argv[2];
let failures = 0;
const check = (ok, m, saw = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}${ok ? '' : ' ' + JSON.stringify(saw)}`);
  if (!ok) failures++;
};
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

/** The most any spot changed between two screenshots, from 0 to 255, on a grid of 48 by 24. */
const change = (page, a, b) =>
  page.evaluate(async (pngs) => {
    const [x, y] = await Promise.all(pngs.map(async (png) => {
      const c = new OffscreenCanvas(48, 24).getContext('2d');
      const pic = await (await fetch('data:image/png;base64,' + png)).blob();
      c.drawImage(await createImageBitmap(pic, { resizeWidth: 48, resizeHeight: 24, resizeQuality: 'high' }), 0, 0);
      return c.getImageData(0, 0, 48, 24).data;
    }));
    return Math.max(...x.map((v, i) => Math.abs(v - y[i])));
  }, [a.toString('base64'), b.toString('base64')]);

async function run(app, dir, device) {
  const server = await serveDist(undefined, dir ? { dir } : {});
  const page = await (await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' })).newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => /THREE|shader|WebGL.*error/i.test(m.text()) && m.type() === 'error' && errors.push(m.text()));
  // Counts what's drawn in 3D.
  await page.addInitScript(() => {
    window.__draws = 0;
    const put = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (...a) {
      window.__draws++;
      return put.apply(this, a);
    };
  });

  /** How much `where` (the page, or the game in it) draws in a second. */
  const drawn = (where) =>
    where.evaluate(async () => {
      const a = window.__draws;
      await new Promise((r) => setTimeout(r, 1000));
      return window.__draws - a;
    });
  const still = async (where) => {
    for (let i = 0; i < 20; i++) if (!(await drawn(where))) return true;
    return false;
  };
  /** Takes the 3D away, and gives it back unless `gone`. */
  const drop = (where, gone) =>
    where.locator('canvas[data-engine]').evaluate(async (c, gone) => {
      const x = c.getContext('webgl2').getExtension('WEBGL_lose_context');
      x.loseContext();
      await new Promise((r) => setTimeout(r, 300));
      if (!gone) x.restoreContext();
    }, gone);
  const comeBack = async (where, name) => {
    await still(where);
    const before = await page.screenshot();
    await drop(where);
    await page.waitForTimeout(1500);
    const quiet = await still(where);
    const after = await page.screenshot(shots ? { path: `${shots}/comeback-${app}-${name}.png`.replace(/ /g, '-') } : {});
    const most = await change(page, before, after);
    check(most < 6, `${app}: ${name} looks the same once the 3D is back`, most);
    check(quiet, `${app}: ${name} draws nothing more after that`);
  };

  await page.goto(server.url);
  if (dir) await page.waitForSelector('.field-start'); // its example field is made on the first visit
  await page.evaluate((field) => {
    if (!field) localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } }));
    sessionStorage.setItem('dodgy:open', '1');
  }, !!dir);
  await page.reload();
  // Field Day opens on its shelf, or on the last field.
  if (dir) await page.locator('.fh-hero, .field-start, .sandbox .dm-btn').first().waitFor();
  if (await page.locator(':is(.fh-hero, .field-start)').count()) await page.locator('.start-mode', { hasText: 'Walk' }).first().click();
  const walk = async () => {
    await page.getByRole('button', { name: 'Switch to 3D' }).click();
    await page.waitForSelector('.view3d .hstick');
    await page.waitForTimeout(2500);
  };
  /** Leaves the walk, and returns the picture of it that Fields shows. */
  const leave = async () => {
    await page.getByRole('button', { name: 'Switch to 2D' }).click();
    await page.waitForTimeout(500);
    return page.evaluate(async (name) => {
      const db = await new Promise((r) => (indexedDB.open(name).onsuccess = (e) => r(e.target.result)));
      const all = db.transaction('keyval').objectStore('keyval');
      const [keys, saved] = await Promise.all([all.getAllKeys(), all.getAll()].map((q) => new Promise((r) => (q.onsuccess = () => r(q.result)))));
      return saved[keys.findIndex((k) => String(k).startsWith('fieldview:'))];
    }, dir ? 'dodgy-field' : 'keyval-store');
  };
  await walk();
  await comeBack(page, 'the walk');
  const good = await leave();
  await walk();
  await drop(page, true);
  check(good && (await leave()) === good, `${app}: leaving the walk while the 3D is gone keeps its last picture`);

  await page.locator('.dm-btn:visible').first().click();
  await page.locator('.dm-bubble', { hasText: 'Play' }).click();
  const game = await gameIn(page);
  await game.locator('#play').tap();
  await game.waitForFunction(() => /14:5/.test(document.getElementById('sc').textContent), null, { polling: 200 });
  await game.locator('#pause').tap();
  await comeBack(game, 'a paused game');
  const clock = () => game.locator('#sc').innerText();
  const was = await clock();
  await game.locator('#card button', { hasText: 'Keep playing' }).tap();
  await page.waitForTimeout(2500);
  check((await clock()) !== was, `${app}: the game plays on`, was);
  check(!errors.length, `${app}: no errors`, errors[0]?.slice(0, 200));
  server.close();
}
await Promise.all([run('Dodgy', null, 'iPad Pro 11 landscape'), run('Field Day', fieldDist, 'iPhone 15')]);
await browser.close();
process.exit(failures ? 1 : 0);
