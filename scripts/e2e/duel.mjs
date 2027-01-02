// The 1v1 layout with its start boxes moved in, on the built apps (run after `npm run build` and `npm run build:field`):
//   node scripts/e2e/duel.mjs [--shots=<folder>]
// It's in Fields and on Field Day's home, its start boxes show in 2D, a breakout on it starts at its own box, a normal
// layout's boxes are at the ends as always, and Play doesn't offer it until Play reads the boxes (src/lib/startBoxes.ts).
import { chromium, devices, fieldDist, gameIn, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const ok = (v, m) => {
  console.log(`${v ? 'PASS' : 'FAIL'}: ${m}`);
  if (!v) failures++;
};
const ID = 'hormesis-1v1-2023';
const NAME = 'Hormesis 1v1 2023';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

/** How white the 2D field is at a spot, 0 to 1, a foot off the middle so the box's dot isn't in the way. */
const white = async (page, x, y) => {
  const box = await page.locator('.field-wrap').boundingBox();
  const k = Math.min(box.width / 164, box.height / 134);
  const [px, py] = [box.x + (box.width - 150 * k) / 2 + (x + 0.9) * k, box.y + (box.height - 120 * k) / 2 + (y + 2) * k];
  const png = (await page.screenshot({ clip: { x: px - 2, y: py - 2, width: 4, height: 4 } })).toString('base64');
  return page.evaluate(async (png) => {
    const c = new OffscreenCanvas(4, 4).getContext('2d');
    c.drawImage(await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), 0, 0);
    const d = c.getImageData(0, 0, 4, 4).data;
    // The whitest dot of it: an edge or a line may cross the patch.
    return Math.max(...Array.from({ length: 16 }, (_, i) => Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]))) / 255;
  }, png);
};

async function run(app) {
  const server = await serveDist(undefined, app === 'Field Day' ? { dir: fieldDist } : {});
  const ctx = await browser.newContext({ ...devices['iPad Pro 11 landscape'], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => ok(false, `${app}: page error: ${e.message}`));
  const shot = (n) => shots && page.screenshot({ path: `${shots}/duel-${app.replace(' ', '')}-${n}.png` });
  const shelf = async () => {
    await page.evaluate(() => {
      localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'shelf' }));
      localStorage.removeItem('dodgy:sandbox:last');
      sessionStorage.setItem('dodgy:open', '1');
    });
    await page.reload();
    await page.waitForSelector('.fh-hero');
    await page.waitForTimeout(500);
  };
  const menu = async () => {
    if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
    await page.waitForSelector('.fm-sheet');
    await page.waitForTimeout(400);
  };
  const to = async (name) => {
    await menu();
    await page.locator('.dm-bubble', { hasText: name }).click();
    await page.waitForTimeout(1500);
  };
  const flat = async () => {
    if (await page.locator('.field-wrap canvas').count()) return;
    await page.getByText('2D', { exact: true }).first().click();
    await page.waitForSelector('.field-wrap canvas');
    await page.waitForTimeout(1000);
  };

  await page.goto(server.url);
  await page.waitForSelector(app === 'Field Day' ? '.fh-hero' : '.app-shell');
  await page.waitForTimeout(app === 'Field Day' ? 500 : 3000);
  await shelf();
  ok((await page.getByLabel('Open ' + NAME).count()) === 1, `${app}: ${NAME} is there, once`);
  await page.getByLabel('Open ' + NAME).click();
  await page.locator('.fh-hero').waitFor({ state: 'detached' });
  await page.waitForTimeout(1500);
  await menu();
  const bubbles = await page.locator('.dm-bubble').allInnerTexts();
  ok(bubbles.includes('Plan') && !bubbles.includes('Play'), `${app}: Play isn't offered on it yet (${bubbles.join(', ')})`);
  await to('Plan');
  await flat();
  const on = [await white(page, 36.3, 60), await white(page, 113.7, 60), await white(page, 1.3, 60), await white(page, 148.7, 60)];
  ok(on[0] > 0.93 && on[1] > 0.93 && on[2] < 0.93 && on[3] < 0.93, `${app}: its start boxes are 36 and 114 ft in, none at the ends (${on.map((v) => v.toFixed(2)).join(', ')})`);
  await shot('plan');
  if (shots) {
    await page.getByText('3D', { exact: true }).first().click();
    await page.waitForTimeout(4000);
    await shot('walk');
    await to('Build');
    await page.waitForTimeout(3000);
    await shot('build');
  }

  if (app === 'Dodgy') {
    // A breakout: everyone waits at this layout's box, and that isn't saved with it.
    await page.evaluate((ID) => new Promise((done) => {
      const o = indexedDB.open('keyval-store');
      o.onsuccess = () => {
        const t = o.result.transaction('keyval', 'readwrite');
        t.objectStore('keyval').put([{ id: 'one', layoutId: ID, name: 'Check', updatedAt: 1, slots: Array.from({ length: 5 }, (_, i) => ({ label: 'P' + (i + 1), steps: [] })) }], 'track:breakouts:' + ID);
        t.oncomplete = () => done();
      };
    }), ID);
    await page.evaluate((ID) => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'breakout', layoutId: ID, id: 'one', back: { name: 'home' } }, title: 'Scout' })), ID);
    await page.reload();
    await page.waitForSelector('.bk-deck');
    await page.waitForTimeout(1200);
    await shot('breakout');
    const w = await page.locator('.field-wrap').boundingBox();
    const k = Math.min(w.width / 160, w.height / 130);
    const at = (x, y) => [w.x + (w.width - 150 * k) / 2 + x * k, w.y + (w.height - 120 * k) / 2 + y * k];
    await page.mouse.move(...at(38.2, 60));
    await page.mouse.down();
    await page.mouse.move(...at(44, 66), { steps: 4 });
    await page.mouse.move(...at(50, 72), { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(800);
    const kept = await page.evaluate((ID) => new Promise((done) => {
      const o = indexedDB.open('keyval-store');
      o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval').get('track:breakouts:' + ID).onsuccess = (e) => done(e.target.result[0]));
    }), ID);
    const drawn = kept.slots.flatMap((s) => s.steps);
    ok(drawn.length === 1 && drawn[0].x > 45 && !('starts' in kept), `${app}: a run drawn from its box is saved, without the box (${JSON.stringify(drawn)})`);
  }

  // A normal layout.
  await shelf();
  await page.locator('.fh-hero').getByText('Plan', { exact: true }).click();
  await page.waitForTimeout(1500);
  // The field's menu opens with it: close it.
  if (await page.locator('.fm-sheet').count()) await page.locator('.dm-btn:visible').first().click();
  await page.locator('.fm-sheet').waitFor({ state: 'detached' });
  await page.waitForTimeout(400);
  await flat();
  await shot('normal');
  const ends = [await white(page, 1.3, 60), await white(page, 148.7, 60)];
  ok(ends.every((v) => v > 0.93), `${app}: a normal layout's start boxes are at the ends (${ends.map((v) => v.toFixed(2)).join(', ')})`);
  await to('Play');
  const game = await gameIn(page);
  await game.locator('#lb').click();
  const list = await game.locator('#lays').evaluate((e) => e.textContent);
  ok(list.includes('World Cup 2021') && !list.includes('Hormesis'), `${app}: Play's layouts leave it out`);
  await ctx.close();
  server.close?.();
}

const which = process.argv.find((a) => a.startsWith('--app='))?.split('=')[1];
for (const app of ['Field Day', 'Dodgy']) if (!which || which === app) await run(app).catch((e) => ok(false, `${app}: stopped: ${e.message.split('\n')[0]}`));
await browser.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
