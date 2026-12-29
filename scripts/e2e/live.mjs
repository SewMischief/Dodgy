// Plan B step 3 checks (Live), on the built app (run after `npm run build`):
//   node scripts/e2e/live.mjs [--device="Pixel 7"]
// The seeded World Cup 2026 event is made Live with one game still to play, then: the next game opens in one tap
// with both teams filled in (and the same tap reopens it), Live has Now and Scout (Now › Field view shows the field), Rule help, the outdoor
// look, a practice game that never reaches real lists, and broadcast time saved on the point.
import { chromium, devices, openMenuItem, openMode, openPage, sectionPages, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const device = devices[arg('device', 'iPad Pro 11')];
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...device, serviceWorkers: 'block' });
const page = await ctx.newPage();

const closeSheets = async () => {
  for (const b of await page.locator('.sheet [aria-label="Close"]').all()) await b.click().catch(() => {});
  if (await page.getByRole('button', { name: 'Close the menu' }).count()) await page.getByRole('button', { name: 'Close the menu' }).click();
};
/** Runs fn(get, put) against Dodgy's IndexedDB store inside the page. */
const idb = (fn, argv) =>
  page.evaluate(
    ([src, a]) =>
      new Promise((done, fail) => {
        const o = indexedDB.open('keyval-store');
        o.onerror = () => fail(o.error);
        o.onsuccess = async () => {
          const db = o.result;
          const req = (mode, f) => new Promise((ok) => { const r = f(db.transaction('keyval', mode).objectStore('keyval')); r.onsuccess = () => ok(r.result); });
          const get = (k) => req('readonly', (s) => s.get(k));
          const put = (k, v) => req('readwrite', (s) => s.put(v, k));
          done(await new Function('get', 'put', 'a', `return (${src})(get, put, a)`)(get, put, a));
        };
      }),
    [fn.toString(), argv],
  );

await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.waitForTimeout(1500); // the one-time startup steps finish

// Make the World Cup 2026 event Live, with its last game for our team still to play.
const setup = await idb(async (get, put) => {
  const idx = await get('events:index');
  const tours = await get('track:tournaments');
  for (const s of idx) {
    const e = await get('event:' + s.id);
    const t = tours.find((x) => x.id === e?.tournamentId && x.games?.length && x.teams.some((tm) => tm.ours));
    if (!t) continue;
    const ours = t.teams.find((tm) => tm.ours).id;
    const mine = t.games.filter((g) => g.a === ours || g.b === ours);
    const g = mine[mine.length - 1];
    g.upcoming = true;
    t.games.forEach((x) => { if (x !== g) delete x.upcoming; });
    await put('track:tournaments', tours);
    await put('event:' + e.id, { ...e, status: 'live', liveAt: Date.now() });
    await put('events:index', idx.map((x) => (x.id === e.id ? { ...x, status: 'live' } : x)));
    const opp = t.teams.find((tm) => tm.id === (g.a === ours ? g.b : g.a)).name;
    return { event: e.name, opp, ours: t.teams.find((tm) => tm.ours).name, layout: !!e.layoutIds?.[0] };
  }
  return null;
});
check(!!setup, `a seeded event can be made Live (${setup?.event}, next game vs ${setup?.opp})`);
await page.evaluate(() => { localStorage.removeItem('dodgy:place'); sessionStorage.clear(); });
await page.reload();
await page.waitForSelector('.start-mode-field');
await openMode(page, 'Live');
await page.waitForSelector('.ev-go', { timeout: 10000 }).catch(() => {});
const live = await sectionPages(page);
check(live.on === 'Now', 'with an event Live, Home’s Scout button opens Live › Now');
check(live.names.join() === 'Now,Scout', `Live's pages are ${live.names.join(', ')}`);
const go = page.locator('.ev-go');
check(((await go.textContent()) ?? '').includes(setup?.opp ?? '?'), `the big button names the next game: "${await go.textContent()}"`);

// One tap: the game opens with both teams filled in.
await go.click();
await page.waitForSelector('.match', { timeout: 10000 }).catch(() => {});
const top = (await page.locator('.match').textContent().catch(() => '')) ?? '';
const last = (n) => n?.trim().split(/\s+/).at(-1) ?? '?';
check(top.includes(last(setup?.ours)) && top.includes(last(setup?.opp)), 'one tap opens the next game with both teams filled in');
await closeSheets();

// Broadcast time on this point, then the same tap reopens the same game (no second copy).
await page.getByRole('button', { name: 'Match menu' }).click();
await page.locator('.mm summary', { hasText: 'Game settings' }).click();
await page.locator('.mm summary', { hasText: 'Broadcast time' }).click();
await page.getByPlaceholder('https://youtube.com/…').fill('https://youtu.be/abc?t=5025');
await page.getByPlaceholder('1:23:45').click();
await page.waitForTimeout(300);
check((await page.getByPlaceholder('1:23:45').inputValue()) === '1:23:45', 'a pasted YouTube link with a time fills in the point’s stream time');
await closeSheets();
await page.waitForTimeout(300);
const saved = await idb(async (get) => {
  const idx = await get('track:matches');
  const m = await get('track:match:' + idx.sort((a, b) => b.createdAt - a.createdAt)[0].id);
  return { video: m.video, stream: m.points[m.points.length - 1].stream, key: m.key, copies: idx.filter((x) => x.key === m.key).length };
});
check(saved.video === 'https://youtu.be/abc?t=5025' && saved.stream === 5025, 'the video link and the point’s stream time are saved');
// During a game the bars step aside; Back, then Now, returns to the Live page.
const toNow = async () => {
  await page.locator('.match-menu-btn').click();
  await page.locator('.fm-sheet .pg-link').click();
  await page.waitForTimeout(400);
  await closeSheets();
  await openPage(page, 'Now');
  await page.locator('.ev-go').waitFor({ timeout: 8000 }).catch(async () => {
    await page.screenshot({ path: '/tmp/live-fail.png' });
    console.log('DEBUG', (await page.locator('.app-page').textContent()).slice(0, 300));
  });
};
await toNow();
await page.locator('.ev-go').click();
await page.waitForSelector('.match', { timeout: 10000 }).catch(() => {});
const again = await idb(async (get, _p, key) => (await get('track:matches')).filter((x) => x.key === key).length, saved.key);
check(again === 1, 'tapping it again reopens the same game, with no second copy');

// Game over tapped, and no score in the schedule yet: Now goes on, and the game says Done. Reopened, it's next again.
const setOver = (endedAt) => idb(async (get, put, [key, endedAt]) => {
  const idx = await get('track:matches');
  for (const x of idx) if (x.key === key) { x.endedAt = endedAt; await put('track:match:' + x.id, { ...(await get('track:match:' + x.id)), endedAt }); }
  await put('track:matches', idx);
}, [saved.key, endedAt]);
await setOver(1);
await toNow();
await page.waitForTimeout(400);
check(!(await page.locator('.ev-go').innerText()).includes(setup.opp) && /Done/.test(await page.locator('.ev-games').innerText()), 'a finished game isn’t offered again, and is marked Done');
await setOver(undefined);
await page.reload();
await page.waitForSelector('.app-shell');
await page.locator('.ev-go').waitFor({ timeout: 8000 });
await page.waitForTimeout(400);
check((await page.locator('.ev-go').innerText()).includes(setup.opp), 'reopened, it’s the next game again');
await page.locator('.ev-go').click();
await page.waitForSelector('.match', { timeout: 10000 });

// Field, Rule help, and the outdoor look.
await toNow();
if (setup?.layout) {
  await page.getByRole('button', { name: /Field view/ }).click();
  await page.waitForTimeout(1500);
  check((await page.evaluate(() => JSON.parse(localStorage.getItem('dodgy:place')).name)) === 'sandbox' && (await page.locator('.editor').isVisible()), 'Now › Field view opens the event’s layout in Fields, on Walk');
  await page.locator('.dm-btn:visible').first().click();
  await page.locator('.fm-field .pg-link', { hasText: 'Now' }).click();
  await page.waitForTimeout(600);
  check((await page.locator('.pg-title h1').first().textContent()) === 'Now', 'the field’s menu goes straight back to Now');
}
await openPage(page, 'Now');
await page.getByRole('button', { name: /Rule help/ }).click();
await page.waitForTimeout(800);
check((await page.locator('.rules-search').count()) === 1, 'Rule help opens the rules');
await openMode(page, 'Live');
await openPage(page, 'Now');
await page.getByRole('button', { name: /Outdoor look/ }).click();
check((await page.locator('.app-page.outdoor').count()) === 1, 'Outdoor look turns Live high contrast');
await page.waitForTimeout(300); // saved
await page.reload();
await page.waitForSelector('.ev-go', { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(500);
check((await page.locator('.app-page.outdoor').count()) === 1, 'the outdoor look is remembered');
await page.getByRole('button', { name: /Outdoor look/ }).click();

// Practice game: opens, says so, never shows in real lists, and End practice clears it.
await page.getByRole('button', { name: /Practice game/ }).click();
await page.waitForSelector('.practice-bar', { timeout: 10000 }).catch(() => {});
check(await page.locator('.practice-bar').isVisible(), 'Practice game opens with "nothing here counts"');
const sides = await page.locator('.tc-name').allInnerTexts();
check(sides.length === 2 && sides.some((x) => x.trim() === 'Practice'), `each side has a name that says who it is (${sides.map((x) => x.trim()).join(', ')})`);
if (process.argv[2]?.startsWith('--shot=')) await page.screenshot({ path: process.argv[2].slice(7) });
const made = await idb(async (get) => (await get('track:tournaments')).some((t) => t.id === 'practice'));
await page.locator('.match-menu-btn').click();
await page.locator('.fm-sheet .pg-link').click();
await page.waitForTimeout(400);
await closeSheets();
const names = await page.locator('.now-card, .match-open').allTextContents();
check(made && names.length > 0 && !names.some((n) => /practice/i.test(n)), `the practice game is not in Scout’s list of tournaments (${names.length} listed)`);
await openMenuItem(page, 'Practice game');
await page.locator('.practice-bar button').click();
await page.waitForTimeout(800);
const left = await idb(async (get) => ({
  tours: (await get('track:tournaments')).filter((t) => t.id === 'practice').length,
  matches: (await get('track:matches')).filter((m) => m.tournamentId === 'practice').length,
}));
check(left.tours === 0 && left.matches === 0, 'End practice clears it; real games are untouched');

await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
