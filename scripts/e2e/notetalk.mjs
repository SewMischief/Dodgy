// Talking in a quick note, on the built app (run after `npm run build`):
//   node scripts/e2e/notetalk.mjs [--device="iPad Pro 11"] [--shots=/some/folder]
// Chromium's pretend mic does the talking. Only the listening is replaced: it takes a while, then "hears" fixed words.
// Once the box says it's writing it down, closing Dodgy that very moment loses nothing, even when saves are slow: the
// next start puts the words in the note, after what was typed. Putting Dodgy away while talking keeps what was said so
// far, and a new version waits for it. Listening that closes Dodgy itself ends after three starts.
import { readFileSync } from 'node:fs';
import { chromium, devices, dist, serveDist, spotOnGlass } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const device = arg('device', 'iPhone 15');
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
let fresh = false;
const server = await serveDist((path) => {
  if (/^assets\/listen-/.test(path)) return 'export const voiceOnPhone = async () => true, voiceSizeMb = async () => 96, loadVoice = async () => {}, saveVoice = loadVoice, hear = (sound) => window.hear(sound);';
  if (fresh && path === 'sw.js') return readFileSync(dist + 'sw.js', 'utf8') + '\n// new';
});
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

/** Dodgy on a device of its own, with the voice on it. `ms`: how long listening takes. */
const open = async ({ says = 'Bring the spare tank', ms = 1500, worker = false, closes = false } = {}) => {
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: worker ? 'allow' : 'block', permissions: ['microphone'] });
  await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  await page.addInitScript(({ says, ms, closes }) => {
    window.hear = async (sound) => {
      sessionStorage.heard = Number(sessionStorage.heard ?? 0) + 1;
      if (closes) return location.reload(), new Promise(() => {});
      await new Promise((r) => setTimeout(r, ms));
      return { text: sound.size > 500 && sound.type.startsWith('audio/') ? says : '' };
    };
    // Saving a recording takes a moment.
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const saved = put.call(this, value, key);
      const until = performance.now() + 300;
      const busy = () => performance.now() < until && (this.get('busy').onsuccess = busy);
      if (String(key).startsWith('notes:talk')) busy();
      return saved;
    };
  }, { says, ms, closes });
  const read = (what, key) => page.evaluate(([what, key]) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval')[what](key).onsuccess = (e) => done(e.target.result));
  }), [what, key]);
  const general = async () => ((await read('get', 'notes:general')) ?? []).map((n) => n.text).join(' | ');
  const left = async () => (await read('getAllKeys')).filter((k) => String(k).startsWith('notes:talk')).length;
  const btn = page.getByRole('button', { name: 'New note' });
  const writing = page.locator('.nt-say', { hasText: 'Writing it down' });
  const at = async (place) => {
    if (place) await page.evaluate((p) => localStorage.setItem('dodgy:place', JSON.stringify(p)), place);
    await page.reload();
    await btn.waitFor();
  };
  const talk = async () => {
    await page.locator('button.nt-mic:not([disabled])').tap();
    await page.locator('.nt-mic.on').waitFor();
    await page.waitForTimeout(700);
  };
  const stop = () => page.locator('.nt-mic.on').tap();
  /** Closes Dodgy the moment it says it's writing it down, and opens it again. */
  const closed = async (make) => {
    await page.evaluate(() => new MutationObserver(() => /Writing it down/.test(document.querySelector('.nt-say')?.textContent) && location.reload()).observe(document, { subtree: true, childList: true, characterData: true }));
    await Promise.all([page.waitForEvent('load'), make()]);
    await btn.waitFor();
  };
  /** Another app, or the lock button. */
  const putAway = () => page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
  });
  /** Waits for what should come, and says what's there if it doesn't. */
  const soon = async (want, now) => {
    let is = await now();
    for (const end = Date.now() + 12000; is !== want && Date.now() < end; is = await now()) await page.waitForTimeout(100);
    return is;
  };
  await page.goto(server.url);
  await btn.waitFor();
  await page.waitForTimeout(1200);
  return { ctx, page, read, general, left, btn, writing, at, talk, stop, closed, putAway, soon };
};

const jobs = {
  async 'a note from Home'() {
    const d = await open();
    await d.btn.tap();
    await d.talk();
    await d.closed(d.stop);
    check((await d.soon('Bring the spare tank', d.general)) === 'Bring the spare tank', `closing Dodgy as it starts writing down loses nothing (${await d.general()})`);
    check((await d.soon(0, d.left)) === 0, 'and no recording is left on the device');
    // With Dodgy open all along, it's as before: the words go in the box, after what's there.
    await d.btn.tap();
    const input = d.page.getByLabel('Your note', { exact: true });
    await input.fill('Paint too.');
    for (const want of ['Paint too. Bring the spare tank', 'Paint too. Bring the spare tank Bring the spare tank']) {
      await d.talk();
      await d.stop();
      check((await d.soon(want, () => input.inputValue())) === want, `the words go in the box (${await input.inputValue()})`);
    }
    if (shots) await d.page.screenshot({ path: `${shots}/box.png` });
    check((await d.soon(0, d.left)) === 0, 'and the recordings go');
  },
  async 'a note on a field'() {
    const d = await open({ says: 'Soft here' });
    await d.at({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } });
    await d.page.waitForTimeout(700);
    await d.btn.tap();
    await d.page.touchscreen.tap(...(await spotOnGlass(d.page, 74.978, 64.76)));
    await d.page.locator('.nt-chip', { hasText: 'Middle brick' }).waitFor();
    await d.talk();
    await d.page.getByLabel('Your note', { exact: true }).pressSequentially('Watch it.');
    await d.closed(d.stop);
    const saved = async () => (await d.read('get', 'layout:worldcup-2026')).notes?.map((n) => `${n.about?.name}: ${n.text}`).join(' | ');
    const want = 'Middle brick: Watch it. Soft here';
    check((await d.soon(want, saved)) === want, `on a field too, after what was typed, and still about the bunker (${await saved()})`);
    // The field is open again, and has it.
    await d.btn.tap();
    await d.page.getByRole('button', { name: 'Notes ›' }).click();
    const shown = await d.page.getByText('Watch it. Soft here').first().waitFor({ timeout: 5000 }).then(() => true, () => false);
    if (shots) await d.page.screenshot({ path: `${shots}/field.png` });
    check(shown, 'the field that’s open shows it');
  },
  async 'the box closed'() {
    const d = await open({ ms: 1000 });
    await d.btn.tap();
    await d.talk();
    await d.page.getByRole('button', { name: 'Done' }).tap();
    check((await d.soon('Bring the spare tank', d.general)) === 'Bring the spare tank', `closing the box while talking keeps the words (${await d.general()})`);
    check((await d.soon(0, d.left)) === 0, 'and leaves nothing behind');
  },
  async 'a new version'() {
    const d = await open({ worker: true, ms: 1000 });
    const loads = () => d.page.evaluate(() => performance.timeOrigin);
    await d.page.evaluate(() => navigator.serviceWorker.ready);
    await d.at();
    await d.page.waitForTimeout(1500);
    fresh = true;
    await d.page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await d.page.locator('.dm-btn.red:visible').first().waitFor();
    const before = await loads();
    await d.btn.tap();
    await d.talk();
    await d.putAway();
    check((await d.soon('Bring the spare tank', d.general)) === 'Bring the spare tank' && (await loads()) === before, `putting Dodgy away while talking keeps what was said, and a new version waits (${await d.general()})`);
    await d.page.getByRole('button', { name: 'Done' }).tap();
    await d.btn.tap();
    await d.talk();
    // Straight to Update, as fast as it goes.
    await d.page.evaluate(() => new MutationObserver((_, o) => {
      const row = document.querySelector('.fm-sheet > :first-child');
      if (row?.textContent.startsWith('Update')) row.click(), o.disconnect();
    }).observe(document, { subtree: true, childList: true }));
    await d.page.locator('.dm-btn:visible').first().tap();
    await d.page.waitForTimeout(3000);
    const want = 'Bring the spare tank | Bring the spare tank';
    check((await d.soon(want, () => d.general().catch(() => ''))) === want, `so does tapping Update while talking (${await d.general()})`);
    if ((await loads()) === before) await Promise.all([d.page.waitForEvent('load'), d.putAway()]);
    check((await loads()) !== before, 'and then it goes in');
  },
  async 'closes Dodgy'() {
    const d = await open({ closes: true });
    await d.btn.tap();
    await d.page.getByLabel('Your note', { exact: true }).fill('Bring pods.');
    await d.talk();
    await Promise.all([d.page.waitForEvent('load'), d.stop()]);
    const want = 'Bring pods. (Couldn’t write down what was said.)';
    const last = await d.soon(want, () => d.general().catch(() => 'closed'));
    check(last === want, `listening that closes Dodgy ends, and the note says so (${last})`);
    check((await d.page.evaluate(() => sessionStorage.heard)) === '4', 'after three more starts');
    check((await d.soon(0, d.left)) === 0, 'and nothing is left to try');
  },
};
await Promise.all(Object.entries(jobs).map(([name, job]) => job().catch((e) => check(false, `${name}: ${e.message}`))));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
