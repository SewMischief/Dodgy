// Four Scout mistakes AC found Dec 29, on the built app (run after `npm run build`):
//   node scripts/e2e/scoutfinds.mjs
// A penalty on someone already out only pulls teammates. A team that started a point short gets its five back for the
// next one. Redo of a finished point goes on to the next. A tap on a choice that's already on is nothing to undo.
import { chromium, devices, openRunningPoint, serveDist } from './serve.mjs';

let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();

/** A point that's going, on a page of its own. */
const point = async () => {
  const page = await (await browser.newContext({ ...devices['iPad Pro 11'], serviceWorkers: 'block' })).newPage();
  page.setDefaultTimeout(10000);
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(2000);
  await openRunningPoint(page, { fresh: true });
  await page.locator('.film-ask .btn', { hasText: 'Live' }).tap();
  await page.locator('.thumb.start').tap();
  await page.locator('.thumb.set').waitFor();
  const points = async () => {
    await page.waitForTimeout(500);
    return page.evaluate(() => new Promise((done) => {
      const o = indexedDB.open('keyval-store');
      o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval').get('track:match:fit').onsuccess = (e) => done(e.target.result.points));
    }));
  };
  const first = page.locator('.tchip').first();
  const sheet = page.locator('.sheet');
  const end = async () => {
    await page.locator('.btn.won-us, .btn.won-them').first().tap();
    await page.getByRole('button', { name: 'Save, same players' }).tap();
    await page.waitForTimeout(300);
  };
  return { page, points, first, sheet, end };
};

const jobs = {
  async 'a penalty on someone already out'() {
    const { page, points, first, sheet } = await point();
    await first.tap();
    await page.locator('.sel-out').tap();
    await sheet.getByRole('button', { name: 'Done' }).tap();
    if (!(await page.locator('.sel-pen').count())) await first.tap();
    await page.locator('.sel-pen').tap();
    check(/They were already out/.test(await sheet.innerText()), 'a penalty on someone who’s out says so');
    await sheet.locator('.chip').first().tap();
    await sheet.locator('.btn.primary').tap();
    const outs = (await points())[0].events.filter((e) => e.kind === 'out').map((e) => e.player);
    check(outs.length === 2 && new Set(outs).size === 2, `it puts out only the teammate pulled for it (${outs.length} outs, ${new Set(outs).size} players)`);
  },
  async 'a point started short'() {
    const { page, points, first, sheet, end } = await point();
    await first.tap();
    await page.locator('.sel-pen').tap();
    await sheet.locator('input[type=checkbox]').check();
    await sheet.getByRole('button', { name: 'Just log the flag' }).tap();
    await first.tap();
    await end();
    await page.locator('.thumb.start').tap();
    await end();
    const [one, short, next] = (await points()).map((p) => p.lineupA);
    check(short.length === 4 && next.join() === one.join(), `same players: ${one.length}, then ${short.length} after the penalty, then the same ${next.length} again`);
  },
  async 'Undo and Redo of a finished point'() {
    const { page, end } = await point();
    await end();
    await page.locator('.thumb.undo').tap();
    const at = async () => (await page.locator('.where-pill, .point-select').first().evaluate((e) => (e.matches('select') ? `Point ${Number(e.value) + 1}, not started` : e.innerText))).replace(/\s+/g, ' ').trim();
    const undone = await at();
    await page.locator('.where-pill').tap();
    await page.getByRole('button', { name: 'Redo' }).tap();
    await page.waitForTimeout(300);
    check(/^Point 1/.test(undone) && (await at()) === 'Point 2, not started', `Undo goes back to point 1, and Redo on to point 2 (${undone}, then ${await at()})`);
  },
  async 'the same choice twice'() {
    const { page, points, first, sheet } = await point();
    await first.tap();
    await page.locator('.sel-out').tap();
    const when = sheet.locator('.out-when .btn', { hasText: 'On the break' }).first();
    for (let i = 0; i < 3; i++) await when.tap();
    await sheet.getByRole('button', { name: 'Done' }).tap();
    const was = (await points())[0].events.length;
    let taps = 0;
    while (taps < 6 && (await points())[0].events.length === was) {
      await page.locator('.thumb.undo').tap();
      taps++;
    }
    check(taps <= 2, `“On the break” three times is one thing to undo, not three (${taps} taps on Undo take the out back)`);
  },
};
await Promise.all(Object.entries(jobs).map(([name, job]) => job().catch((e) => check(false, `${name}: ${e.message}`))));

await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
