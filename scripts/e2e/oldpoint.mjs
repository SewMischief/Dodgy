// A point scouted in team moments before v3.89, sent back to player picking and started again (run after `npm run build`):
//   node scripts/e2e/oldpoint.mjs
// It keeps its team moments: read as each player's own steps, two different moments would become one step.
import { chromium, devices, openRunningPoint, serveDist } from './serve.mjs';

const server = await serveDist();
const browser = await chromium.launch();
const page = await (await browser.newContext({ ...devices['iPad Pro 11'], serviceWorkers: 'block' })).newPage();
await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.waitForTimeout(2000);
await openRunningPoint(page);
const store = (change) => page.evaluate((change) => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => {
    const t = o.result.transaction('keyval', 'readwrite');
    const st = t.objectStore('keyval');
    let m;
    st.get('track:match:fit').onsuccess = (e) => {
      m = e.target.result;
      if (!change) return;
      const [p] = m.points;
      const who = { team: 'A', player: p.lineupA[0], kind: 'move', beat: 1 };
      m.film = false;
      m.points = [{ ...p, started: false, beats: [1, 1, 0], events: [{ ...who, id: 'a', phase: 0, x: 30, y: 20 }, { ...who, id: 'b', phase: 1, x: 60, y: 20 }] }];
      st.put(m, 'track:match:fit');
    };
    t.oncomplete = () => done(m.points[0]);
  };
}), change);
await page.waitForSelector('.thumb.next');
await store(true);
await page.reload();
await page.locator('.thumb.start').tap();
await page.locator('.thumb.shoot').waitFor();
await page.waitForTimeout(500);
const p = await store(false);
const ok = p.started && !p.steps && p.events.length === 2 && !(await page.locator('.thumb.set').count());
console.log(`${ok ? 'PASS' : 'FAIL'}: an older point started again keeps its team moments`);
await browser.close();
server.close();
process.exitCode = ok ? 0 : 1;
