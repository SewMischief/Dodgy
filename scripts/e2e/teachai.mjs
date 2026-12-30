// Teach the AI in the app: from Play's Plays, over the game, with the Breakouts controls and a fan for each shot. What's
// picked goes to the game, is still there after a reload, and Field Day doesn't have it.
//   npm run build && npm run build:field && node scripts/e2e/teachai.mjs [pictures folder]
import { chromium, devices, fieldDist, gameIn, openPage, serveDist } from './serve.mjs';

const shots = process.argv[2];
let failures = 0;
const check = (ok, what, saw = '') => {
  if (!ok) failures++;
  console.log(ok ? 'ok ' : 'NO ', what, ok ? '' : saw);
};
const browser = await chromium.launch();

async function run(device) {
  const server = await serveDist();
  const page = await (await browser.newContext({ ...devices[device], serviceWorkers: 'block' })).newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1], id: 1 }] : [] });
  // The same places on the glass as the editor works out: on end only on an upright phone.
  const spot = async (x, y) => {
    const w = await page.locator('.play-teach .field-wrap').boundingBox();
    const turn = w.height > w.width;
    const k = turn ? Math.min(w.width / 124, w.height / 154) : Math.min(w.width / 160, w.height / 130);
    return turn ? [w.x + (w.width - 120 * k) / 2 + y * k, w.y + (w.height + 150 * k) / 2 - x * k] : [w.x + (w.width - 150 * k) / 2 + x * k, w.y + (w.height - 120 * k) / 2 + y * k];
  };
  const drag = async (...pts) => {
    const q = [];
    for (const p of pts) q.push(await spot(...p));
    await touch('touchStart', q[0]);
    for (let i = 1; i < q.length; i++) for (let k = 1; k <= 6; k++) await touch('touchMove', [0, 1].map((n) => q[i - 1][n] + ((q[i][n] - q[i - 1][n]) * k) / 6));
    await touch('touchEnd');
    await page.waitForTimeout(250);
  };
  const shot = (name) => shots && page.screenshot({ path: `${shots}/teachai-${device}-${name}.png`.replace(/ /g, '-') });
  const open = async () => {
    await page.evaluate(() => { localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } })); sessionStorage.setItem('dodgy:open', '1'); });
    await page.reload();
    await page.locator('.sandbox .dm-btn').first().waitFor();
    await openPage(page, 'Play');
    const game = await gameIn(page);
    await game.locator('#plans').tap();
    return game;
  };
  await page.goto(server.url);
  await page.waitForTimeout(1500);
  let game = await open();
  const row = () => game.locator('#pl [data-p=teach]');
  const before = await row().innerText();
  await row().tap();
  await page.locator('.teach-ai').waitFor();
  const cards = await page.locator('.teach-ai .bo-card').count();
  await page.locator('.teach-new').tap();
  await page.locator('.bk-shoot').waitFor();
  await page.waitForTimeout(500);
  await drag([3.2, 46], [10, 30], [19, 21]);
  await page.locator('.bk-shoot').tap();
  await page.waitForTimeout(300);
  await shot('editor');
  check(await page.locator('.bk-acts .btn', { hasText: 'Wider' }).count() === 0, `${device}: nothing about a fan until one is tapped`);
  // On an iPad the names are on the player list instead.
  if (device.startsWith('iPhone')) {
    await page.locator('.bk-name:visible').tap();
    await page.waitForTimeout(400);
    const seen = await page.evaluate(() => { const i = [...document.querySelectorAll('input')].at(-1)?.getBoundingClientRect(); return i ? !!document.elementFromPoint(i.x + i.width / 2, i.y + i.height / 2)?.closest('.sheet, .teach-ai, .play-teach, [role=dialog]') : false; });
    check(seen, `${device}: Name opens on top`);
    await shot('name');
    await page.keyboard.press('Escape');
    const cancel = page.locator('.sheet .btn', { hasText: /Cancel|Save|Done/ }).first();
    if (await cancel.count()) await cancel.tap();
    await page.waitForTimeout(500);
  }
  await page.locator('.pg-up, .pg-link', { hasText: 'Done' }).first().tap();
  await page.locator('.teach-new').waitFor();
  check((await page.locator('.teach-ai .bo-card').count()) === cards + 1, `${device}: the new breakout is on the list`);
  await shot('list');
  await page.locator('.teach-ai footer .btn', { hasText: 'Watch a point' }).tap();
  await page.locator('.teach-ai').waitFor({ state: 'detached' });
  await game.waitForFunction(() => !document.getElementById('hud').hidden && document.getElementById('plan').hidden, null, { timeout: 8000 });
  check(true, `${device}: Watch a point starts one`);
  await page.waitForTimeout(1500);
  await shot('watch');
  game = await open();
  const now = await row().innerText();
  check(/1 breakout/.test(now) && now !== before, `${device}: the game still has it after a reload`, now);
  await row().tap();
  await page.locator('.teach-ai select').first().selectOption('');
  await page.waitForTimeout(300);
  await page.locator('.teach-ai header .btn', { hasText: 'Done' }).tap();
  await page.locator('.teach-ai').waitFor({ state: 'detached' });
  check(!/\d breakout/.test(await row().innerText()), `${device}: Never takes it out of the game`);
  check(!errors.length, `${device}: no errors`, errors[0]);
  server.close();
}
async function fieldDay() {
  const server = await serveDist(undefined, { dir: fieldDist });
  const page = await (await browser.newContext({ ...devices['iPhone 15'], serviceWorkers: 'block' })).newPage();
  await page.goto(server.url);
  await page.waitForSelector('.fh-hero');
  await page.locator('.btn.primary', { hasText: 'Walk' }).first().click();
  await page.locator('.sandbox .dm-btn').first().waitFor();
  await openPage(page, 'Play');
  const game = await gameIn(page);
  await game.locator('#plans').tap();
  await game.locator('#pl [data-p=newb]').waitFor();
  check(!(await game.locator('#pl [data-p=teach]').count()), 'Field Day: no Teach the AI');
  server.close();
}
await Promise.all([run('iPhone 15'), run('iPad Pro 11 landscape'), fieldDay()].map((p) => p.catch((e) => check(false, 'finished', e.message.slice(0, 400)))));
await browser.close();
process.exit(failures ? 1 : 0);
