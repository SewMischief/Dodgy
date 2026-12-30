// Talking in a quick note, on the built app (run after `npm run build`):
//   node scripts/e2e/notetalk.mjs [--device="iPad Pro 11"] [--shots=/some/folder]
// Chromium's pretend mic does the talking. Only the listening is replaced: it takes a while, then "hears" fixed words.
// Once the box says it's writing it down, closing Dodgy that very moment loses nothing, even when saves are slow: the
// next start puts the words in the note, after what was typed. Putting Dodgy away while talking keeps what was said so
// far, and a new version waits for it. Quick looks at Dodgy don't use the recording up, and listening that crashes
// Dodgy ends after three starts. A crash and a swipe on an iPhone are the same here: the page is gone, and wasn't told.
import { readdirSync, readFileSync } from 'node:fs';
import { chromium, devices, dist, noRoom, serveDist, spotOnGlass } from './serve.mjs';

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
const open = async ({ says = 'Bring the spare tank', ms = 1500, worker = false } = {}) => {
  const ctx = await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: worker ? 'allow' : 'block', permissions: ['microphone'] });
  await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
  await ctx.addInitScript(({ says, ms }) => {
    window.heard = 0;
    window.hear = async (sound) => {
      window.heard++;
      await new Promise((r) => setTimeout(r, Number(localStorage.hearing ?? ms)));
      if (localStorage.fails) return { text: '', failed: true };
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
    // Dodgy can also be closed just before one is removed.
    const remove = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.delete = function (key) {
      if (!localStorage.stays || !String(key).startsWith('notes:talk')) return remove.call(this, key);
    };
  }, { says, ms });
  let page;
  const start = async () => {
    page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
    await page.goto(server.url);
    await d.btn.waitFor();
  };
  const read = (what, key) => page.evaluate(([what, key]) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => (o.result.transaction('keyval').objectStore('keyval')[what](key).onsuccess = (e) => done(e.target.result));
  }), [what, key]);
  const d = {
    ctx,
    read,
    start,
    get page() { return page; },
    get btn() { return page.getByRole('button', { name: 'New note' }); },
    get input() { return page.getByLabel('Your note', { exact: true }); },
    general: async () => ((await read('get', 'notes:general')) ?? []).map((n) => n.text).join(' | '),
    left: async () => (await read('getAllKeys')).filter((k) => String(k).startsWith('notes:talk')).length,
    heard: () => page.evaluate(() => window.heard),
    /** From now on listening takes this long. */
    takes: (ms) => page.evaluate((ms) => (localStorage.hearing = ms), ms),
    at: async (place) => {
      if (place) await page.evaluate((p) => localStorage.setItem('dodgy:place', JSON.stringify(p)), place);
      await page.reload();
      await d.btn.waitFor();
    },
    talk: async () => {
      await page.locator('button.nt-mic:not([disabled])').tap();
      await page.locator('.nt-mic.on').waitFor();
      await page.waitForTimeout(700);
    },
    stop: () => page.locator('.nt-mic.on').tap(),
    writing: () => page.locator('.nt-say', { hasText: 'Writing it down' }).waitFor(),
    /** Closes Dodgy the moment it says it's writing it down, and opens it again. */
    closed: async (make) => {
      await page.evaluate(() => new MutationObserver(() => /Writing it down/.test(document.querySelector('.nt-say')?.textContent) && location.reload()).observe(document, { subtree: true, childList: true, characterData: true }));
      await Promise.all([page.waitForEvent('load'), make()]);
      await d.btn.waitFor();
    },
    /** Gone without a word: a crash, or a swipe on an iPhone. */
    gone: async () => {
      const over = page.waitForEvent('crash');
      void ctx.newCDPSession(page).then((c) => c.send('Page.crash')).catch(() => {});
      await over;
      await page.close();
      await start();
    },
    /** Another app, or the lock button. */
    putAway: () => page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.visibilityState;
    }),
    sees: (what) => what.waitFor({ timeout: 6000 }).then(() => true, () => false),
    /** Waits for what should come, and says what's there if it doesn't. */
    soon: async (want, now) => {
      let is = await now();
      for (const end = Date.now() + 12000; is !== want && Date.now() < end; is = await now()) await page.waitForTimeout(100);
      return is;
    },
  };
  await start();
  await page.waitForTimeout(1200);
  return d;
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
    const { input } = d;
    await input.fill('Paint too.');
    for (const want of ['Paint too. Bring the spare tank', 'Paint too. Bring the spare tank Bring the spare tank']) {
      await d.talk();
      await d.stop();
      check((await d.soon(want, () => input.inputValue())) === want, `the words go in the box (${await input.inputValue()})`);
    }
    if (shots) await d.page.screenshot({ path: `${shots}/box.png` });
    check((await d.soon(0, d.left)) === 0, 'and the recordings go');
    // Typed as they land, and closed right after.
    const all = 'Bring the spare tank | Paint. Bring the spare tank';
    await d.page.evaluate(() => {
      localStorage.stays = 1;
      const { hear } = window;
      window.hear = async (sound) => {
        const heard = await hear(sound);
        setTimeout(() => {
          const box = document.querySelector('.nt-box textarea');
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, 'Paint.');
          box.dispatchEvent(new Event('input', { bubbles: true }));
        }, 100);
        return heard;
      };
    });
    await d.talk();
    await d.stop();
    await d.soon(all, d.general);
    await d.page.waitForTimeout(500);
    const before = [await d.left(), await d.general()].join();
    await d.page.evaluate(() => localStorage.removeItem('stays'));
    await d.at();
    await d.soon(0, d.left);
    check(before === '1,' + all && (await d.general()) === all, `closed right after the words went in, they aren’t added again (${await d.general()})`);
  },
  async 'a note on a field'() {
    const d = await open({ says: 'Soft here' });
    await d.at({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } });
    await d.page.waitForTimeout(700);
    await d.btn.tap();
    await d.page.touchscreen.tap(...(await spotOnGlass(d.page, 74.978, 64.76)));
    await d.page.locator('.nt-chip', { hasText: 'Middle brick' }).waitFor();
    await d.talk();
    await d.input.pressSequentially('Watch it.');
    await d.takes(4000);
    await d.closed(d.stop);
    // The field is open again, and its notes show the words as they come.
    await d.page.locator('canvas').first().waitFor();
    await d.btn.tap();
    await d.page.getByRole('button', { name: 'Notes ›' }).click();
    const list = d.page.locator('.notes-list');
    const said = await d.sees(list.getByText('Writing it down…'));
    const saved = async () => (await d.read('get', 'layout:worldcup-2026')).notes?.map((n) => `${n.about?.name}: ${n.text}`).join(' | ');
    const want = 'Middle brick: Watch it. Soft here';
    check((await d.soon(want, saved)) === want, `on a field too, after what was typed, and still about the bunker (${await saved()})`);
    const shown = await d.sees(list.getByText('Watch it. Soft here'));
    if (shots) await d.page.screenshot({ path: `${shots}/field.png` });
    const after = (await list.innerText()).replace(/\n+/g, ' / ');
    check(said && shown && !after.includes('Writing it down'), `its notes say that it’s writing it down, and then show it (${after})`);
    // With no room, only the open field has what's typed.
    await d.takes(1500);
    await list.getByText('Watch it. Soft here').tap();
    await d.input.fill('Watch it now.');
    await d.page.waitForTimeout(600);
    await noRoom(d.page, true);
    await d.input.fill('Watch it late.');
    await d.talk();
    await d.stop();
    await d.writing();
    await d.page.getByRole('button', { name: 'Done' }).tap();
    await d.page.waitForTimeout(2500);
    await noRoom(d.page, false);
    await d.putAway();
    const later = 'Middle brick: Watch it late. Soft here';
    check((await d.soon(later, saved)) === later, `nor does it lose what’s typed on a field with no room (${await saved()})`);
    await d.at();
    await d.soon(0, d.left);
    check((await saved()) === later && (await d.left()) === 0, `and it’s in once (${await saved()})`);
  },
  async 'the box closed'() {
    const d = await open({ ms: 1000 });
    await d.btn.tap();
    await d.talk();
    await d.page.getByRole('button', { name: 'Done' }).tap();
    check((await d.soon('Bring the spare tank', d.general)) === 'Bring the spare tank', `closing the box while talking keeps the words (${await d.general()})`);
    check((await d.soon(0, d.left)) === 0, 'and leaves nothing behind');
    // Closed while it's written down, and opened again to type more.
    await d.takes(4000);
    await d.btn.tap();
    await d.input.fill('Pods.');
    await d.talk();
    await d.stop();
    await d.writing();
    await d.page.getByRole('button', { name: 'Notes ›' }).tap();
    const list = d.page.locator('.notes-list');
    check((await list.innerText()).includes('Writing it down…'), 'the notes list says that it’s writing it down');
    await list.getByText('Pods.').tap();
    await d.input.fill('Ten pods.');
    await d.soon(1, d.heard);
    await d.page.waitForTimeout(4500);
    await d.page.getByRole('button', { name: 'Notes ›' }).tap();
    const shown = await d.sees(list.getByText('Ten pods. Bring the spare tank'));
    if (shots) await d.page.screenshot({ path: `${shots}/list.png` });
    check(shown && !(await list.innerText()).includes('Writing it down'), `what was typed meanwhile stays, and the open list shows the words as they come (${(await list.innerText()).replace(/\n+/g, ' / ')})`);
    // Listening that goes wrong with the box closed is nothing anyone sees, so the next start tries again.
    await d.at();
    await d.page.evaluate(() => (localStorage.fails = 1));
    await d.takes(200);
    await d.btn.tap();
    await d.talk();
    await d.page.getByRole('button', { name: 'Done' }).tap();
    await d.soon(1, d.heard);
    await d.page.waitForTimeout(1500);
    const kept = await d.left();
    await d.page.evaluate(() => localStorage.removeItem('fails'));
    await d.at();
    const all = 'Bring the spare tank | Ten pods. Bring the spare tank | Bring the spare tank';
    check((await d.soon(all, d.general)) === all && kept === 1, `listening that went wrong with the box closed is tried again at the next start (${await d.general()})`);
  },
  async 'a new version'() {
    const d = await open({ worker: true, ms: 1000 });
    const loads = () => d.page.evaluate(() => performance.timeOrigin);
    await d.page.evaluate(() => navigator.serviceWorker.ready);
    await d.at();
    await d.page.waitForTimeout(1500);
    fresh = true;
    await d.page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    // It gets all of its files first.
    await d.page.locator('.dm-btn.red:visible').first().waitFor({ timeout: 60000 });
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
  async 'quick looks'() {
    const d = await open();
    await d.takes(60000);
    await d.btn.tap();
    await d.talk();
    await d.stop();
    await d.writing();
    // Closed while it listens, three times.
    const looks = [];
    for (let i = 0; i < 3; i++) {
      await d.at();
      await d.page.waitForTimeout(3500);
      looks.push(await d.heard());
    }
    check(looks.join() === '1,1,1', `closed while it listens, the next start listens at once (${looks})`);
    // The same swiped away, and three more after that.
    for (let i = 0; i < 4; i++) {
      await d.gone();
      await d.page.waitForTimeout(3500);
    }
    check((await d.heard()) === 0 && (await d.left()) === 1, 'swiped away while it listens, the next ones listen later');
    await d.takes(500);
    check((await d.soon('Bring the spare tank', d.general)) === 'Bring the spare tank', `and no number of quick looks loses the words (${await d.general()})`);
    check((await d.soon(0, d.left)) === 0, 'nor leaves the recording behind');
  },
  async 'crashes Dodgy'() {
    const d = await open();
    await d.takes(60000);
    await d.btn.tap();
    await d.input.fill('Bring pods.');
    await d.talk();
    await d.stop();
    await d.writing();
    await d.ctx.clock.install();
    let tries = 0;
    for (const later of [0, 10, 60, 60]) {
      await d.gone();
      await d.page.waitForTimeout(2500);
      if (later) await d.page.clock.fastForward(later * 1000);
      await d.page.waitForTimeout(1000);
      tries += await d.heard();
    }
    const want = 'Bring pods. (Couldn’t write down what was said.)';
    check((await d.soon(want, d.general)) === want, `listening that crashes Dodgy ends, and the note says so (${await d.general()})`);
    check(tries === 3, `after three more starts (${tries})`);
    check((await d.soon(0, d.left)) === 0, 'and nothing is left to try');
  },
  async 'the voice itself'() {
    const d = await open();
    const file = 'assets/' + readdirSync(dist + 'assets').find((f) => f.startsWith('listen-'));
    await d.page.route('**/' + file, (r) => r.fulfill({ path: dist + file, contentType: 'text/javascript' }));
    const says = await d.page.evaluate(async (file) => {
      const { hear } = await import(new URL(file, document.baseURI).href);
      const text = (s) => [...s].map((c) => c.charCodeAt());
      const wav = new Uint8Array([...text('RIFF'), 36, 125, 0, 0, ...text('WAVEfmt '), 16, 0, 0, 0, 1, 0, 1, 0, 128, 62, 0, 0, 0, 125, 0, 0, 2, 0, 16, 0, ...text('data'), 0, 125, 0, 0, ...Array(32000).fill(0)]);
      const silent = await hear(new Blob([wav], { type: 'audio/wav' }), []);
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (m) { post.call(this, { ...m, pcm: null }); };
      const broken = await hear(new Blob([wav], { type: 'audio/wav' }), []);
      return [silent, broken].map((h) => `${h.text || 'no words'}${h.failed ? ', failed' : ''}`).join(' / ');
    }, file);
    check(says === 'no words / no words, failed', `the real voice tells a silent recording from one it can’t listen to (${says})`);
  },
};
await Promise.all(Object.entries(jobs).map(([name, job]) => job().catch((e) => check(false, `${name}: ${e.message}`))));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
