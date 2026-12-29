// Every button and box on Plan's name cards can be tapped (Dec 29), on the built apps (run after `npm run build` and `npm run build:field`):
//   node scripts/e2e/namecards.mjs [--shots=<folder>]
// On an upright iPhone and iPad the 2D field's floating buttons used to sit on a picked bunker's or zone's card and take its taps.
// On an iPhone, the card also stays off the bunker or zone it names.
import { chromium, devices, dist, fieldDist, serveDist, spotOnGlass } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const browser = await chromium.launch();

/** What a finger can't reach on the open card: a button or box that's off the card, under something else, or with its words cut. */
const blocked = (page) => page.evaluate(() => {
  const card = document.querySelector('main > .inspector'), c = card.getBoundingClientRect(), bad = [];
  if (c.left < 0 || c.right > innerWidth || c.top < 0 || c.bottom > innerHeight) bad.push('the card runs off the screen');
  for (const e of card.querySelectorAll('button, input')) {
    const b = e.getBoundingClientRect(), name = e.getAttribute('aria-label') || e.textContent.trim() || e.placeholder;
    if (b.left < c.left || b.right > c.right || b.top < c.top || b.bottom > c.bottom) bad.push(`${name} is off the card`);
    if (b.height < 36) bad.push(`${name} is only ${Math.round(b.height)} px tall`);
    if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1) bad.push(`${name} is cut`);
    for (const x of [0.2, 0.5, 0.8]) for (const y of [0.2, 0.5, 0.8]) {
      const top = document.elementFromPoint(b.left + b.width * x, b.top + b.height * y);
      if (!e.contains(top)) bad.push(`${name} is under ${top?.className || top?.tagName}`);
    }
  }
  return [...new Set(bad)];
});

async function run(app, dir, device) {
  const field = dir === fieldDist;
  const server = await serveDist(undefined, { dir });
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const say = (v, m) => check(v, `${app}, ${device}: ${m}`);
  page.on('pageerror', (e) => say(false, `page error: ${e.message}`));
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${app.replace(/\W+/g, '')}-${device.replace(/\W+/g, '-')}-${n}.png` });
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const card = page.locator('main > .inspector');
  const tap = async (x, y) => { await page.touchscreen.tap(...(await spotOnGlass(page, x, y))); await page.waitForTimeout(300); };
  /** Whether a spot of the field shows, with no card or button over it. A sideways iPad's card has always covered the near side. */
  const shows = async (x, y) => device.includes('landscape') || page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', await spotOnGlass(page, x, y));
  /** The bunkers or zones, as saved. */
  const saved = (list) => page.evaluate(([db, list]) => new Promise((done) => {
    const o = indexedDB.open(db);
    o.onsuccess = () => {
      const st = o.result.transaction('keyval').objectStore('keyval');
      st.getAllKeys().onsuccess = (e) => {
        const key = e.target.result.find((k) => /^layout:.*world-?cup-2026$/.test(k));
        st.get(key).onsuccess = (l) => done(l.target.result[list]);
      };
    };
  }), [field ? 'dodgy-field' : 'keyval-store', list]);

  await page.goto(server.url);
  if (field) {
    await page.locator('.fh-modes .btn', { hasText: 'Plan' }).click();
    await page.waitForSelector('.fm-dim');
    if (await page.locator('.view3d').count()) await page.click('.fm-dim');
  } else {
    await page.waitForSelector('.start-mode-field');
    await page.waitForTimeout(1200);
    await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } })));
    await page.reload();
  }
  await page.waitForSelector('.fm-plan.flat .fm-dim');
  await page.waitForTimeout(900);
  /** Add one from the tools on the glass, or on a sideways iPad from the menu. */
  const add = async (tool, item) => {
    if (await btn(tool).isVisible()) return btn(tool).tap();
    if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().tap();
    await btn(item).tap();
  };

  await add('Names', 'Add Names');
  await page.waitForTimeout(300);
  await tap(12, 35);
  const inWay = await blocked(page);
  say(!inWay.length, `every button on a bunker's card can be tapped ${inWay.join(', ')}`);
  const over = await page.evaluate(() => [...document.querySelectorAll('.fm-plan-tools, .fm-plan-done, .fm-dim, .fit-bar')].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => e.className));
  say(!over.length, `nothing floats over it ${over.join(', ')}`);
  const empty = await page.evaluate(() => [...document.querySelectorAll('.name-pick')].some((e) => e.checkVisibility() && !e.innerText.trim()));
  say(!empty, 'no empty box is left at the top');
  say(await shows(12, 35), 'the bunker it names is in sight');
  await shot('bunker');
  await card.getByRole('textbox', { name: 'Side 1' }).fill('Viper');
  await card.getByRole('textbox', { name: 'Side 2' }).fill('Cobra');
  const turn = await card.getByLabel('Turn right 15°').boundingBox();
  await card.getByLabel('Turn right 15°').tap();
  await card.getByRole('button', { name: 'Reset' }).waitFor();
  const now = await card.getByLabel('Turn right 15°').boundingBox();
  // A pressed button sits 1 px lower.
  say(now.width === turn.width && Math.hypot(now.x - turn.x, now.y - turn.y) < 2, 'the arrows stay put as Reset shows');
  await card.getByLabel('Move up').tap();
  await card.getByLabel('Move right').tap();
  for (const side of ['Side 1', 'Side 2', 'All']) {
    await card.getByRole('tab', { name: side }).tap();
    say((await card.getByRole('tab', { name: side }).getAttribute('aria-selected')) === 'true', `${side} is one tap`);
  }
  await page.waitForTimeout(900);
  const b = (await saved('bunkers')).find((x) => x.name === 'Viper');
  say(b?.name2 === 'Cobra' && JSON.stringify(b.nameAt) === '{"dx":1,"dy":-1,"rot":15}', `both names, the turn, and the moves are saved (${JSON.stringify(b?.nameAt)})`);
  const moved = await blocked(page);
  say(!moved.length && (await shows(12, 35)), `and with Reset on the card too ${moved.join(', ')}`);
  await shot('bunker-moved');
  if (!field) {
    await page.getByRole('tab', { name: 'Public' }).tap();
    const pub = await blocked(page);
    say(!pub.length, `the same on the public name's card ${pub.join(', ')}`);
    await shot('public');
  }
  await tap(22, 65);
  await tap(138, 35);
  say(await shows(138, 35), 'so is one at the far end');
  await card.getByRole('button', { name: 'Done' }).tap();
  say(!(await card.count()) && (await page.locator('.fm-dim').isVisible()) && (await page.locator('.fit-bar').isVisible()), 'its Done closes it, and the buttons are back');

  await add('Zone', '+ Zone');
  await page.waitForTimeout(300);
  const round = [[90, 20], [110, 20], [110, 40], [90, 40], [90, 21]];
  await page.mouse.move(...(await spotOnGlass(page, ...round[0])));
  await page.mouse.down();
  for (const p of round.slice(1)) await page.mouse.move(...(await spotOnGlass(page, ...p)), { steps: 6 });
  await page.mouse.up();
  await page.locator('.sheet input').fill('Gateway');
  await btn('Add zone').tap();
  await page.waitForTimeout(300);
  await page.locator('.fm-plan-done').tap();
  await tap(106, 36);
  const zone = await blocked(page);
  say(!zone.length, `every button on a zone's card can be tapped ${zone.join(', ')}`);
  say(await shows(106, 36), 'the zone is in sight');
  await shot('zone');
  await card.getByLabel('Zone color').nth(2).tap();
  await card.getByLabel('Move down').tap();
  await page.waitForTimeout(900);
  const z = (await saved('zones')).find((x) => x.name === 'Gateway');
  say(z?.nameAt?.dy === 1, 'its arrows move its name');
  await card.getByRole('button', { name: 'Done' }).tap();
  say(!(await card.count()), 'its Done closes it');
  await ctx.close();
  server.close();
}

await Promise.all([
  (async () => { for (const d of ['iPhone SE (3rd gen)', 'iPhone 17 Pro', 'iPad Pro 11']) await run('Dodgy', dist, d); })(),
  (async () => { for (const d of ['iPad Pro 11 landscape', 'iPhone 14']) await run('Dodgy', dist, d); for (const d of ['iPhone SE (3rd gen)', 'iPad Pro 11']) await run('Field Day', fieldDist, d); })(),
]);
await browser.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
