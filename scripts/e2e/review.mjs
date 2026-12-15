// Plan B step 7 (Review), on the built app (run after `npm run build`):
//   node scripts/e2e/review.mjs [--device="iPhone 15"]
// Review › Games lists the event's tracked games with scores and opens Replay. A second staff copy of a game that
// missed a point is lined up by the score at each point's start: no extra points appear, and a disagreement
// shows as "to settle", which opens Stats › Combine staff logs.
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPad Pro 11')], serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// Adds a second staff copy of the newest tracked game with 4 or more points. It missed the second point and its
// score was fixed to the board for the next one; for the first point it has one player going out a beat later.
const addCopy = () =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const o = indexedDB.open('keyval-store');
        o.onsuccess = () => {
          const s = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
          const all = s.getAll();
          const keys = s.getAllKeys();
          keys.onsuccess = () => {
            try {
            const m = Object.fromEntries(keys.result.map((k, i) => [k, all.result[i]]));
            const idx = m['track:matches'];
            const tour = localStorage.getItem('dodgy:review:tour');
            const ids = idx.filter((x) => !tour || x.tournamentId === tour).sort((x, y) => y.createdAt - x.createdAt);
            const base = ids.map((x) => m['track:match:' + x.id]).find((x) => x && x.points.length >= 4);
            if (!base) return done(null);
            let a = 0, b = 0;
            const starts = base.points.map((p) => { const st = [a, b]; if (p.winner === 'A') a++; else if (p.winner === 'B') b++; return st; });
            const pts = base.points.filter((_, i) => i !== 1).map((p, i) => ({ ...p, start: i === 1 ? starts[2] : undefined }));
            const ev = pts[0].events.find((e) => e.kind === 'out');
            if (ev) pts[0] = { ...pts[0], events: pts[0].events.map((e) => (e === ev ? { ...e, beat: e.beat + 1 } : e)) };
            const copy = { ...base, id: base.id + '-e2e', staffName: 'E2E', points: pts, imported: true, picks: {}, createdAt: base.createdAt + 1 };
            s.put(copy, 'track:match:' + copy.id);
            s.put([...idx, { ...idx.find((x) => x.id === base.id), id: copy.id }], 'track:matches');
            s.transaction.oncomplete = () => done({ points: base.points.length, out: !!ev, tour: base.tournamentId });
            } catch (e) { done({ error: String(e) }); }
          };
        };
      }),
  );
const openGames = async () => {
  await page.evaluate(() => [...document.querySelectorAll('.side-rail button')].find((b) => b.textContent.trim() === 'Review')?.click());
  await page.waitForTimeout(500);
  await page.locator('.mode-tab', { hasText: 'Games' }).click();
  await page.waitForSelector('.review-home');
  await page.waitForTimeout(800);
};

await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.waitForTimeout(2500);
await openGames();
const rows = await page.locator('.rv-games li').count();
check(rows > 0, `Review › Games lists the event's tracked games (${rows})`);
check(/[WLT] \d+–\d+/.test(await page.locator('.rv-result').first().innerText()), 'each game shows its score');

// A second staff copy of the newest game, missing its second point, with the score fixed to the board after.
const made = await addCopy();
console.log('  ', JSON.stringify(made));
check(!!made && !made.error, 'a second staff copy was added');
await page.evaluate((t) => localStorage.setItem('dodgy:review:tour', t), made.tour);
await page.reload();
await page.waitForSelector('.app-shell');
await openGames();
const info = await page.locator('.rv-games li', { hasText: '2 staff copies' }).first().innerText();
check(info.includes(`${made.points} points`) && info.includes('1 to settle'), `the copies line up by score: ${made.points} points and only the one real disagreement (${info.replace(/\n/g, ' | ')})`);
if (made.out) {
  check(await page.locator('.rv-settle').isVisible(), 'the disagreement shows as a thing to settle');
  await page.locator('.rv-settle').click();
  await page.waitForTimeout(1200);
  check(await page.locator('.tab.on', { hasText: 'Combine staff logs' }).isVisible(), 'and opens Stats › Combine staff logs');
  await openGames();
}
await page.locator('.rv-games li button').first().click();
await page.waitForTimeout(1500);
check(await page.locator('.tab.on', { hasText: 'Replay' }).isVisible(), 'a game opens in Replay');
check(errors.length === 0, `no page errors${errors.length ? ': ' + errors[0] : ''}`);
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
