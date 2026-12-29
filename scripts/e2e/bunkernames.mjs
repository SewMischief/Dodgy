// Bunker names for scouts and strangers (Goldy, Dec 29), on the built app (run after `npm run build`):
//   node scripts/e2e/bunkernames.mjs [--shots=<folder>]
// Scout shows our codes and takes the scout's own names; Plan picks public names; a stranger's link has the field with
// public names and none of our codes, and they can add their own.
import { inflateRawSync } from 'node:zlib';
import { chromium, devices, openMode, openRunningPoint, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const open = async (device) => {
  const page = await (await browser.newContext({ ...devices[device], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' })).newPage();
  page.on('pageerror', (e) => check(false, `${device}: page error: ${e.message}`));
  return page;
};
const pic = async (page, name) => shots && (await page.waitForTimeout(400), await page.screenshot({ path: `${shots}/bunkernames-${name}.png` }));
/** The World Cup 2026 layout, as saved. */
const layoutOf = (page) => page.evaluate(() => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval').get('layout:worldcup-2026').onsuccess = (e) => done(e.target.result));
}));
const texts = (page) => page.evaluate(() => window.Konva.stages.flatMap((s) => s.find('Text').map((t) => t.text().replace('\n', ' '))));

async function scout(device) {
  const page = await open(device);
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(2500);
  // Point every event at the layout that has our codes on it.
  await page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      st.get('track:tournaments').onsuccess = (e) => {
        for (const t of e.target.result) if (t.layoutId) t.layoutId = 'worldcup-2026';
        st.put(e.target.result, 'track:tournaments').onsuccess = () => done();
      };
    };
  }));
  const before = JSON.stringify((await layoutOf(page)).bunkers);
  const [named] = (await layoutOf(page)).bunkers.filter((b) => b.name);
  await openRunningPoint(page, { fresh: true });
  await page.locator('.thumb.start').waitFor();
  await page.waitForTimeout(500);
  check((await texts(page)).filter((t) => t === named.name).length === 2, `${device}: Scout shows our code on both ends`);
  await page.locator('.match-menu-btn').tap();
  await page.getByRole('button', { name: 'Bunker names' }).tap();
  const field = page.locator('.mn-field');
  await field.waitFor();
  await page.waitForTimeout(400);
  const tapBunker = async (b) => {
    const r = await field.boundingBox();
    const up = r.height > r.width;
    const k = up ? Math.min(r.width / 124, r.height / 154) : Math.min(r.width / 160, r.height / 130);
    const [x, y] = up ? [(r.width - 120 * k) / 2 + b.y * k, (r.height + 150 * k) / 2 - b.x * k] : [(r.width - 150 * k) / 2 + b.x * k, (r.height - 120 * k) / 2 + b.y * k];
    await page.touchscreen.tap(r.x + x, r.y + y);
  };
  await tapBunker(named);
  const input = page.locator('.mn-card input');
  await input.waitFor();
  check((await page.locator('.mn-card').innerText()).includes(named.name), `${device}: tapping a bunker shows our code for it`);
  await input.fill('Fridge');
  await pic(page, `scout-add-${device.replace(/\W+/g, '-')}`);
  const box = await page.locator('.mn-card').boundingBox();
  const size = page.viewportSize();
  check(box.x >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height, `${device}: the card fits on screen`);
  await page.getByRole('button', { name: 'Done' }).tap();
  await page.waitForTimeout(300);
  check((await texts(page)).filter((t) => t === 'Fridge').length === 2, `${device}: the scout’s own name shows on both ends`);
  await pic(page, `scout-${device.replace(/\W+/g, '-')}`);
  await page.reload();
  await page.locator('.thumb.start').waitFor();
  await page.waitForTimeout(500);
  const after = await texts(page);
  check(after.includes('Fridge') && after.includes(named.name), `${device}: both names are still there after a reload`);
  check(JSON.stringify((await layoutOf(page)).bunkers) === before, `${device}: the layout and our codes didn’t change`);
  await page.locator('.match-menu-btn').tap();
  await page.locator('summary', { hasText: 'Game settings' }).tap();
  await page.locator('.mm-row', { hasText: 'Bunker names' }).tap();
  check(!(await texts(page)).includes('Fridge'), `${device}: Game settings can hide the names`);
  await page.context().close();
}

async function strangers() {
  const page = await open('iPad Pro 11 landscape');
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(2500);
  await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } })));
  await page.reload();
  await page.waitForTimeout(2000);
  if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
  await page.getByRole('button', { name: 'Add Names' }).click();
  await page.getByRole('tab', { name: 'Public' }).click();
  await page.waitForTimeout(300);
  const layout = await layoutOf(page);
  const codes = [...new Set([...layout.bunkers, ...layout.zones].flatMap((b) => [b.name, b.name2]).filter((n) => n?.trim()).map((n) => n.trim()))];
  check(codes.length > 2, `the layout has codes to keep in (${codes.length})`);
  const seen = await texts(page);
  check(seen.includes('Temple 1') && !codes.some((c) => seen.includes(c)), 'Public shows plain names, and none of our codes');
  const b = layout.bunkers.find((x) => x.name && x.typeId === 'temple');
  // Where that bunker's label is on screen.
  const at = await page.evaluate(() => {
    const t = window.Konva.stages.flatMap((s) => s.find('Text')).find((n) => n.text() === 'Temple\n1');
    const r = t.getStage().container().getBoundingClientRect();
    const box = t.getClientRect();
    return [r.left + box.x + box.width / 2, r.top + box.y + box.height / 2];
  });
  await page.touchscreen.tap(...at);
  const input = page.locator('.inspector input[aria-label="Public name"]');
  await input.fill(`Old ${b.name}`);
  check(/one of our codes/.test(await page.locator('.inspector').innerText()) && (await page.waitForTimeout(1200), !(await layoutOf(page)).bunkers.some((x) => x.pub)), 'a public name with one of our codes in it says so, and is never saved');
  await input.fill('Back temple');
  await pic(page, 'plan-public');
  await page.waitForTimeout(1500);
  const saved = (await layoutOf(page)).bunkers;
  check(saved.filter((x) => x.pub === 'Back temple').length === 2 && saved.find((x) => x.id === b.id).name === b.name, 'the public name is saved on both ends, and our code stays');

  await page.evaluate(() => localStorage.removeItem('dodgy:place'));
  await page.reload();
  await page.waitForTimeout(1500);
  await openMode(page, 'Prep');
  await page.locator('.ev-strip .ev-card', { hasText: 'World Cup 2026' }).click();
  await page.getByRole('button', { name: /Watchers in the stands/ }).click();
  await page.locator('.wq-games button').first().click();
  await page.waitForSelector('.wq-code svg');
  const url = await page.getByRole('link', { name: 'Try it' }).getAttribute('href');
  const sent = inflateRawSync(Buffer.from(url.split('#w=')[1], 'base64url')).toString();
  console.log(`  one-game link with the field: ${url.length} characters`);
  check(sent.includes('Back temple') && !codes.some((c) => sent.toLowerCase().includes(c.toLowerCase())), 'the link has the public name, and none of our codes');

  const fan = await open('iPhone 15');
  await fan.goto(new URL('watch.html#' + url.split('#')[1], server.url).href);
  await fan.locator('.w-game').tap();
  await fan.locator('.w-field svg').waitFor();
  const page0 = await fan.locator('body').innerText();
  const svg = await fan.locator('.w-field svg').textContent();
  check(svg.includes('Backtemple') && svg.includes('Dorito1') && !codes.some((c) => (page0 + svg).toLowerCase().includes(c.toLowerCase().replace(' ', ''))), 'a stranger sees public and plain names, and none of our codes');
  check((await fan.locator('.w-field polygon, .w-field g circle').count()) === layout.bunkers.length, 'every bunker is on their field');
  await fan.getByRole('button', { name: 'Add my own names' }).tap();
  const spot = await fan.locator('.w-field text', { hasText: 'Back' }).first().boundingBox();
  await fan.touchscreen.tap(spot.x + spot.width / 2, spot.y + spot.height);
  await fan.getByLabel(/What do you call Back temple/).fill('Aztec');
  await fan.getByRole('button', { name: 'Done' }).tap();
  await fan.getByRole('button', { name: 'Point starts' }).tap();
  await pic(fan, 'stranger');
  await fan.reload();
  await fan.locator('.w-game').tap();
  await fan.locator('.w-field svg').waitFor();
  check((await fan.locator('.w-field text', { hasText: 'Aztec' }).count()) === 2, 'their own name is on both ends, and still there after a reload');
  check(await fan.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'their page fits the phone’s width');
}

await Promise.all([scout('iPhone 15 Pro landscape'), scout('iPhone 15 Pro'), scout('iPad Pro 11 landscape'), strangers()].map((p) => p.catch((e) => check(false, e.message.split('\n').slice(0, 4).join(' ')))));
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All passed');
process.exit(failures ? 1 : 0);
