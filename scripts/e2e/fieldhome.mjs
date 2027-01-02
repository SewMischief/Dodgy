// Field Day's home and its example, on the built app (run after `npm run build:field`):
//   node scripts/e2e/fieldhome.mjs [--shots=<folder>]
// Every field's whole name shows on its card, the Guide's first step works as it's written, holding a bunker opens
// nothing (its card is for games tracked in Dodgy), and Start over clears all of it: lanes, opps, and the shot sim.
import { chromium, devices, fieldDist, serveDist, spotOnGlass } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const ok = (v, m) => {
  console.log(`${v ? 'PASS' : 'FAIL'}: ${m}`);
  if (!v) failures++;
};
const server = await serveDist(undefined, { dir: fieldDist });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

const open = async (device) => {
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => ok(false, `page error: ${e.message}`));
  await page.goto(server.url);
  await page.waitForSelector('.fh-hero');
  await page.waitForTimeout(600);
  const menu = async () => {
    if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
    await page.waitForSelector('.fm-sheet');
    await page.waitForTimeout(400);
  };
  return {
    ctx,
    page,
    menu,
    shut: async () => {
      if (await page.locator('.fm-sheet').count()) await page.locator('.dm-btn:visible').first().click();
      await page.waitForTimeout(400);
    },
    /** Something in the menu's Options. */
    option: async (name) => {
      await menu();
      const options = page.locator('.fm-fold', { hasText: 'Options' });
      if ((await options.getAttribute('aria-expanded')) !== 'true') await options.click();
      await page.locator('.fm-sheet button:visible', { hasText: name }).first().click();
      await page.waitForTimeout(400);
    },
    home: async () => {
      await menu();
      await page.locator('.dm-bubble', { hasText: 'Home' }).click();
      await page.waitForSelector('.fh-hero');
      await page.waitForTimeout(500);
    },
    shot: (n) => shots && page.screenshot({ path: `${shots}/fieldhome-${n}.jpg`, type: 'jpeg', quality: 80 }),
  };
};

async function names() {
  const { ctx, page, shot } = await open('iPhone 15');
  const heads = () => page.locator('.fh-head').allInnerTexts();
  const hero = await page.locator('.fh-hero-text').innerText();
  ok(hero.startsWith('World Cup 2026') && hero.includes('Kissimmee') && !hero.includes('Saved'), `it opens with World Cup 2026 big (${hero.replace(/\s+/g, ' ')})`);
  const built = await page.locator('.fh-card-head b').allInnerTexts();
  ok(built.join() === 'Lonestar Open 2026,European Championships 2026,Midwest Open 2026,Mid-Atlantic Open 2026,Tampa Bay 2026,Hormesis 1v1 2023' && (await heads()).join() === '2026 NXL layouts,1v1 layouts', `the other 2026 NXL layouts and the 1v1 one are under it (${built.join(' | ')})`);
  for (let i = built.length; i < built.length + 2; i++) {
    await page.locator('.fh-hero-dots').click();
    await page.getByRole('button', { name: 'Duplicate' }).click();
    await page.locator('.fh-card').nth(i).waitFor();
    await page.waitForTimeout(500);
  }
  const cards = await page.locator('.fh-card-head b').evaluateAll((l) => l.map((e) => ({ name: e.textContent, cut: e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight })));
  ok(cards.length === built.length + 2 && (await heads()).join() === '2026 NXL layouts,1v1 layouts,Your fields' && cards.every((c) => !c.cut), `every field's whole name shows on its card (${cards.map((c) => c.name + (c.cut ? ', cut off' : '')).join(' | ')})`);
  await shot('names');
  await ctx.close();
}

async function firstStep() {
  const { ctx, page, menu, shot } = await open('iPhone SE (3rd gen)');
  await menu();
  await page.locator('.fm-sheet button', { hasText: 'App settings' }).click();
  await page.locator('.fm-li', { hasText: 'Guide' }).click();
  await page.getByRole('button', { name: 'First-time setup' }).click();
  const step = await page.locator('.guide-step').first().innerText();
  await shot('guide');
  await page.goto(server.url);
  await page.waitForSelector('.fh-hero');
  const plus = page.locator('.pg-add');
  ok(/On Home, tap \+, then Blank field/.test(step) && (await plus.isVisible()), `the Guide's first step names a button that's there (${step.replace(/\s+/g, ' ')})`);
  await plus.click();
  await page.locator('.sb-start', { hasText: 'Blank field' }).click();
  ok(await page.waitForSelector('.view3d canvas').then(() => true, () => false), 'and it starts a field');
  await ctx.close();
}

async function hold() {
  const { ctx, page, menu, shut, shot } = await open('iPhone 15');
  const held = async (where) => {
    await page.waitForSelector('.field-wrap canvas');
    await page.waitForTimeout(700);
    // World Cup 2026 has a brick in the very middle.
    await page.mouse.move(...(await spotOnGlass(page, 75, 65)));
    await page.mouse.down();
    await page.waitForTimeout(900);
    await page.mouse.up();
    await page.waitForTimeout(300);
    await shot('hold-' + where);
    ok(!(await page.locator('.bunker-card').count()), `holding a bunker in ${where} opens nothing`);
  };
  await page.locator('.fh-modes .btn', { hasText: 'Plan' }).click();
  await held('Plan');
  await menu();
  await page.locator('.dm-bubble', { hasText: 'Walk' }).click();
  await shut();
  if (await page.locator('.field-wrap canvas').count()) await held('Walk');
  await ctx.close();
}

async function startOver() {
  const { ctx, page, option, shut, home, shot } = await open('iPhone 15');
  const kept = () => page.evaluate(() => Object.keys(localStorage).flatMap((k) => /:(opps|shot-sim):example-/.exec(k)?.[1] ?? []).sort().join());
  const lines = () => page.evaluate(() => new Promise((done) => {
    indexedDB.open('dodgy-field').onsuccess = (e) => {
      const g = e.target.result.transaction('keyval').objectStore('keyval').get('layout:example-world-cup-2026');
      g.onsuccess = () => done(g.result.marks?.length ?? 0);
    };
  }));
  await page.locator('.fh-modes .btn', { hasText: 'Plan' }).click();
  await page.waitForSelector('.field-wrap canvas');
  await page.waitForTimeout(700);
  await page.locator('.fm-plan-add', { hasText: 'Lane' }).click();
  const box = await page.locator('.field-wrap canvas').first().boundingBox();
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.42, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Set', exact: true }).click();
  await option('Shot sim');
  await shut();
  await page.getByRole('button', { name: 'Switch to 3D' }).click();
  await page.waitForSelector('.view3d .hstick');
  await page.waitForTimeout(1500);
  await option(/^Opps$/);
  await page.getByRole('button', { name: /Opp here/ }).first().click();
  await page.waitForTimeout(900);
  await shot('before');
  ok((await kept()) === 'opps,shot-sim' && (await lines()) === 1, `on the example: ${await lines()} lane, ${await kept()}`);
  await home();
  await page.locator('.fh-hero-dots').click();
  await page.locator('.sheet button', { hasText: 'Start over' }).click();
  await page.locator('.sheet button', { hasText: 'Start over' }).click();
  await page.waitForTimeout(900);
  ok((await kept()) === '' && (await lines()) === 0, `Start over clears all of it (left: ${await lines()} lanes, ${(await kept()) || 'nothing else'})`);
  await page.locator('.fh-modes .btn', { hasText: 'Plan' }).click();
  await page.waitForTimeout(1200);
  await shot('after');
  await ctx.close();
}

const failed = (e) => ok(false, `stopped: ${e.message.split('\n').slice(0, 3).join(' ')}`);
await Promise.all([names().catch(failed), firstStep().catch(failed), hold().catch(failed), startOver().catch(failed)]);
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
