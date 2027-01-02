// Shared by the scripts in this folder: serves the built app (dist/) on a local port, and loads Playwright
// from the machine (it isn't a project dependency, so the app's own install stays lean).
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

export const { chromium, devices } = createRequire(import.meta.url)('playwright');
export const dist = new URL('../../dist/', import.meta.url).pathname;
export const fieldDist = new URL('../../dist-field/', import.meta.url).pathname;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };

/** Play (src/play) once it's open and ready: the game's own page, in its frame over the field. */
export async function gameIn(page) {
  const game = await (await page.waitForSelector('.play-game iframe')).contentFrame();
  await game.waitForSelector('#load', { state: 'detached', timeout: 60000 });
  await game.waitForSelector('#play');
  return game;
}

/**
 * Starts a server for dist/, or `dir` (Field Day's is `fieldDist`). Returns its address and a way to stop it.
 * `cut()` drops the server for good, as losing the internet would (the service worker loses it too).
 * `swap(path)` may return other text for a file, as a check that needs a "new version" does.
 * Unless `locked` is set, each page opens past the logo lock (as if the logo had been held), and an iPad (by its user
 * agent) reports five touch points the way a real one does, so it gets the iPad layout (html.tablet). Before this
 * (review RV5, Dec 22) every check stopped at the lock, and iPads were checked with the wide layout.
 */
const PAST_LOCK = `<script>try{localStorage.getItem('dodgy:guest')||localStorage.setItem('dodgy:guest','{"key":"held-logo"}')}catch(e){}if(/iPad/.test(navigator.userAgent))Object.defineProperty(Navigator.prototype,'maxTouchPoints',{get:function(){return 5}});</script>`;
export async function serveDist(swap = () => undefined, { locked = false, dir = dist } = {}) {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
    try {
      const file = join(dir, path.endsWith('/') ? path + 'index.html' : path);
      let body = swap(path) ?? readFileSync(file);
      if (!locked && extname(file) === '.html') body = String(body).replace('<head>', '<head>' + PAST_LOCK);
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close(), cut: () => (server.close(), server.closeAllConnections()) };
}

/**
 * Opens Scout on a point with five players a side, from the first tournament that has a layout and two full teams. It's
 * a point begun before v3.89, with team moments, unless `fresh`: then it's ready for Start, and asks live or video.
 * A fresh one has the mark that Watch everyone left on the next point before v3.92. `tour` picks another tournament.
 */
export async function openRunningPoint(page, { fresh = false, tour } = {}) {
  await page.evaluate(({ fresh, tour }) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      const r = st.get('track:tournaments');
      r.onsuccess = () => {
        const t = r.result.find((x) => (tour ? x.id === tour : x.layoutId && x.teams.filter((tm) => tm.players.length >= 5).length >= 2));
        const [ta, tb] = t.teams.filter((tm) => tm.players.length >= 5);
        const ids = (tm) => tm.players.slice(0, 5).map((p) => p.id);
        const head = { id: 'fit', key: 'fit', tournamentId: t.id, teamA: ta.id, teamB: tb.id, createdAt: 1, updatedAt: 1 };
        st.put({ ...head, pitA: 'left', timeoutsA: 0, timeoutsB: 0, points: [{ id: 'p', sideA: 'left', lineupA: ids(ta), lineupB: ids(tb), events: [], beats: [1, 0, 0], started: !fresh, ...(fresh && { watch: [{ from: 1 }] }) }] }, 'track:match:fit');
        const g = st.get('track:matches');
        g.onsuccess = () => { st.put([...(g.result || []), head], 'track:matches'); done(); };
      };
    };
  }), { fresh, tour });
  await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'match', id: 'fit' }, title: 'Track' })));
  await page.reload();
}

/** Opens the Dodgy menu, unless it already is (a field opens with its menu showing). */
async function openMenu(page) {
  await page.waitForTimeout(300);
  if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
}

/** The pages of the section you're in: the round buttons after Home in the open Dodgy menu, and which one is lit. Leaves the menu closed. */
export async function sectionPages(page) {
  await openMenu(page);
  const pages = await page.locator('.dm-bubble[aria-pressed]').evaluateAll((bs) => bs.map((b) => ({ name: b.textContent, on: b.getAttribute('aria-pressed') === 'true' })));
  await page.locator('.dm-btn:visible').first().click();
  await page.locator('.fm-sheet').waitFor({ state: 'detached' });
  return { names: pages.map((p) => p.name), on: pages.find((p) => p.on)?.name };
}

/** Opens another page of the section you're in ('Rosters', 'Stats'), from its round button in the Dodgy menu. */
export async function openPage(page, name) {
  await openMenu(page);
  await page.locator('.dm-bubble', { hasText: name }).click();
}

/** Opens a page from the Dodgy menu › App settings: 'Library', 'Rules', or 'Profile'. */
export async function openSettings(page, name) {
  await openMenu(page);
  await page.getByRole('button', { name: 'App settings' }).click();
  await page.locator('.dm-more .fm-li', { hasText: name }).click();
}

/** Opens a mode: 'Live' (Home's Scout button), 'Review' (Home's), or 'Prep' (the menu's Switch, to the events). */
export async function openMode(page, mode) {
  await openMenu(page);
  if (mode === 'Prep') return page.locator('.fm-link', { hasText: 'Switch' }).click();
  await page.locator('.dm-bubble', { hasText: 'Home' }).click();
  await page.getByRole('button', { name: mode === 'Live' ? 'Scout' : mode, exact: true }).click();
}

/** Picks World Cup 2026 on Prep, so Prep and Scout open on it: it's over, so nothing does by itself. Leaves Prep open. */
export async function pickWorldCup(page) {
  await openMode(page, 'Prep');
  await page.locator('.ev-card', { hasText: 'World Cup 2026' }).click();
  await page.locator('.ev-title', { hasText: 'World Cup 2026' }).waitFor();
}

/** Taps something a page keeps in the Dodgy menu ('Import file', 'Practice game'). */
export async function openMenuItem(page, name) {
  await openMenu(page);
  await page.locator('.fm-sheet button', { hasText: name }).first().click();
}

/** Opens Scout's practice game, from the Dodgy menu. */
export async function openPractice(page) {
  await openMode(page, 'Live');
  await openMenuItem(page, 'Practice game');
}

/** Goes to 3D from a field's Walk, unless it's there: Field Day's opens in 3D, and Dodgy's on the flat field. */
export async function in3D(page) {
  await page.locator('.fm-dim:visible').first().waitFor();
  const button = page.getByRole('button', { name: 'Switch to 3D' });
  if (await button.isVisible()) await button.click();
}

/** On Review › Games, opens the first bracket or round that has a replay. */
/** Opens New field: the + on Dodgy's Fields, and on Field Day's Home, New in the row (iPad) or the Switch layout list (phone). */
export async function openNewField(page) {
  if (await page.locator('.pg-add').count()) return page.locator('.pg-add').click();
  if (!(await page.locator('.field-switch').isVisible())) return page.locator('.field-strip .field-new').click();
  await page.locator('.field-switch').click();
  await page.locator('.field-list .field-new').click();
}

/** Picks Rename, Share file, Duplicate, and so on for the layout up top on Field Day's Home. */
export async function layoutOption(page, name) {
  if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
  await page.locator('.fm-fold', { hasText: 'Rename, share, or copy' }).click();
  await page.locator('.menu-list .btn', { hasText: name }).click();
}

export const openReplays = (page) => page.locator('.rv-group .fm-fold', { hasText: 'replay' }).first().click();

/** The device runs out of room, or has some again. Each save fails as it's finishing, as a full disk makes it. */
export const noRoom = (page, on) => page.evaluate((on) => {
  const p = IDBObjectStore.prototype;
  p.real ??= p.put;
  p.put = !on ? p.real : function (...a) {
    const r = p.real.apply(this, a);
    r.addEventListener('success', () => this.transaction.abort());
    return r;
  };
}, on);

/** Where a spot of Plan's 2D field (feet) is on the glass, with the field lying down or, on an upright phone, on end. */
export const spotOnGlass = (page, x, y) => page.evaluate(([x, y]) => {
  const st = window.Konva.stages.at(-1), r = st.container().getBoundingClientRect();
  const p = st.findOne('.bg').getParent().getAbsoluteTransform().point({ x, y });
  return [r.left + p.x, r.top + p.y];
}, [x, y]);
