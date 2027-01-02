// What Field Day leaves out to be easy for anyone (Goldy, Jan 2), on the built app (run after `npm run build:field`):
//   node scripts/e2e/fieldhides.mjs [--shots=<folder>] [--dir=<another build>]
// Its menus, tile by tile, on an iPhone and an iPad. What someone set before in a menu that's hidden now isn't drawn, and
// is still saved after a visit, for when that menu is back (src/lib/solo.ts).
import { chromium, devices, fieldDist, openNewField, serveDist, spotOnGlass } from './serve.mjs';

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const shots = arg('shots');
let failures = 0;
const ok = (v, m) => {
  console.log(`${v ? 'PASS' : 'FAIL'}: ${m}`);
  if (!v) failures++;
};
const server = await serveDist(undefined, { dir: arg('dir') ?? fieldDist });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const FIELD = 'example-world-cup-2026';

/** Everything the hidden menus could have saved, as it was before Jan 2, and a lane with its own heights. */
const BEFORE = {
  settings: { sun: { az: 100, el: 12 }, sunShadows2d: true, shadows: true, shot: { height: 5, paint: 4 }, layers: { lane: true } },
  site: { on: '2026-11-11T14:00', north: 0, air: { tempF: 70, rh: 0.5, elevFt: 50, windMph: 25, windFrom: 90 } },
  marks: [{ id: 'w1', layer: 'lane', points: [20, 60, 105, 30] }],
  opps: [{ id: 'o1', x: 110, y: 60, dir: 180, width: 120, pose: 'standing', on: true, color: '#ffd84a' }],
  sim: { x: 30, y: 60, height: 4, tx: 110, ty: 60, th: 4, spread: 2 },
};
/** Field Day's saved things: `change` may alter them in place, and the answer is how they are. */
const saved = (page, change) =>
  page.evaluate(async ([FIELD, change]) => {
    const db = await new Promise((r) => { const q = indexedDB.open('dodgy-field'); q.onsuccess = () => r(q.result); });
    const t = db.transaction('keyval', 'readwrite');
    const s = t.objectStore('keyval');
    const get = (k) => new Promise((r) => { const g = s.get(k); g.onsuccess = () => r(g.result); });
    const [settings = {}, layout, library = []] = [await get('settings'), await get('layout:' + FIELD), await get('library')];
    if (change) {
      s.put({ ...settings, ...change.settings }, 'settings');
      s.put({ ...layout, ...(change.site && { site: change.site }), marks: change.marks }, 'layout:' + FIELD);
      // Every bunker twice as tall, as if typed in the Library.
      if (change.tall) s.put(change.tall, 'library');
      if (change.opps) localStorage.setItem('dodgy:opps:' + FIELD, JSON.stringify(change.opps));
      if (change.sim) localStorage.setItem('dodgy:shot-sim:' + FIELD, JSON.stringify(change.sim));
    }
    await new Promise((r) => { t.oncomplete = r; });
    db.close();
    const { sun, sunShadows2d, shadows, shot } = settings;
    return { settings: { sun, sunShadows2d, shadows, shot }, site: layout.site, library, opps: localStorage.getItem('dodgy:opps:' + FIELD), sim: localStorage.getItem('dodgy:shot-sim:' + FIELD) };
  }, [FIELD, change]);

const open = async (device) => {
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => ok(false, `${device} page error: ${e.message}`));
  await page.goto(server.url);
  await page.waitForSelector('.field-start');
  await page.waitForTimeout(500);
  const wait = (ms = 400) => page.waitForTimeout(ms);
  const menu = async () => {
    if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
    await page.waitForSelector('.fm-sheet');
    await wait();
  };
  const shut = async () => {
    if (await page.locator('.fm-sheet').count()) await page.locator('.dm-btn:visible').first().click();
    await wait();
  };
  return {
    ctx, page, wait, menu, shut,
    say: (v, m) => ok(v, `${device}: ${m}`),
    shot: (n) => shots && page.screenshot({ path: `${shots}/${device.replace(/\W+/g, '-')}-${n}.png` }),
    /** The names in one part of the field's menu, with Overhead View first when it has that. */
    tiles: async (part) => {
      await menu();
      const fold = page.locator('.fm-sec-fold', { hasText: part });
      if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
      await wait();
      const names = await page.locator('.fm-sec', { has: fold }).locator('.fm-tile, .fm-li').allInnerTexts();
      return names.map((t) => t.replace(/\s+/g, ' ').trim()).join(', ');
    },
    mode: async (name) => {
      await menu();
      await page.locator('.dm-bubble', { hasText: name }).click();
      await wait(900);
      await shut();
    },
    dim: async (to) => {
      await shut();
      await page.getByRole('button', { name: 'Switch to ' + to }).click();
      await page.waitForSelector(to === '3D' ? '.view3d canvas' : '.field-wrap canvas');
      await wait(900);
    },
  };
};

const LAYERS = 'Bounce Shots, Shooting Lanes, Breakout Plan, Zones, Labels';
async function menus(device) {
  const { ctx, page, wait, menu, say, shot, tiles, mode, dim } = await open(device);
  const is = (got, want, where) => say(got === want, `${where} has ${got}${got === want ? '' : `, not ${want}`}`);
  await openNewField(page);
  await wait();
  is((await page.locator('.sb-start').allInnerTexts()).map((t) => t.replace(/\s*\n\s*/g, ': ')).join(', '), 'Blank field: Empty regulation field, start placing, Import: A field or a picture someone sent you', 'New field');
  await shot('new-field');
  await page.locator('.sheet .btn[aria-label="Close"]').click();

  await page.locator('.start-mode', { hasText: 'Settings' }).click();
  await wait();
  is((await page.locator('.dm-more .fm-li').allInnerTexts()).map((t) => t.trim()).join(', '), 'Rules, Profile, Theme, Controls, Guide, Refresh site', 'Settings');
  await shot('settings');
  await page.locator('.dm-more .fm-li', { hasText: 'Profile' }).click();
  await page.waitForSelector('.pf-play');
  const rows = (await page.locator('.pf-row').allInnerTexts()).map((t) => t.split('\n')[0].trim());
  say(!rows.some((r) => /shadow|\bsun\b/i.test(r)) && rows.includes('Minimap'), `Profile has no shadow or sun switches (${rows.join(', ')})`);
  await page.locator('.pf-play').scrollIntoViewIfNeeded();
  await shot('profile');
  await menu();
  await page.locator('.dm-bubble', { hasText: 'Home' }).click();
  await page.waitForSelector('.field-start');

  await page.locator('.start-mode', { hasText: 'Build' }).click();
  await page.waitForSelector('.view3d canvas');
  await wait(900);
  is(await tiles('Options'), 'Minimap, Take a picture, Logos', 'Build’s Options');
  await shot('build');
  say((await page.locator('.fm-fold').allInnerTexts()).some((t) => t.startsWith('Trace a picture')) && !(await page.getByText('Underlay').count()), 'the underlay is Trace a picture');
  await page.locator('.fm-fold', { hasText: 'Trace a picture' }).click();
  await wait();
  await shot('trace');

  await mode('Walk');
  say((await page.locator('.view3d-canvas canvas').count()) === 1, 'Walk opens in 3D');
  is(await tiles('Show Layers'), LAYERS, 'Walk in 3D, Show Layers');
  is(await tiles('Options'), 'Player, Minimap, Take a picture, Logos', 'Walk in 3D, Options');
  await shot('walk-3d');
  await dim('2D');
  is(await tiles('Options'), 'Sightlines, Take a picture, Logos', 'Walk in 2D, Options');
  await shot('walk-2d');

  await mode('Plan');
  if (await page.locator('.view3d').count()) await dim('2D');
  is(await tiles('Show Layers'), LAYERS + ', Labels on: All sides, Flip labels', 'Plan in 2D, Show Layers');
  is(await tiles('Options'), 'Sightlines, Take a picture, Logos', 'Plan in 2D, Options');
  await shot('plan-2d');
  await dim('3D');
  is(await tiles('Options'), 'Minimap, Take a picture, Logos', 'Plan in 3D, Options');
  await shot('plan-3d');
  await menu();
  await page.locator('.fm-fold', { hasText: 'Save or send' }).click();
  await wait();
  is((await page.locator('.ss-item b').allInnerTexts()).join(', '), 'Save a copy, Take a picture, Send it all to a friend', 'Save or send');
  await shot('save');
  await ctx.close();
}

/** A picked lane has nothing of Shoot or the heights, and Walk, which could only shoot one, picks none. */
async function lane(device) {
  const { ctx, page, wait, say, shot, mode, dim } = await open(device);
  await saved(page, { settings: BEFORE.settings, marks: BEFORE.marks });
  await page.reload();
  await page.waitForSelector('.field-start');
  await page.locator('.start-mode', { hasText: 'Plan' }).click();
  await page.waitForSelector('.field-wrap canvas');
  await wait(900);
  const tap = async () => {
    // Just out from the shooter: a lane is drawn as an arch, so its middle isn't on the straight line.
    await page.touchscreen.tap(...(await spotOnGlass(page, 21.5, 59.3)));
    await wait();
  };
  await tap();
  const card = page.locator('.mark-card');
  say((await card.count()) === 1, 'a tap on a lane in Plan picks it');
  const parts = (await card.locator('button').allInnerTexts()).map((t) => t.trim()).filter(Boolean).join(', ');
  say(!(await page.locator('.mark-shoot, .mark-heights').count()) && parts === 'Set, + New, Delete', `its card has ${parts}`);
  await shot('lane');
  await dim('3D');
  say((await card.count()) === 1 && !(await page.locator('.mark-shoot, .mark-heights').count()), 'and the same in 3D');
  await shot('lane-3d');
  await page.getByRole('button', { name: 'Set', exact: true }).click();
  await mode('Walk');
  if (await page.locator('.view3d').count()) await dim('2D');
  await tap();
  say(!(await card.count()), 'a tap on it in Walk picks nothing');
  await ctx.close();
}

/** The same field for someone who used every hidden menu before, and for someone new: they look the same. */
async function leftovers(device) {
  const look = async (before) => {
    const { ctx, page, wait, say, shot, mode, dim } = await open(device);
    // Only the lane is drawn in both.
    await saved(page, { settings: { layers: BEFORE.settings.layers }, marks: BEFORE.marks });
    await page.reload();
    await page.waitForSelector('.field-start');
    if (before) {
      // The sizes as they'd be typed in the Library: a brick twice as tall.
      const tall = await page.evaluate(() => [{ id: 'brick', name: 'Brick', edited: true, length: 5, width: 2.5, height: 9 }]);
      await saved(page, { ...BEFORE, tall });
      await page.reload();
      await page.waitForSelector('.field-start');
    }
    const was = await saved(page);
    const pics = {};
    const pic = async (n) => {
      await wait(1500);
      pics[n] = (await page.screenshot()).toString('base64');
      await shot(`${before ? 'before' : 'new'}-${n}`);
    };
    await page.locator('.start-mode', { hasText: 'Plan' }).click();
    await page.waitForSelector('.field-wrap canvas');
    await pic('plan-2d');
    await dim('3D');
    await pic('plan-3d');
    await mode('Build');
    await pic('build');
    await mode('Walk');
    await pic('walk');
    if (before) {
      await page.locator('.dm-btn:visible').first().click();
      await wait();
      await page.locator('.dm-bubble', { hasText: 'Home' }).click();
      await page.waitForSelector('.field-start');
      const now = await saved(page);
      say(JSON.stringify(now) === JSON.stringify(was) && !!now.opps && !!now.sim && !!now.site && !!now.settings.sun, 'all of it is still saved after the visit');
    }
    await ctx.close();
    return pics;
  };
  const [mine, fresh] = [await look(true), await look(false)];
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  for (const n of Object.keys(mine)) {
    const off = await page.evaluate(async ([a, b]) => {
      const px = async (s) => {
        const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob());
        const c = new OffscreenCanvas(i.width, i.height).getContext('2d');
        c.drawImage(i, 0, 0);
        return c.getImageData(0, 0, i.width, i.height).data;
      };
      const [x, y] = [await px(a), await px(b)];
      let n = 0;
      for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 30) n++;
      return (100 * n) / (x.length / 4);
    }, [mine[n], fresh[n]]);
    ok(off < 0.1, `${device}: ${n} looks the same for someone who used the hidden menus before (${off.toFixed(2)}% of it is different)`);
  }
  await ctx.close();
}

const failed = (e) => ok(false, `stopped: ${e.message.split('\n').slice(0, 3).join(' ')}`);
for (const d of ['iPhone 15', 'iPad Pro 11 landscape']) {
  await menus(d).catch(failed);
  await lane(d).catch(failed);
  await leftovers(d).catch(failed);
}
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
