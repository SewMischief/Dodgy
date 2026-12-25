// Shared by the scripts in this folder: serves the built app (dist/) on a local port, and loads Playwright
// from the machine (it isn't a project dependency, so the app's own install stays lean).
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

export const { chromium, devices } = createRequire(import.meta.url)('playwright');
export const dist = new URL('../../dist/', import.meta.url).pathname;
export const fieldDist = new URL('../../dist-field/', import.meta.url).pathname;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };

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

/** Opens Scout on a running point with five players a side, from the first tournament that has a layout and two full teams. */
export async function openRunningPoint(page) {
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
}
