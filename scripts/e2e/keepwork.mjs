// Saved work stays saved, with the real buttons on an iPhone (Dec 26): a closed event reopened from the Archive comes back
// whole, one that can't be reopened says so and stays, and deleting a duplicate leaves the original's field photo.
// Run after `npm run build`:  node scripts/e2e/keepwork.mjs [--shots=/folder]
import { chromium, devices, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
const server = await serveDist();
const browser = await chromium.launch();
const page = await (await browser.newContext({ ...devices['iPhone 14 Pro'], serviceWorkers: 'block' })).newPage();
page.setDefaultTimeout(8000);
const check = (ok, what) => {
  console.log(ok ? 'ok  ' : 'FAIL', what);
  if (!ok) process.exitCode = 1;
};
page.on('pageerror', (e) => check(false, `no errors on the page (${e.message})`));

/** Reads one saved value, or writes some. */
const get = (k) => page.evaluate((k) => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => {
    const r = o.result.transaction('keyval').objectStore('keyval').get(k);
    r.onsuccess = () => (o.result.close(), done(r.result));
  };
}), k);
const put = (all) => page.evaluate((all) => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => {
    const t = o.result.transaction('keyval', 'readwrite');
    for (const [k, v] of all) t.objectStore('keyval').put(v, k);
    t.oncomplete = () => (o.result.close(), done());
  };
}), all);
const goTo = async (screen) => {
  await page.evaluate((s) => localStorage.setItem('dodgy:place', JSON.stringify(s)), screen);
  await page.reload();
};
const until = async (fn) => {
  for (let i = 0; i < 100; i++) {
    const v = await fn();
    if (v) return v;
    await page.waitForTimeout(100);
  }
};

await page.goto(server.url);
await page.waitForSelector('.app-shell');
const events = await until(async () => {
  const all = await get('events:index');
  return all?.some((e) => e.layouts) && all;
});
const event = await get('event:' + events.find((e) => e.layouts).id);
const id = event.layoutIds[0];
const was = await get('layout:' + id);
const drawn = {
  ...was,
  notes: [{ id: 'n1', text: 'Only mine', at: 1 }],
  marks: [{ id: 'm', layer: 'breakout', points: [5, 60, 50, 20] }],
  bunkers: was.bunkers.map((b, i) => (i ? b : { ...b, typeId: 'giantwedge', orientation: 'lying', over: true })),
};
await put([
  ['layout:' + id, drawn],
  ['track:breakouts:' + id, [{ id: 'b1', layoutId: id, name: 'Fifty', slots: [], updatedAt: 1 }]],
  ['event:' + event.id, { ...event, status: 'closed' }],
  ['events:index', events.map((e) => (e.id === event.id ? { ...e, status: 'closed' } : e))],
]);

// 1. The Archive packs it, then Reopen, first with no room and then with some.
await goTo({ name: 'archive' });
await page.locator('.arc-body .lib-row', { hasText: event.name }).first().click();
check(!!(await get('archive:' + event.id)) && !!(await get('layout:' + id)), 'closing the event puts it in the Archive, and its layout stays');
const reopen = async () => {
  await page.getByRole('button', { name: 'Reopen', exact: true }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Reopen', exact: true }).click();
};
/** The device is out of room after `n` more writes. */
const full = (n) => page.evaluate((n) => {
  window.realPut = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...a) {
    if (n-- > 0) return window.realPut.apply(this, a);
    this.transaction.abort();
    throw new DOMException('Full', 'QuotaExceededError');
  };
}, n);
await full(0);
await reopen();
await page.getByText('Everything is still safe in the Archive').waitFor();
check(!!(await get('archive:' + event.id)), 'with no room left it says so, and the event stays in the Archive');
if (shots) await page.screenshot({ path: `${shots}/reopen-no-room.png` });
await page.evaluate(() => void (IDBObjectStore.prototype.put = window.realPut));
await reopen();
await until(async () => !(await get('archive:' + event.id)));
check(JSON.stringify(await get('layout:' + id)) === JSON.stringify(drawn), 'Reopen brings the layout back exactly, personal note and upside-down wedge included');
check((await get('track:breakouts:' + id))?.[0]?.name === 'Fifty', 'and its saved breakouts');

// 2. Duplicate a free field that has a photo, then delete the duplicate.
const dot = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
const field = { id: 'mine', name: 'My traced field', createdAt: 1, updatedAt: Date.now(), savedAt: 1, bunkers: was.bunkers, zones: [], backdrop: { photo: 'pic', w: 1, h: 1, x: 75, y: 60, ftPerPx: 100, rot: 0, fade: 0 } };
await put([['photo:pic', dot], ['layout:mine', field], ['layouts:index', [...(await get('layouts:index')), { id: 'mine', name: field.name, updatedAt: field.updatedAt, savedAt: 1, count: 1, start: '' }]]]);
await goTo({ name: 'sandbox' });
const more = async (name) => page.getByRole('button', { name: new RegExp(`More for ${name}$`) }).first().click();
await more('My traced field');
await page.getByRole('button', { name: /Duplicate/ }).click();
await until(async () => (await get('layouts:index')).some((l) => l.name === 'My traced field (copy)'));
await more('My traced field \\(copy\\)');
await page.getByRole('button', { name: /^Delete/ }).click();
await page.locator('.sheet').getByRole('button', { name: /^Delete/ }).last().click();
await until(async () => !(await get('layouts:index')).some((l) => l.name === 'My traced field (copy)'));
await page.waitForTimeout(500);
check((await get('photo:pic')) === dot, 'deleting the duplicate leaves the original’s photo');

// 3. A restore that runs out of room partway changes nothing.
const names = () => page.evaluate(() => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => {
    const r = o.result.transaction('keyval').objectStore('keyval').getAllKeys();
    r.onsuccess = () => (o.result.close(), done(r.result.join()));
  };
}));
await goTo({ name: 'profile' });
await page.getByRole('button', { name: /Restore from a backup/ }).waitFor();
const had = await names();
await full(2);
await page.locator('input[type=file][accept=".json,application/json"]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ dodgy: 'backup', v: 1, at: 1, idb: [['layout:x', {}], ['layout:y', {}], ['layout:z', {}]], local: {} })) });
await page.getByRole('button', { name: 'Restore', exact: true }).click();
await page.getByText('nothing on this device was changed').waitFor();
check((await names()) === had, 'a restore with no room left says so and changes nothing');
if (shots) await page.screenshot({ path: `${shots}/restore-no-room.png` });

await browser.close();
server.close();
