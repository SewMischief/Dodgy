// Field slides, on the built apps (run after `npm run build` and `npm run build:field`):
//   node scripts/e2e/slides.mjs [--app=field|dodgy] [--device="iPad Mini"] [--shots=<folder>]
// A slide of the whole field shows all of it: the QR card and the layers key are beside it, not on it. The tray where
// slides wait covers no button and is under none, flat and in 3D, on iPhones and iPads both ways, with Redo up too. It
// steps aside while a line is drawn.
import { chromium, devices, dist, fieldDist, serveDist, spotOnGlass } from './serve.mjs';

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const shots = arg('shots');
const APPS = [
  { key: 'field', app: 'Field Day', dir: fieldDist, slide: 'picture' },
  { key: 'dodgy', app: 'Dodgy', dir: dist, slide: 'slide' },
].filter((a) => !arg('app') || a.key === arg('app'));
const DEVICES = ['iPhone 15', 'iPhone SE (3rd gen)', 'iPhone 15 landscape', 'iPhone SE (3rd gen) landscape', 'iPad Pro 11', 'iPad Mini', 'iPad Pro 11 landscape', 'iPad Mini landscape'].filter((d) => !arg('device') || d === arg('device'));
let failures = 0;
const ok = (v, m) => {
  console.log(`${v ? 'PASS' : 'FAIL'}: ${m}`);
  if (!v) failures++;
};
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

/** Every button that shows but can't be tapped in its middle or near an edge, where the tray is on it or it's in the tray. */
const under = (page) => page.evaluate(() => {
  const bad = new Set();
  for (const e of document.querySelectorAll('button, input, [role=tab]')) {
    const r = e.getBoundingClientRect();
    if (!r.width || e.type === 'file' || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    for (const [x, y] of [[0.5, 0.5], [0.2, 0.5], [0.8, 0.5], [0.5, 0.25], [0.5, 0.75]]) {
      const top = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y);
      if (top && !e.contains(top) && !top.contains(e) && (e.closest('.fc-slides') || top.closest('.fc-slides'))) bad.add(`${(e.getAttribute('aria-label') || e.textContent).trim()} is under ${top.className?.baseVal ?? top.className}`);
    }
  }
  return [...bad].join(', ');
});

/** Bunker red on a slide, left and right of the middle of it all. World Cup 2026 is the same on both sides. */
const redOnSlide = (page) => page.locator('.st-thumb img').first().evaluate(async (i) => {
  const b = await createImageBitmap(await (await fetch(i.src)).blob());
  const c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d');
  g.drawImage(b, 0, 0);
  const d = g.getImageData(0, 0, b.width, b.height).data;
  const red = [];
  for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 70 && d[i + 2] < 80) red.push((i / 4) % b.width);
  const mid = (red.reduce((a, x) => Math.min(a, x)) + red.reduce((a, x) => Math.max(a, x))) / 2;
  const left = red.filter((x) => x < mid).length;
  return [left, red.length - left];
});

async function check({ app, key, url, slide }, device) {
  const flat = device.replace(' landscape', ''), { width, height } = devices[flat].viewport;
  const ctx = await browser.newContext({ ...(devices[device] ?? { ...devices[flat], viewport: { width: height, height: width } }), deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => ok(false, `${app}, ${device}: page error: ${e.message}`));
  const name = `${app}, ${device}`;
  const shot = (n) => shots && page.screenshot({ path: `${shots}/slides-${key}-${device.replace(/\W+/g, '-')}-${n}.jpg`, type: 'jpeg', quality: 80 });
  const sheet = page.locator('.fm-sheet');
  const menu = async () => {
    if (!(await sheet.count())) await page.locator('.dm-btn:visible').first().click();
    await sheet.waitFor();
    await page.waitForTimeout(400);
  };
  const shut = async () => {
    if (await sheet.count()) await page.locator('.dm-btn:visible').first().click();
    await page.waitForTimeout(500);
  };
  await page.goto(url);
  await page.waitForSelector(key === 'field' ? '.field-start' : '.start-mode-field');
  await page.locator(key === 'field' ? '.start-mode:has-text("Plan")' : '.start-mode-field').click();
  await page.waitForSelector('.field-wrap canvas');
  await page.waitForTimeout(900);
  const btn = (n) => page.getByRole('button', { name: n, exact: true });
  /** A short lane between bunkers, over none of them, so the slide has a key. */
  await btn('Lane').click();
  await page.waitForTimeout(300);
  await page.mouse.move(...(await spotOnGlass(page, 18, 62)));
  await page.mouse.down();
  await page.mouse.move(...(await spotOnGlass(page, 36, 60)), { steps: 6 });
  await page.mouse.up();
  await btn('Set').click();
  await menu();
  await page.locator('.fm-one button', { hasText: 'Save or send' }).click();
  await page.getByRole('button', { name: new RegExp('^Take a ' + slide) }).click();
  await page.getByText(slide + ' 1 added').waitFor();
  await page.waitForTimeout(100);
  const [said, card] = await Promise.all(['.editor > .toast', '.fc-slides'].map((q) => page.locator(q).boundingBox()));
  ok(said.y + said.height <= card.y || said.y >= card.y + card.height || said.x + said.width <= card.x || said.x >= card.x + card.width, `${name}: “${slide} 1 added” isn't on the tray`);
  await shut();
  /** The tray as it starts, and opened or folded. */
  const tray = async (where) => {
    for (const again of [false, true]) {
      const open = !!(await page.locator('.st-thumb').count());
      const bad = await under(page);
      await shot(`${where.replace(/\W+/g, '-')}-${open ? 'open' : 'folded'}`);
      ok(!bad, `${name}: ${where}, the ${open ? 'open' : 'folded'} tray covers no button and is under none${bad && ` (${bad})`}`);
      if (!again) await page.locator(open ? '.fc-slides .fc-fold' : '.fc-slides .fc-chip').click({ timeout: 10000 }).catch(() => ok(false, `${name}: ${where}, it can be ${open ? 'folded' : 'opened'}`));
      await page.waitForTimeout(300);
    }
  };
  if (!(await page.locator('.st-thumb').count())) await page.locator('.fc-slides .fc-chip').click({ timeout: 10000 }).catch(() => {});
  if (await page.locator('.st-thumb').count()) {
    const [left, right] = await redOnSlide(page);
    ok(left > 5000 && Math.abs(left - right) < left * 0.02, `${name}: nothing covers the field on its slide (bunkers on the left ${left}, on the right ${right})`);
  }
  await btn('Undo').click();
  await btn('Redo').waitFor();
  await tray('Plan');
  await btn('Lane').click();
  await page.waitForTimeout(200);
  const aside = !(await page.locator('.fc-slides').isVisible());
  await page.locator('.fm-plan-done').click();
  await page.waitForTimeout(200);
  ok(aside && (await page.locator('.fc-slides').isVisible()), `${name}: it steps aside while a line is drawn, then it's back`);
  await btn('Switch to 3D').click();
  await page.waitForSelector('.view3d .hstick');
  await page.waitForTimeout(1500);
  await tray('Plan in 3D');
  await ctx.close();
}

const servers = await Promise.all(APPS.map(async (a) => ({ ...a, ...(await serveDist(undefined, { dir: a.dir })) })));
const all = servers.flatMap((a) => DEVICES.map((d) => () => check(a, d).catch((e) => ok(false, `${a.app}, ${d}: stopped: ${e.message.split('\n').slice(0, 3).join(' ')}`))));
await Promise.all([0, 1, 2].map(async () => { for (let next = all.shift(); next; next = all.shift()) await next(); }));
await browser.close();
servers.forEach((s) => s.close());
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
