// Plan B step 4 (the ID move), on the built app (run after `npm run build`):
//   node scripts/e2e/ids.mjs [--device="Pixel 7"]
// A fresh device: the move runs once at startup with a safety copy; teams and players link to IDs; team pages keep
// their notes; Undo puts everything back; Redo moves it again. With an event Live, the move waits.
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
const state = () =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const o = indexedDB.open('keyval-store');
        o.onsuccess = () => {
          const s = o.result.transaction('keyval').objectStore('keyval');
          const ks = s.getAllKeys();
          const vs = s.getAll();
          vs.onsuccess = () => {
            const m = Object.fromEntries(ks.result.map((k, i) => [k, vs.result[i]]));
            const tours = (m['track:tournaments'] ?? []).filter((t) => !/d\d|div(ision)?\s*\d/i.test(t.division ?? ''));
            const teams = tours.flatMap((t) => t.teams);
            const files = Object.keys(m).filter((k) => k.startsWith('track:teamfile:'));
            const notes = files.reduce((s, k) => s + (m[k].notes?.length ?? 0) + Object.values(m[k].players ?? {}).reduce((a, p) => a + p.notes.length, 0), 0);
            done({
              flags: m.settings?.seeded ?? JSON.parse(localStorage.getItem('dodgy:settings') ?? '{}').seeded ?? [],
              linked: teams.filter((t) => t.lib).length,
              teams: teams.length,
              pids: teams.flatMap((t) => t.players).filter((p) => p.pid).length,
              idFiles: files.filter((k) => k.startsWith('track:teamfile:id:')).length,
              nameFiles: files.filter((k) => !k.startsWith('track:teamfile:id:')).length,
              notes,
              safety: !!m['backup:pre-ids-v1'],
            });
          };
        };
      }),
  );
const boot = async () => {
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(2500);
};

await boot();
let s = await state();
console.log('  after first start:', JSON.stringify(s));
check(s.linked === s.teams && s.teams > 0, `every team links to a permanent ID (${s.linked} of ${s.teams})`);
check(s.pids > 0, `players have permanent IDs (${s.pids})`);
check(s.idFiles > 0 && s.nameFiles === 0, `team pages moved to IDs (${s.idFiles}), none left under names`);
check(s.safety, 'a safety copy was saved first');
const notesAfter = s.notes;

// A team page opens with its notes (Jungle Cats has seeded scouting notes).
await page.evaluate(() => [...document.querySelectorAll('.side-rail button')].find((b) => b.textContent.trim() === 'Review')?.click());
await page.waitForTimeout(800);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

// Undo, from Your profile.
await page.evaluate(() => document.querySelector('.side-rail .rail-logo-btn')?.click());
await page.locator('.arc-moves summary').click();
const row = page.locator('.arc-move', { hasText: 'Permanent IDs for teams and players' });
check((await row.count()) === 1, 'Your profile › Undo a data move lists the ID move');
await row.getByRole('button', { name: /Undo/ }).click();
await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Undo', exact: true }).last().click()]);
await page.waitForTimeout(2500);
s = await state();
console.log('  after undo:', JSON.stringify(s));
check(s.linked === 0 && s.idFiles === 0 && s.nameFiles > 0, 'Undo puts teams and pages back under names');
check(s.notes === notesAfter, `no note was lost either way (${s.notes})`);

// Redo, then it moves again on the next start.
await page.evaluate(() => document.querySelector('.side-rail .rail-logo-btn')?.click());
await page.locator('.arc-moves summary').click();
await page.locator('.arc-move', { hasText: 'Permanent IDs' }).getByRole('button', { name: /Redo/ }).click();
await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Redo', exact: true }).last().click()]);
await page.waitForTimeout(2500);
s = await state();
check(s.linked === s.teams && s.notes === notesAfter, 'Redo moves it again, with every note');
check(errors.length === 0, `no errors (${errors.join(' | ')})`);
await browser.close();

// With an event Live, the move waits.
const b2 = await chromium.launch();
const c2 = await b2.newContext({ serviceWorkers: 'block' });
const p2 = await c2.newPage();
await p2.addInitScript(() => {
  if (sessionStorage.getItem('seeded-live')) return;
});
await p2.goto(server.url);
await p2.waitForSelector('.app-shell');
await p2.waitForTimeout(2500);
// Make an event Live, mark the move undone-and-redone (flag cleared), and start again.
await p2.evaluate(
  () =>
    new Promise((done) => {
      const o = indexedDB.open('keyval-store');
      o.onsuccess = async () => {
        const db = o.result;
        const tx = (mode) => db.transaction('keyval', mode).objectStore('keyval');
        const get = (k) => new Promise((ok) => { const r = tx('readonly').get(k); r.onsuccess = () => ok(r.result); });
        const put = (k, v) => new Promise((ok) => { const r = tx('readwrite').put(v, k); r.onsuccess = () => ok(); });
        const idx = await get('events:index');
        const e = await get('event:' + idx[0].id);
        await put('event:' + e.id, { ...e, status: 'live' });
        await put('events:index', idx.map((x, i) => (i === 0 ? { ...x, status: 'live' } : x)));
        const t = await get('track:tournaments');
        await put('track:tournaments', t.map((x) => ({ ...x, teams: x.teams.map((tm) => ({ ...tm, lib: undefined })) })));
        const st = await get('settings');
        if (st) await put('settings', { ...st, seeded: st.seeded.filter((f) => f !== 'ids-v1') });
        done();
      };
    }),
);
await p2.reload();
await p2.waitForSelector('.app-shell');
await p2.waitForTimeout(2500);
const live = await p2.evaluate(
  () =>
    new Promise((done) => {
      const o = indexedDB.open('keyval-store');
      o.onsuccess = () => {
        const r = o.result.transaction('keyval').objectStore('keyval').get('track:tournaments');
        r.onsuccess = () => done(r.result.flatMap((t) => t.teams).filter((t) => t.lib).length);
      };
    }),
);
check(live === 0, 'with an event Live, the move waits');
await b2.close();
server.close();
process.exitCode = failures ? 1 : 0;
