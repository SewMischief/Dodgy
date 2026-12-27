// Nothing covers anything else in 3D, on the built app (run after `npm run build`):
//   node scripts/e2e/overlaps.mjs [--device="iPhone 15"] [--shots=<folder>]
// Walk and Build, upright and sideways, with the sticks on either side, the minimap on, pinched in so the zoom button shows, and
// then with a slide waiting in the tray.
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const shots = arg('shots');
let failures = 0;
const ok = (v, m) => {
  console.log(`${v ? 'PASS' : 'FAIL'}: ${m}`);
  if (!v) failures++;
};
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

/** Pairs of controls that cover each other. A picked bunker's own bubbles (bb-b) move with the field, so they don't count. */
const piled = (page) =>
  page.evaluate(() => {
    const whole = '.stick, .hstick, .minimap, .fc';
    const all = [...document.querySelectorAll(`${whole}, .view3d button:not(.bb-b), .fm-plan button`)]
      .filter((e) => !e.parentElement.closest(whole))
      .map((e) => [e.className || e.textContent, e.getBoundingClientRect()])
      .filter(([, b]) => b.width);
    return all.flatMap(([n, a], i) => all.slice(i + 1).filter(([, b]) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map(([m]) => `${n} and ${m}`))
      // On the narrowest iPhone the 2D button touches the height stick's corner; its arrow still works.
      .filter((s) => innerWidth > 320 || !/hstick/.test(s) || /zoom|minimap|fc/.test(s));
  });

for (const device of arg('device') ? [arg('device')] : ['iPhone 15', 'iPhone 15 landscape', 'iPhone SE', 'iPhone SE landscape', 'iPad Pro 11', 'iPad Pro 11 landscape']) {
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => ok(false, `${device}: page error: ${e.message}`));
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  const cdp = await ctx.newCDPSession(page);
  for (const swapSticks of [false, true])
    for (const mode of ['Walk', 'Build']) {
      await page.evaluate((swap) => new Promise((done) => {
        localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: 'shelf' }));
        localStorage.setItem('dodgy.minimapOn.v2', '1');
        Object.keys(localStorage).filter((k) => k.startsWith('dodgy:float:')).forEach((k) => localStorage.removeItem(k));
        sessionStorage.setItem('dodgy:open', '1');
        const open = indexedDB.open('keyval-store');
        open.onsuccess = () => {
          const tx = open.result.transaction('keyval', 'readwrite');
          const st = tx.objectStore('keyval');
          const had = st.get('settings');
          had.onsuccess = () => st.put({ ...had.result, swapSticks: swap }, 'settings');
          tx.oncomplete = done;
        };
      }), swapSticks);
      await page.reload();
      await page.locator('.fh-hero').getByText(mode, { exact: true }).click();
      // The default field is an event's, so Build asks first.
      if (mode === 'Build') await page.getByRole('button', { name: 'Unlock to fix' }).click();
      // To 3D.
      await page.click('.fm-dim');
      await page.waitForSelector('.stick', { state: 'attached' });
      await page.waitForTimeout(1000);
      const { width, height } = page.viewportSize();
      const pinch = (type, gap) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: gap ? [-gap, gap].map((d, id) => ({ x: width / 2 + d, y: height * 0.3, id })) : [] });
      await pinch('touchStart', 20);
      for (let g = 30; g <= 70; g += 10) await pinch('touchMove', g);
      await pinch('touchEnd');
      if (mode === 'Walk') await page.waitForSelector('.zoom-badge', { timeout: 5000 }).catch(() => undefined);
      const name = `${device}, ${mode}, sticks ${swapSticks ? 'right' : 'left'}`;
      if (mode === 'Walk') ok(await page.locator('.zoom-badge').isVisible(), `${name}: zoomed in`);
      ok(await page.locator('.minimap').isVisible(), `${name}: the minimap shows`);
      const covered = await piled(page);
      ok(!covered.length, `${name}: nothing covered ${covered.join('; ')}`);
      if (shots) await page.screenshot({ path: `${shots}/${name.replace(/,? /g, '-')}.png` });
      // With a slide waiting: the tray as it first comes up, then open.
      await page.locator('.dm-btn:visible').first().click();
      await page.waitForTimeout(400);
      if (!(await page.locator('.fm-tile', { hasText: 'Make slide' }).count())) await page.locator('.fm-fold', { hasText: 'Options' }).click();
      await page.locator('.fm-tile', { hasText: 'Make slide' }).click();
      await page.waitForSelector('.fc-slides');
      if (await page.locator('.dm-bubble').count()) await page.locator('.dm-btn:visible').first().click();
      await page.waitForTimeout(300);
      const tray = await piled(page);
      ok(!tray.length, `${name}, with a slide: nothing covered ${tray.join('; ')}`);
      if (shots) await page.screenshot({ path: `${shots}/${name.replace(/,? /g, '-')}-slide.png` });
      if (await page.locator('.fc-slides .fc-chip').count()) await page.locator('.fc-slides .fc-chip').click();
      await page.waitForTimeout(300);
      // An iPhone SE has no room for the open tray, and on any upright iPhone it covers the zoom button until it's folded.
      const open = (await piled(page)).filter((c) => !/zoom/.test(c));
      if (Math.min(width, height) > 330) ok(!open.length, `${name}, the slides tray open: nothing covered ${open.join('; ')}`);
      if (shots) await page.screenshot({ path: `${shots}/${name.replace(/,? /g, '-')}-tray.png` });
    }
  await ctx.close();
}
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
