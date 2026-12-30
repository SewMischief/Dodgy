// Nothing in Plan's 2D field sits on a button (Dec 29), on the built app (run after `npm run build`):
//   node scripts/e2e/covered.mjs [--shots=/some/folder]
// The card of a new lane, bounce, or breakout, Redo, a line picked while naming, and a bunker's name card, on iPads and iPhones both ways.
// Then the notice that something couldn't finish as Dodgy opened: only on Home, off every button, and it closes.
import { chromium, devices, serveDist, spotOnGlass } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();

/** Every button, tab, and slider that shows but can't be tapped in its middle or near an edge, and what's on it. */
const under = (page) => page.evaluate(() => {
  const bad = new Set();
  for (const e of document.querySelectorAll('button, input, [role=tab]')) {
    const r = e.getBoundingClientRect();
    if (!r.width || e.type === 'file' || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    for (const [x, y] of [[0.5, 0.5], [0.2, 0.5], [0.8, 0.5], [0.5, 0.25], [0.5, 0.75]]) {
      const top = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
      // The field on Home is one big button behind others.
      if (top && !e.contains(top) && !top.contains(e) && !e.matches('.start-field')) bad.add(`${(e.getAttribute('aria-label') || e.textContent).trim()} is under ${top.className?.baseVal ?? top.className}`);
    }
  }
  return [...bad];
});

const open = async (device, more = async () => {}) => {
  const flat = device.replace(' landscape', ''), { width, height } = devices[flat].viewport;
  const ctx = await browser.newContext({ ...(devices[device] ?? { ...devices[flat], viewport: { width: height, height: width } }), deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => check(false, `${device}: page error: ${e.message}`));
  await page.route('https://logistics.sewmischief.com/**', (r) => r.abort());
  await more(page);
  await page.goto(server.url);
  await page.locator('.start-modes').waitFor();
  await page.waitForTimeout(1200);
  return { page, say: (bad, m) => check(!bad.length, `${device}: ${m} ${bad.join(', ')}`), shot: (n) => shots && page.screenshot({ path: `${shots}/${device.replace(/\W+/g, '-')}-${n}.png` }), close: () => ctx.close() };
};

async function plan(device) {
  const { page, say, shot, close } = await open(device);
  await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } })));
  await page.reload();
  await page.locator('.fm-plan.flat .fm-dim').waitFor();
  await page.waitForTimeout(900);
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const card = page.locator('.mark-card');
  /** A tool on the glass, or on a sideways iPad in the menu. */
  const add = async (tool, item) => {
    if (await btn(tool).isVisible()) return btn(tool).click();
    if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
    await btn(item).click();
    if (await page.locator('.fm-sheet').count()) await page.locator('.dm-btn:visible').first().click();
  };
  const at = (x, y) => spotOnGlass(page, x, y);
  const draw = async (...pts) => {
    await page.waitForTimeout(300);
    await page.mouse.move(...(await at(...pts[0])));
    await page.mouse.down();
    for (const p of pts.slice(1)) await page.mouse.move(...(await at(...p)), { steps: 6 });
    await page.mouse.up();
    await card.waitFor();
    await page.waitForTimeout(300);
  };
  // One in the top half, where the card opens at the bottom, and one in the bottom half.
  for (const [tool, item, ...pts] of [['Lane', '+ Lane', [6, 56], [118, 50]], ['Bounce', '+ Bounce', [6, 64], [75, 65], [110, 98]], ['Breakout', '+ Breakout', [4, 50], [30, 20]]]) {
    await add(tool, item);
    await draw(...pts);
    say(await under(page), `a new ${tool.toLowerCase()}'s card covers no button`);
    if (await page.locator('.fm-plan-tools').isVisible()) {
      const c = await card.boundingBox(), tight = [];
      for (const b of await page.locator('.fm-plan-tools button').all()) {
        const r = await b.boundingBox();
        if (r.x < c.x + c.width + 4 && r.x + r.width + 4 > c.x && r.y < c.y + c.height + 4 && r.y + r.height + 4 > c.y) tight.push(await b.innerText());
      }
      say(tight, 'nor touches a tool');
    }
    await shot(tool);
    await btn('Set').click();
    await page.waitForTimeout(200);
  }
  check(await page.locator('.fm-dim').isVisible(), `${device}: and Set brings everything back`);
  say(await under(page), 'with nothing covered');
  await btn('Undo').click();
  await btn('Redo').waitFor();
  say(await under(page), 'Redo shows up on no button');
  await shot('redo');
  await btn('Redo').click();

  await add('Names', 'Add Names');
  await page.waitForTimeout(300);
  await page.mouse.click(...(await at(92.5, 81.5)));
  await card.waitFor();
  await page.waitForTimeout(300);
  const both = async (what) => {
    say(await under(page), `${what}: Our codes and Public, and every other button, can be tapped`);
    check((await page.getByRole('tab', { name: 'Public' }).isVisible()) && (await page.getByRole('tab', { name: 'Our codes' }).isVisible()), `${device}: and both are there`);
  };
  await both('naming, with a line picked');
  await shot('names-line');
  // The far one: a sideways phone's card is over the near one.
  await page.mouse.click(...(await at(138, 35)));
  await page.locator('main > .inspector').waitFor();
  await page.waitForTimeout(300);
  await both('naming a bunker');
  await shot('names-bunker');
  await page.getByRole('tab', { name: 'Public' }).click();
  await page.waitForTimeout(300);
  await both('naming one for strangers');
  await close();
}

/** Something that couldn't finish as Dodgy opened. */
async function notice(device) {
  const note = (page) => page.locator('.startup-failed');
  // The photos couldn't download on a weak signal. They come next time, so there's nothing to say.
  const quiet = await open(device, (page) => page.route(/jungleCatsPhotos/, (r) => r.abort()));
  check(!(await note(quiet.page).count()), `${device}: photos that couldn't download say nothing`);
  /** How tall Plan's field is, opened from Home. */
  const tall = async (page) => {
    await page.click('.start-mode-field');
    await page.locator('.fm-plan.flat .fm-dim').waitFor();
    await page.waitForTimeout(600);
    return page.locator('.field-wrap').evaluate((e) => Math.round(e.getBoundingClientRect().height));
  };
  const whole = await tall(quiet.page);
  await quiet.close();

  const { page, say, shot, close } = await open(device, (page) => page.route(/seedNxl2026/, (r) => r.abort()));
  await note(page).waitFor();
  say(await under(page), 'the notice covers no button on Home, and nothing covers its own');
  const cut = await page.evaluate(() => {
    const b = document.querySelector('.startup-failed').getBoundingClientRect();
    return b.left < 0 || b.right > innerWidth || b.bottom > document.querySelector('.start-modes').getBoundingClientRect().bottom || [...document.querySelectorAll('.dm-btn, .nt-btn')].some((e) => { const r = e.getBoundingClientRect(); return r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; });
  });
  check(!cut, `${device}: with all its words in sight`);
  await shot('notice');
  const now = await tall(page);
  check(now === whole && !(await note(page).isVisible()), `${device}: Plan's field keeps its whole size, with no notice on it (${now} of ${whole} px)`);
  await page.evaluate(() => { localStorage.removeItem('dodgy:place'); sessionStorage.clear(); });
  await page.goto(server.url);
  await note(page).getByRole('button', { name: 'Close this message' }).click();
  check(!(await note(page).count()), `${device}: and it closes`);
  await close();
}

const all = [
  ...['iPad Pro 11', 'iPad Mini', 'iPad Pro 11 landscape', 'iPad Mini landscape', 'iPhone 15 landscape', 'iPhone SE (3rd gen) landscape', 'iPhone 15'].map((d) => () => plan(d)),
  ...['iPhone SE (3rd gen)', 'iPhone 15 landscape', 'iPad Pro 11'].map((d) => () => notice(d)),
];
const failed = (e) => check(false, `stopped: ${e.message.split('\n').slice(0, 3).join(' ')}`);
await Promise.all([0, 1, 2].map(async () => { for (let next = all.shift(); next; next = all.shift()) await next().catch(failed); }));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
