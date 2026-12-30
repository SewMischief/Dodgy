// Everything but Scout's game (fulldevice.mjs) on a device that's out of room, on the built app (run after
// `npm run build`, and `npm run build:field` for Field Day):
//   node scripts/e2e/notsaved.mjs [--shots=/some/folder]
// A save that doesn't go in says so, over whatever is open, and no other error does. A quick note and a team page's note
// wait, say "Saved" only once they're in, and are there after closing Dodgy. Refresh waits for them, and for a field.
import { readFile } from 'node:fs/promises';
import { chromium, devices, fieldDist, noRoom, openMode, openPage, openSettings, pickWorldCup, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
const NOT_SAVED = 'Not saved. This device may be out of room';
let failures = 0;
const browser = await chromium.launch();
const [dodgy, fieldDay] = [await serveDist(), await serveDist(undefined, { dir: fieldDist })];

async function open(device, { url } = dodgy, before = () => {}) {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: shots ? 2 : 1, serviceWorkers: 'block' });
  await ctx.route(/logistics\.sewmischief/, (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  await before(page);
  await page.goto(url);
  await page.waitForSelector('.dm-btn:visible');
  await page.waitForTimeout(2500);
  const toast = page.locator('.toast');
  return {
    page,
    check,
    shot: async (name) => shots && page.screenshot({ path: `${shots}/${device.replace(/\W+/g, '-')}-${name}.png` }),
    /** After `act`, the message says it, on top of everything, and is gone before the next one. */
    says: async (what, act) => {
      await act();
      const said = await toast.filter({ hasText: NOT_SAVED }).waitFor().then(() => true, () => false);
      const front = said && (await toast.evaluate((e) => {
        e.style.pointerEvents = 'auto';
        const b = e.getBoundingClientRect();
        const on = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2);
        e.style.pointerEvents = '';
        return b.left >= 0 && b.right <= innerWidth && on === e;
      }));
      check(front, `${what} that isn’t saved says so (${said ? 'shows' : 'nothing, or ' + (await toast.allInnerTexts()).join()})`);
    },
    gone: () => toast.waitFor({ state: 'detached', timeout: 12000 }),
    /** Refresh, from the open Dodgy menu: a restart would lose what isn't saved. */
    refreshWaits: async (what) => {
      const loaded = () => page.evaluate(() => performance.timeOrigin);
      const before = await loaded();
      await page.getByRole('button', { name: 'App settings' }).tap();
      await page.locator('.fm-li', { hasText: 'Refresh site' }).tap();
      const said = await page.getByText('Something isn’t saved yet, and a restart would lose it.').waitFor().then(() => true, () => false);
      check(said && (await loaded()) === before, `Refresh waits for ${what} that isn’t saved, and says why`);
    },
    /** Which of the two notes are on the device, not only on screen. */
    saved: () => page.evaluate(() => new Promise((done) => {
      const o = indexedDB.open('keyval-store');
      o.onsuccess = () => {
        const s = o.result.transaction('keyval').objectStore('keyval');
        const [n, t] = [s.get('notes:general'), s.getAll(IDBKeyRange.bound('track:teamfile:', 'track:teamfile:~'))];
        s.transaction.oncomplete = () => done([...(n.result ?? []), ...t.result.flatMap((f) => f.notes)].map((x) => x.text).filter((x) => x === 'Loud side' || x === 'Slow break').join());
      };
    })),
  };
}
const prep = async (page, what) => {
  await openMode(page, 'Prep');
  await page.locator('.fm-sheet').waitFor({ state: 'detached' });
  await openPage(page, what);
};
const event = async (page) => {
  await openMode(page, 'Live');
  await page.locator('.now-card').tap();
  await page.getByRole('button', { name: 'New match' }).waitFor();
};

/** Buttons that did nothing, changes that were gone after closing, and a file it said it couldn't read. */
async function says(device) {
  const { page, check, shot, says, gone } = await open(device);
  await pickWorldCup(page);
  await event(page);
  await page.getByRole('button', { name: 'More for this match' }).first().tap();
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Share with staff' }).tap()]);
  const file = JSON.parse(await readFile(await d.path(), 'utf8'));
  Object.assign(file.match ?? file.matches[0], { id: 'sent', imported: undefined });
  await page.locator('.toast').waitFor();
  await gone();

  const others = await page.evaluate(async () => {
    const errors = [new Error('Load failed'), new TypeError('x is undefined'), new DOMException('Share canceled', 'AbortError'), new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError'), 'text', undefined];
    for (const e of errors) void Promise.reject(e);
    await new Promise((r) => setTimeout(r, 600));
    return document.querySelector('.toast')?.textContent;
  });
  check(!others, `no other error says so (${others ?? 'nothing'})`);

  await page.getByRole('button', { name: 'New match' }).tap();
  const start = page.getByRole('button', { name: 'Start', exact: true });
  await start.waitFor();
  await page.locator('.sheet select').nth(1).selectOption({ index: 3 });
  await noRoom(page, true);
  await says('a new match', () => start.tap());
  await shot('new-match');
  check((await start.count()) === 1, 'and it’s still there to start');
  await page.getByRole('button', { name: 'Cancel' }).tap();
  await gone();
  await prep(page, 'Rosters');
  const name = page.locator('.ro-add-name').first();
  await name.fill('Sam Sample');
  await says('a new player', () => name.press('Enter'));
  await page.evaluate(() => {
    localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'home' }, title: 'Scout' }));
    sessionStorage.setItem('dodgy:open', '1');
  });
  await page.reload();
  const pick = page.locator('.home input[type=file]');
  await pick.waitFor({ state: 'attached' });
  await page.waitForTimeout(500);
  await noRoom(page, true);
  await says('a file', () => pick.setInputFiles({ name: 'log.dodgymatch.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) }));
  await page.close();
}

/** A quick note and a team's note wait for room. */
async function waits(device) {
  const { page, check, shot, refreshWaits, saved } = await open(device);
  const note = page.getByLabel('Your note', { exact: true });
  const status = page.locator('.nt-status');
  const line = page.locator('.not-saved');
  const ok = (what) => what.waitFor().then(() => true, () => false);
  await page.getByRole('button', { name: 'New note' }).tap();
  await noRoom(page, true);
  await note.fill('Loud side');
  check((await ok(status.filter({ hasText: 'Not saved' }))) && (await line.innerText()) === NOT_SAVED, `a quick note that isn’t saved says so, in its box and on the page (${await status.innerText()})`);
  await shot('note');
  await page.getByRole('button', { name: 'Done' }).tap();
  await page.locator('.dm-btn:visible').tap();
  await refreshWaits('a note');
  await shot('refresh');
  await page.locator('.dm-btn:visible').tap();
  // A field saves itself as it opens, and has its own message.
  await page.locator('.start-mode-field').tap();
  await page.locator('.editor > .toast').waitFor();
  check((await page.locator('.toast').allInnerTexts()).join() === NOT_SAVED, 'on a field it says so once');
  await openPage(page, 'Home');
  await page.locator('.start-mode-field').waitFor();
  await prep(page, 'Teams');
  await page.locator('.tp-card').first().tap();
  await page.getByPlaceholder(/Add a note/).fill('Slow break');
  await page.getByRole('button', { name: 'Save note' }).tap();
  await page.waitForTimeout(500);
  const toast = await page.locator('.toast').allInnerTexts();
  check(!toast.some((t) => /^Note saved/.test(t)) && (await page.getByText('Slow break').count()) === 1, `a team’s note that isn’t saved doesn’t say it is (${toast.join()})`);
  check((await saved()) === '', `neither is on the device yet (${await saved()})`);
  await page.getByRole('button', { name: 'New note' }).tap();
  await page.getByRole('button', { name: 'Notes ›' }).tap();
  await page.getByRole('button', { name: 'All', exact: true }).tap();
  const loud = page.locator('.note-row', { hasText: 'Loud side' });
  check((await ok(loud)) && (await ok(page.locator('.note-row', { hasText: 'Slow break' }))), 'and the list has both');
  await noRoom(page, false);
  await line.waitFor({ state: 'detached' });
  check((await saved()) === 'Loud side,Slow break', `both go in by themselves once there’s room (${await saved()})`);
  await loud.getByRole('button', { name: 'Delete' }).tap();
  await page.waitForTimeout(1200);
  await page.reload();
  await page.waitForTimeout(2500);
  check((await saved()) === 'Slow break', `one deleted since stays deleted after closing Dodgy (${await saved()})`);
  await page.close();
}

/** The browser's own answer when it's full, not a made-up one: Dodgy gets 4 MB, and that's filled up. */
async function full(device) {
  const { page, says } = await open(device, dodgy, async (page) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: dodgy.url.slice(0, -1), quotaSize: 4e6 });
  });
  await pickWorldCup(page);
  await page.evaluate(() => new Promise((done) => {
    indexedDB.open('keyval-store').onsuccess = ({ target: { result: db } }) => {
      const add = (size) => {
        if (size < 50) return done();
        const t = db.transaction('keyval', 'readwrite');
        t.objectStore('keyval').put(crypto.getRandomValues(new Uint8Array(size)), 'fill' + Math.random());
        t.oncomplete = () => add(size);
        t.onabort = () => add(size >> 1);
      };
      add(6e4);
    };
  }));
  await page.getByPlaceholder('Add a to-do').fill('Bring chalk');
  await says('a to-do', () => page.getByRole('button', { name: 'Add', exact: true }).tap());
  await page.close();
}

async function field(device) {
  const { page, says, refreshWaits } = await open(device, fieldDay);
  await noRoom(page, true);
  await page.getByRole('button', { name: 'New field' }).tap();
  await says('Field Day: a new field', () => page.getByRole('button', { name: /Blank field/ }).tap());
  await page.locator('.fh-modes .btn', { hasText: 'Plan' }).tap();
  await page.locator('.editor > .toast').waitFor();
  if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').tap();
  await refreshWaits('a field');
  await page.close();
}

/** What's saved apart from an open field, when room runs out later: its bunker kit and logos. */
async function kit(device) {
  const { page, says } = await open(device, fieldDay);
  // Logos open in 3D, which is slow here on a busy machine.
  page.setDefaultTimeout(40000);
  await page.locator('.fh-modes .btn', { hasText: 'Plan' }).tap();
  await page.locator('.editor').waitFor();
  await page.waitForTimeout(1500);
  if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').tap();
  const button = (name) => page.getByRole('button', { name, exact: true });
  if (!(await button('Logos').isVisible())) await button('Options').tap();
  await button('Logos').tap();
  await noRoom(page, true);
  await says('Field Day: a bunker kit', () => button('Worn').tap());
  await page.close();
}

const run = (what, job) => job().catch((e) => {
  failures++;
  console.log(`FAIL: ${what}: ${e.message.split('\n').slice(0, 3).join(' ')}`);
});
await Promise.all(['iPhone 15', 'iPad Pro 11'].flatMap((d) => [says, waits, full, field, kit].map((job) => run(`${d}, ${job.name}`, () => job(d)))));
await browser.close();
dodgy.close();
fieldDay.close();
console.log(failures ? `${failures} failed` : 'All passed');
process.exit(failures ? 1 : 0);
