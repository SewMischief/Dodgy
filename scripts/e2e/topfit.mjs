// 3D walk top row vs. the floating Options card (Dec 17), on the built app (run after `npm run build`):
//   node scripts/e2e/topfit.mjs [folder for screenshots]
// On phones the top row wraps to two or three lines. The Options chip, the open Options card, and the minimap must
// sit below every top-row button with nothing drawn over them, in each theme, upright and sideways, in Review and Plan. The iPad keeps its spot.
import { chromium, devices, serveDist } from './serve.mjs';

const shots = process.argv[2];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const THEMES = ['lodgeday', 'clear', 'lodge', 'sunmax', 'dbs', 'eink', 'whiteblack'];
const DEVICES = ['iPhone 15 Pro', 'iPhone 15 Pro landscape', 'iPhone SE', 'iPhone SE landscape', 'Pixel 7', 'iPad Pro 11', 'iPad Pro 11 landscape'];

const server = await serveDist();
const browser = await chromium.launch();
for (const name of DEVICES) {
  const ctx = await browser.newContext({ ...devices[name], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(1200);
  for (const theme of THEMES) {
    for (const review of [true, false]) {
      await page.evaluate(([theme, review]) => new Promise((done) => {
        localStorage.setItem('dodgy:place', JSON.stringify({ name: 'editor', id: 'worldcup-2026', walk: true, review, in3d: true }));
        // Fresh spots: the cards start where they would the first time (Options folded on phones).
        for (const k of Object.keys(localStorage)) if (k.startsWith('dodgy:float:')) localStorage.removeItem(k);
        const o = indexedDB.open('keyval-store');
        o.onsuccess = () => {
          const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
          const g = st.get('settings');
          g.onsuccess = () => { st.put({ ...(g.result || {}), viewStyle: theme }, 'settings'); st.transaction.oncomplete = done; };
        };
      }), [theme, review]);
      await page.reload();
      await page.waitForSelector('.v3-top .dim-seg');
      await page.waitForTimeout(700);
      const tag = `${name}, ${theme}, ${review ? 'Review' : 'Plan'}`;
      const look = await page.evaluate(() => document.documentElement.dataset.look);
      if (look !== theme) check(false, `${tag}: theme didn't apply (${look})`);
      const measure = () => page.evaluate(() => {
        const box = (e) => e.getBoundingClientRect();
        const shown = (b) => b.width > 0 && b.height > 0;
        const btns = [...document.querySelectorAll('.v3-top button, .v3-top .dim-seg')].map(box).filter(shown);
        const rowBottom = Math.max(...btns.map((b) => b.bottom));
        const clear = (b) => btns.every((t) => b.bottom <= t.top || b.top >= t.bottom || b.right <= t.left || b.left >= t.right);
        const card = document.querySelector('.view3d .fc-zone.z-3d .fc');
        const mini = document.querySelector('.view3d .minimap');
        const c = box(card);
        const m = mini && box(mini);
        // Nothing (the joystick, say) is drawn over the card: its middle and its four inner corners answer a tap.
        const pts = [[0.5, 0.5], [0.1, 0.2], [0.9, 0.2], [0.1, 0.8], [0.9, 0.8]].map(([x, y]) => [c.left + c.width * x, c.top + Math.min(c.height * y, 40 * y + 4)]);
        const onTop = pts.every(([x, y]) => card.contains(document.elementFromPoint(x, y)));
        return { open: card.classList.contains('fc-open'), top: Math.round(c.top), rowBottom: Math.round(rowBottom), clear: clear(c) && onTop, onTop, mini: !m || !shown(m) || clear(m) };
      });
      let m = await measure();
      check(m.clear && m.top >= m.rowBottom, `${tag}: Options ${m.open ? 'card' : 'chip'} (top ${m.top}) is below the top row (bottom ${m.rowBottom}) with nothing drawn over it`);
      check(m.mini, `${tag}: minimap clear of the top row`);
      if (name.startsWith('iPad')) check(m.top === 72, `${tag}: iPad Options card at its old spot (72 px)`);
      if (shots && theme === 'lodgeday' && review) await page.screenshot({ path: `${shots}/${name.replace(/ /g, '-')}-chip.png` });
      if (!m.open) {
        await page.locator('.view3d .fc-chip').click({ force: true });
        await page.waitForTimeout(300);
        m = await measure();
        check(m.open && m.clear && m.top >= m.rowBottom, `${tag}: opened Options card (top ${m.top}) is below the top row`);
        if (shots && theme === 'lodgeday' && review) await page.screenshot({ path: `${shots}/${name.replace(/ /g, '-')}-open.png` });
      }
    }
  }
  await ctx.close();
}
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
