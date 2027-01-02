// Field Day's home and its example, on the built app (run after `npm run build:field`):
//   node scripts/e2e/fieldhome.mjs [--shots=<folder>]
// It has Dodgy's look, with every layout in a row on an iPad and behind Switch layout on a phone (Goldy, Jan 1), the Guide's first step works as it's written, holding a bunker opens
// nothing (its card is for games tracked in Dodgy), and Start over clears all of it: lanes, opps, and the shot sim.
import { chromium, devices, fieldDist, gameIn, layoutOption, openNewField, serveDist, spotOnGlass } from './serve.mjs';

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
  await page.waitForSelector('.field-start');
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
      await page.waitForSelector('.field-start');
      await page.waitForTimeout(500);
    },
    shot: (n) => shots && page.screenshot({ path: `${shots}/fieldhome-${n}.jpg`, type: 'jpeg', quality: 80 }),
  };
};

const ALL = ['World Cup 2026', 'Lonestar Open 2026', 'European Championships 2026', 'Midwest Open 2026', 'Mid-Atlantic Open 2026', 'Tampa Bay 2026', 'Hormesis 1v1 2023'];

/** Every layout is a tap or two away, and the five buttons open the one that's picked. */
async function layouts(device) {
  const { ctx, page, home, shot } = await open(device);
  const say = (v, m) => ok(v, `${device}: ${m}`);
  const phone = device.startsWith('iPhone');
  const now = () => page.locator('.field-strip .now').getAttribute('aria-label');
  const modes = await page.locator('.start-mode').allInnerTexts();
  say(modes.join() === 'Build,Walk,Plan,Play,Settings' && (await now()) === ALL[0], `it opens with ${await now()} big, over ${modes.join(', ')}`);
  say((await page.locator('.field-switch').isVisible()) === phone && (await page.locator('.field-strip').isVisible()) === !phone, phone ? 'one Switch layout bar' : 'the layouts are in a row');
  const fits = await page.evaluate(() => [...document.querySelectorAll('.start-mode, .field-switch, .field-side')].every((e) => { const b = e.getBoundingClientRect(); return !b.width || (b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1 && e.scrollWidth <= e.clientWidth + 1); }));
  say(fits, 'everything is on the screen');
  await shot(device.replace(/\W+/g, '-'));
  const pick = async (name) => {
    if (phone) {
      await page.locator('.field-switch').click();
      await page.locator('.field-list button', { hasText: name }).first().click();
    } else await page.locator(`.field-strip [aria-label="${name}"]`).click();
    await page.waitForTimeout(300);
  };
  const names = phone
    ? (await page.locator('.field-switch').click(), await page.locator('.field-list > div b').allInnerTexts())
    : await page.locator('.field-strip [aria-label]').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
  say(names.join() === ALL.join(), `all seven are there, the 1v1 one last (${names.join(' | ')})`);
  if (phone) await page.locator('.sheet .btn[aria-label="Close"]').click();
  await pick(ALL[5]);
  say((await now()) === ALL[5], `a tap puts ${await now()} up top`);
  await layoutOption(page, 'Duplicate');
  await page.locator('.fm-sheet').waitFor({ state: 'detached' });
  await page.locator('.field-strip button').nth(8).waitFor({ state: 'attached' });
  say((await page.locator('.field-strip button').first().getAttribute('aria-label')) === ALL[5] + ' (copy)', 'yours come first');
  const last = page.locator('.field-strip .field-new');
  if (!phone) {
    await last.scrollIntoViewIfNeeded();
    say((await last.boundingBox()).x + 50 < page.viewportSize().width, 'the row scrolls to its end');
  }
  await page.locator('.start-mode', { hasText: 'Settings' }).click();
  say((await page.locator('.dm-more .fm-li').count()) >= 7, 'Settings opens App settings');
  await page.locator('.dm-btn:visible').first().click();
  for (const mode of ['Build', 'Walk', 'Plan']) {
    await page.locator('.start-mode', { hasText: mode }).click();
    await page.locator('.sandbox .dm-btn').first().waitFor();
    if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
    const on = await page.locator('.dm-bubble[aria-pressed="true"]').innerText();
    say(on.trim() === mode && (await page.locator('.fm-pick').innerText()).includes(ALL[5]), `${mode} opens it in ${on.trim()}`);
    await home();
  }
  say((await now()) === ALL[5], 'Home still has it up top after');
  await page.locator('.start-mode', { hasText: 'Play' }).click();
  const game = await gameIn(page);
  say((await game.locator('#ln').innerText()).startsWith('Tampa Bay'), 'Play opens on it');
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
  await page.waitForSelector('.field-start');
  ok(/On Home, tap New \(on a phone, Switch layout, then New field\), then Blank field/.test(step) && (await page.locator('.field-switch').innerText()).includes('Switch layout'), `the Guide's first step names a button that's there (${step.replace(/\s+/g, ' ')})`);
  await openNewField(page);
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
  await page.locator('.start-mode', { hasText: 'Plan' }).click();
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
  await page.locator('.start-mode', { hasText: 'Plan' }).click();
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
  await layoutOption(page, 'Start over');
  await page.locator('.sheet button', { hasText: 'Start over' }).click();
  await page.waitForTimeout(900);
  ok((await kept()) === '' && (await lines()) === 0, `Start over clears all of it (left: ${await lines()} lanes, ${(await kept()) || 'nothing else'})`);
  await page.locator('.start-mode', { hasText: 'Plan' }).click();
  await page.waitForTimeout(1200);
  await shot('after');
  await ctx.close();
}

const failed = (e) => ok(false, `stopped: ${e.message.split('\n').slice(0, 3).join(' ')}`);
await Promise.all(['iPhone SE (3rd gen)', 'iPad Pro 11'].map((d) => layouts(d).catch(failed)));
await Promise.all(['iPhone 15 landscape', 'iPad Pro 11 landscape'].map((d) => layouts(d).catch(failed)));
await Promise.all([firstStep().catch(failed), hold().catch(failed), startOver().catch(failed)]);
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
