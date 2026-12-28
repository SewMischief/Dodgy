// An event sent to another device as a file, on the built app (run after `npm run build`):
//   node scripts/e2e/sendevent.mjs [--shots=<folder>]
// Share event on one device, Import file on the other: its event is there on its own layout, Scout is on it, and its game
// opens on that layout. A time changed later comes with the next file, and a score typed in meanwhile stays.
import { readFileSync } from 'node:fs';
import { chromium, devices, openMenuItem, openMode, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();
const NAME = 'Test Open 2027';

async function open(kind) {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${kind}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[kind], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block', acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(2500);
  /** Runs fn(db, put, arg) on everything saved. */
  const store = (fn, arg) => page.evaluate(([src, arg]) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      const [keys, vals] = [st.getAllKeys(), st.getAll()];
      vals.onsuccess = () => {
        const out = new Function('db', 'put', 'arg', `return (${src})(db, put, arg)`)(Object.fromEntries(keys.result.map((k, i) => [k, vals.result[i]])), (k, v) => st.put(v, k), arg);
        st.transaction.oncomplete = () => done(out);
      };
    };
  }), [fn.toString(), arg]);
  const scout = async (start) => {
    await page.evaluate((start) => { localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start, title: 'Scout' })); sessionStorage.setItem('dodgy:open', '1'); }, start);
    await page.reload();
    await page.waitForSelector('.app-page');
    await page.waitForTimeout(700);
  };
  const share = async () => {
    await scout({ name: 'tour', id: 'test27', tab: 'matches' });
    const [d] = await Promise.all([page.waitForEvent('download'), openMenuItem(page, 'Share event')]);
    return readFileSync(await d.path(), 'utf8');
  };
  const bring = async (text) => {
    await scout({ name: 'home' });
    await page.locator('.home input[type=file]').setInputFiles({ name: 'event.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await page.locator('.toast').waitFor();
    const said = await page.locator('.toast').innerText();
    await page.waitForTimeout(500);
    return said;
  };
  const tour = () => store((db) => db['track:tournaments'].find((t) => t.id === 'test27'));
  const pic = async (n) => shots && page.screenshot({ path: `${shots}/sendevent-${kind.replace(/\W+/g, '-')}-${n}.png` });
  return { ctx, page, check, store, scout, share, bring, tour, pic };
}

const run = async (kind) => {
  const [a, b] = await Promise.all([open('iPad Pro 11'), open(kind)]);
  // The sender's own event, with a layout nobody else has.
  await a.store((db, put, name) => {
    const src = db['track:tournaments'].find((t) => t.games?.length && t.layoutId && t.teams.some((x) => x.ours));
    const lay = db['layout:' + src.layoutId];
    const ours = src.teams.find((t) => t.ours);
    const them = src.teams.filter((t) => t !== ours).slice(0, 2);
    const g = (x, time) => ({ round: 'Prelims', a: ours.id, b: x.id, day: 'Fri', time, sa: 0, sb: 0, upcoming: true });
    const now = Date.now();
    put('layout:lay27', { ...lay, id: 'lay27', name: 'Test layout', eventId: 'ev27', event: { name } });
    put('layouts:index', [...(db['layouts:index'] ?? []), { ...(db['layouts:index'] ?? []).find((l) => l.id === lay.id), id: 'lay27', name: 'Test layout' }]);
    put('track:tournaments', [...db['track:tournaments'], { ...src, id: 'test27', name, event: name, layoutId: 'lay27', teams: [ours, ...them], games: [g(them[0], '9:00 AM'), g(them[1], '1:00 PM')], brackets: [], createdAt: now, updatedAt: now }]);
    put('event:ev27', { id: 'ev27', name, place: 'Tampa, FL', start: '2027-02-05', end: '2027-02-07', status: 'setup', layoutIds: ['lay27'], tournamentId: 'test27', checklist: [], createdAt: now, updatedAt: now });
    put('events:index', [...db['events:index'], { id: 'ev27', name, status: 'setup', start: '2027-02-05', updatedAt: now, layouts: 1 }]);
  }, NAME);
  const said = await b.bring(await a.share());
  b.check(said.includes(`Scout is on ${NAME} now`), `Import file says so: "${said}"`);
  await b.pic('imported');
  await b.page.locator('.toast').waitFor({ state: 'detached' });
  b.check((await b.page.locator('.app-page').innerText()).includes(NAME), 'and Scout shows it');
  await b.pic('scout');

  await b.page.evaluate(() => { localStorage.removeItem('dodgy:place'); sessionStorage.clear(); });
  await b.page.goto(server.url);
  await b.page.locator('.start-modes').waitFor();
  await openMode(b.page, 'Prep');
  await b.page.locator('.ev-card.on', { hasText: NAME }).waitFor();
  b.check(/Tampa/.test(await b.page.locator('.app-page').innerText()) || (await b.store((db) => Object.values(db).some((v) => v?.tournamentId === 'test27' && v.place === 'Tampa, FL' && v.layoutIds[0] === 'lay27'))), 'its event is in Prep, with its place and layout');
  await b.pic('prep');
  await b.page.locator('.go-live').click();
  await b.page.locator('.ev-go').waitFor();
  await b.page.waitForTimeout(500);
  await b.page.locator('.ev-go').click();
  await b.page.waitForSelector('.match');
  await b.page.waitForTimeout(500);
  const layout = await b.store((db) => db['track:matches'].filter((m) => m.tournamentId === 'test27').map((m) => db['track:match:' + m.id].layoutId ?? db['track:tournaments'].find((t) => t.id === 'test27').layoutId).join());
  b.check(layout === 'lay27', `its game is on its own layout (${layout})`);

  // A score typed in here, a time moved there, and the file again.
  await b.store((db, put) => put('track:tournaments', db['track:tournaments'].map((t) => (t.id === 'test27' ? { ...t, games: t.games.map((g, i) => (i ? g : { ...g, sa: 5, sb: 3, upcoming: undefined })) } : t))));
  await a.page.evaluate(() => {
    localStorage.setItem('dodgy:rosters:tour', 'test27');
    localStorage.setItem('dodgy:rosters:view', 'schedule');
    localStorage.setItem('dodgy:place', JSON.stringify({ name: 'rosters' }));
    sessionStorage.setItem('dodgy:open', '1');
  });
  await a.page.reload();
  await a.page.getByLabel('Time').nth(1).fill('3:30 PM');
  await a.page.waitForTimeout(400);
  await a.store((db, put) => {
    put('event:ev27', { ...db['event:ev27'], place: 'Waco, TX' });
    put('track:tournaments', db['track:tournaments'].map((t) => (t.id === 'test27' ? { ...t, teams: t.teams.map((x, i) => (i ? x : { ...x, players: x.players.map((p, j) => (j ? p : { ...p, number: '00' })) })) } : t)));
  });
  const again = await b.bring(await a.share());
  b.check(again === `New for ${NAME}: the place, teams and players, and the schedule`, `it says what's new: "${again}"`);
  await b.pic('again');
  const [place, number] = await b.store((db) => [Object.values(db).find((v) => v?.tournamentId === 'test27' && v.layoutIds)?.place, db['track:tournaments'].find((t) => t.id === 'test27').teams[0].players[0].number]);
  b.check(place === 'Waco, TX' && number === '00', `the changed place and number came too (${place}, ${number})`);
  const games = (await b.tour()).games.map((g) => `${g.time} ${g.upcoming ? 'next' : `${g.sa}-${g.sb}`}`).join(', ');
  b.check(games === '9:00 AM 5-3, 3:30 PM next', `sent again, the new time is there and the score stays (${games})`);

  // The place changed on both: mine stays, and it says so.
  const place2 = (d, place) => d.store((db, put, place) => { const [k, e] = Object.entries(db).find(([, v]) => v?.tournamentId === 'test27' && v.layoutIds); put(k, { ...e, place }); }, place);
  await Promise.all([place2(a, 'Mesa, AZ'), place2(b, 'Reno, NV')]);
  const both = await b.bring(await a.share());
  b.check(both === `Nothing new for ${NAME}. Different in the file, so yours stayed: the place`, `changed on both, it says so: "${both}"`);
  await b.pic('both');
  await Promise.all([a.ctx.close(), b.ctx.close()]);
};
await Promise.all(['iPhone SE', 'iPhone 15', 'iPad Mini'].map((d) => run(d).catch((e) => (failures++, console.log(`FAIL: ${d}: ${e.message.slice(0, 600)}`)))));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exitCode = failures ? 1 : 0;
