// Fit-B roster fit (Dec 16), on the built app (run after `npm run build`):
//   node scripts/e2e/rosterfit.mjs
// On a sideways iPhone all 5 roster circles of each team fit in their column, and none sit under Undo, Shoot, or Next.
// The iPad keeps its 150 px roster columns with Undo above Shoot.
import { chromium, devices, serveDist } from './serve.mjs';

let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};

const server = await serveDist();
const browser = await chromium.launch();
for (const name of ['iPhone 15 Pro landscape', 'iPhone SE landscape', 'iPad Pro 11 landscape']) {
  const ctx = await browser.newContext({ ...devices[name], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(1500);
  // A started point with five players a side, from the first tournament that has a layout and two full teams.
  await page.evaluate(() => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      const r = st.get('track:tournaments');
      r.onsuccess = () => {
        const t = r.result.find((x) => x.layoutId && x.teams.filter((tm) => tm.players.length >= 5).length >= 2);
        const [ta, tb] = t.teams.filter((tm) => tm.players.length >= 5);
        const ids = (tm) => tm.players.slice(0, 5).map((p) => p.id);
        const head = { id: 'fit', key: 'fit', tournamentId: t.id, teamA: ta.id, teamB: tb.id, createdAt: 1, updatedAt: 1 };
        st.put({ ...head, pitA: 'left', timeoutsA: 0, timeoutsB: 0, points: [{ id: 'p', sideA: 'left', lineupA: ids(ta), lineupB: ids(tb), events: [], beats: [1, 0, 0], started: true }] }, 'track:match:fit');
        const g = st.get('track:matches');
        g.onsuccess = () => { st.put([...(g.result || []), head], 'track:matches'); done(); };
      };
    };
  }));
  await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'match', id: 'fit' }, title: 'Track' })));
  await page.reload();
  await page.waitForSelector('.match-body.tracking .tchip');
  await page.waitForTimeout(800);
  const m = await page.evaluate(() => {
    const box = (e) => e.getBoundingClientRect();
    const thumbs = [...document.querySelectorAll('.thumb')].map(box);
    const cols = [...document.querySelectorAll('.match-body.tracking .team-col')].map((c) => {
      const cb = box(c);
      const chips = [...c.querySelectorAll('.tchip')].map(box);
      return {
        width: Math.round(cb.width),
        chips: chips.length,
        inside: chips.every((b) => b.top >= cb.top - 1 && b.bottom <= cb.bottom + 1 && b.left >= cb.left - 1 && b.right <= cb.right + 1),
        clear: chips.every((b) => thumbs.every((t) => b.bottom <= t.top || b.top >= t.bottom || b.right <= t.left || b.left >= t.right)),
      };
    });
    const u = box(document.querySelector('.thumb.undo'));
    const s = box(document.querySelector('.thumb.shoot'));
    return { cols, sideBySide: Math.abs(u.top - s.top) < 2, undoAbove: u.bottom <= s.top + 1 };
  });
  for (const [i, c] of m.cols.entries()) {
    check(c.chips === 5 && c.inside && c.clear, `${name}: team ${i + 1} shows all 5 circles in its column, clear of the thumb buttons`);
  }
  if (name.startsWith('iPad')) {
    check(m.cols.every((c) => c.width === 150) && m.undoAbove, 'iPad: 150 px roster columns, Undo above Shoot (unchanged)');
  } else {
    check(m.sideBySide, `${name}: Undo and Shoot side by side`);
  }
  await ctx.close();
}
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
