// The Breakouts editor (list 44 + 46), on the built app (run after `npm run build`):
//   node scripts/e2e/breakout.mjs
// Every control is on screen on each device, a drag and a shot save and undo, Play runs to the end and then stops
// drawing, an old aim line never shows paint, and Plan's own breakout plays but can't be changed here.
import { chromium, devices, serveDist } from './serve.mjs';

let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const LID = 'worldcup-2026';
const KEY = 'track:breakouts:' + LID;
const slots = [
  { label: 'Dorito', steps: [{ beat: 1, x: 19, y: 24, tx: 70, ty: 8 }] },
  { label: 'Can', steps: [{ beat: 1, x: 9, y: 35 }, { beat: 2, x: 28, y: 50 }] },
  { label: 'Center', steps: [] },
  { label: 'Temple', steps: [] },
  { label: 'Snake', steps: [{ beat: 1, x: 19, y: 98 }] },
];
const server = await serveDist();
const browser = await chromium.launch();

/** Reads a saved item, or with `put` changes it (a function's text, given the item). */
const db = (page, key, put) =>
  page.evaluate(
    ([key, put]) =>
      new Promise((done) => {
        const o = indexedDB.open('keyval-store');
        o.onsuccess = () => {
          const t = o.result.transaction('keyval', 'readwrite');
          const s = t.objectStore('keyval');
          let out;
          s.get(key).onsuccess = (e) => {
            out = e.target.result;
            if (put) s.put((0, eval)(`(${put})`)(out), key);
          };
          t.oncomplete = () => done(out);
        };
      }),
    [key, put && String(put)],
  );

async function run(name) {
  const ctx = await browser.newContext({ ...devices[name], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(3000);
  await db(page, KEY, `() => [{ id: 'one', layoutId: '${LID}', name: 'Check', updatedAt: 1, slots: ${JSON.stringify(slots)} }]`);
  await db(page, 'layout:' + LID, `(l) => ({ ...l, marks: [...(l.marks ?? []), { id: 'run1', layer: 'breakout', color: '#f0f', points: [4, 50, 12, 40, 20, 30, 30, 22] }] })`);
  const open = async (id) => {
    await page.evaluate(([LID, id]) => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'breakout', layoutId: LID, id, back: { name: 'home' } }, title: 'Scout' })), [LID, id]);
    await page.reload();
    await page.waitForSelector('.bk-deck');
    await page.waitForTimeout(600);
  };
  await open('one');

  const off = await page.evaluate(() => [...document.querySelectorAll('.match button:not(.title-btn)')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.height < 40); }).map((e) => e.textContent || e.ariaLabel));
  check(!off.length, `${name}: every button is on screen and big enough${off.length ? ' (not: ' + off.join(', ') + ')' : ''}`);

  // The same places on the glass as the app works out: on end (our side at the bottom) only on an upright phone.
  const w = await page.locator('.field-wrap').boundingBox();
  const turn = name.startsWith('iPhone') && w.height > w.width;
  const k = turn ? Math.min(w.width / 124, w.height / 154) : Math.min(w.width / 160, w.height / 130);
  const at = (x, y) => (turn ? [w.x + (w.width - 120 * k) / 2 + y * k, w.y + (w.height + 150 * k) / 2 - x * k] : [w.x + (w.width - 150 * k) / 2 + x * k, w.y + (w.height - 120 * k) / 2 + y * k]);
  const can = async () => (await db(page, KEY))[0].slots[1].steps.find((s) => s.beat === 1);
  check(turn === ['iPhone SE (3rd gen)', 'iPhone 15'].includes(name), `${name}: the field ${turn ? 'stands on end' : 'lies sideways'}`);
  await page.mouse.move(...at(9, 35));
  await page.mouse.down();
  await page.mouse.move(...at(30, 40), { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  let c = await can();
  check(Math.hypot(c.x - 30, c.y - 40) < 0.5, `${name}: a drag moves the player there (${c.x.toFixed(1)}, ${c.y.toFixed(1)})`);
  await page.getByRole('button', { name: 'Shoot', exact: true }).click();
  await page.mouse.click(...at(100, 60));
  await page.waitForTimeout(250);
  c = await can();
  check(c.fire && Math.hypot(c.tx - 100, c.ty - 60) < 0.5, `${name}: Shoot, then a tap, aims there`);
  await page.getByRole('button', { name: 'Clear shot' }).click();
  await page.waitForTimeout(250);
  c = await can();
  check(c && c.tx === undefined && !c.fire && Math.abs(c.x - 30) < 0.5, `${name}: Clear shot keeps the run`);
  for (let i = 0; i < 3; i++) await page.getByLabel('Undo').click();
  await page.waitForTimeout(250);
  check(JSON.stringify((await db(page, KEY))[0].slots) === JSON.stringify(slots), `${name}: Undo puts it all back`);

  await page.getByLabel('Play', { exact: true }).click();
  await page.getByLabel('Pause').waitFor();
  const t0 = Date.now();
  await page.getByLabel('Play', { exact: true }).waitFor({ timeout: 15000 });
  check(Date.now() - t0 > 1000, `${name}: Play runs, then stops at the end (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  const idle = await page.evaluate(() => new Promise((r) => { let n = 0; const p = CanvasRenderingContext2D.prototype; const o = p.clearRect; p.clearRect = function (...a) { n++; return o.apply(this, a); }; setTimeout(() => { p.clearRect = o; r(n); }, 800); }));
  check(idle === 0, `${name}: nothing redraws once it has stopped (${idle})`);
  check(JSON.stringify((await db(page, KEY))[0].slots) === JSON.stringify(slots), `${name}: playing changes nothing`);

  await open('plan:' + LID);
  check((await page.locator('.bk-moment').count()) === 1 && !(await page.getByRole('button', { name: 'Shoot' }).count()) && !(await page.getByLabel('Undo').count()), `${name}: Plan's breakout only plays`);
  await page.getByLabel('Play', { exact: true }).click();
  await page.getByLabel('Pause').waitFor();
  await page.getByLabel('Play', { exact: true }).waitFor({ timeout: 15000 });
  const l = await db(page, 'layout:' + LID);
  check(l.marks.at(-1).points.length === 8, `${name}: and Plan's drawing is untouched`);
  // The same from Plan's own menu, and Done comes back to Plan.
  await page.evaluate((LID) => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'editor', id: LID, walk: true })), LID);
  await page.reload();
  await page.waitForSelector('.editor');
  await page.locator('.dm-btn').click();
  await page.getByText('Play breakouts').click();
  await page.waitForSelector('.bk-deck');
  await page.getByLabel('Play', { exact: true }).click();
  await page.getByLabel('Pause').waitFor();
  await page.getByRole('button', { name: '‹ Done' }).click();
  await page.waitForSelector('.editor');
  check(await page.locator('.dm-btn').isVisible(), `${name}: Plan's menu plays them, and Done goes back to Plan`);
  check(!errors.length, `${name}: no page errors${errors.length ? ': ' + errors[0] : ''}`);
  await ctx.close();
}
await Promise.all(['iPhone SE (3rd gen)', 'iPhone 15', 'iPhone 15 landscape', 'iPad Pro 11', 'iPad Pro 11 landscape'].map(run));
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
