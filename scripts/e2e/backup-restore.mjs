// Plan B step 0: a full backup made on one device restores on a second, brand-new device, and Undo puts the
// second device back. Uses the real buttons in Archive. Run after `npm run build`:
//   node scripts/e2e/backup-restore.mjs [--from="iPad Pro 11"] [--to="Pixel 7"]
import { readFileSync } from 'node:fs';
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const from = arg('from', 'iPad Pro 11');
const to = arg('to', 'Pixel 7');

/** Everything Dodgy keeps on a device: its IndexedDB store and its own settings. Caches and safety copies are left out. */
const dump = (page) =>
  page.evaluate(
    () =>
      new Promise((done, fail) => {
        const open = indexedDB.open('keyval-store');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const all = {};
          const tx = open.result.transaction('keyval').objectStore('keyval').openCursor();
          tx.onsuccess = () => {
            const c = tx.result;
            if (!c) {
              const local = {};
              for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (k.startsWith('dodgy:') && k !== 'dodgy:track:screen') local[k] = localStorage.getItem(k);
              }
              done({ idb: all, local });
              return;
            }
            if (typeof c.key === 'string' && c.key !== 'bunker-icons' && !c.key.startsWith('backup:')) all[c.key] = JSON.stringify(c.value);
            c.continue();
          };
        };
      }),
  );

async function openArchive(page) {
  await page.waitForSelector('.app-shell');
  // On a phone, Archive sits under the side bar's More/Menu; the rail button exists either way.
  await page.evaluate(() => [...document.querySelectorAll('.side-rail button')].find((b) => b.textContent.trim() === 'Archive')?.click());
  await page.getByRole('button', { name: /Back up everything/ }).waitFor();
}

const server = await serveDist();
const browser = await chromium.launch();
const fail = (m) => {
  console.error('FAIL:', m);
  process.exitCode = 1;
};

// Device 1: open, add something of our own, and back up everything.
const one = await browser.newContext({ ...devices[from], acceptDownloads: true, serviceWorkers: 'block' });
const p1 = await one.newPage();
await p1.goto(server.url);
await openArchive(p1);
await p1.evaluate(() => localStorage.setItem('dodgy:rosters:tour', 'step0-check'));
const [download] = await Promise.all([p1.waitForEvent('download'), p1.getByRole('button', { name: /Back up everything/ }).click()]);
const file = await download.path();
const sent = await dump(p1);
console.log(`${from}: backup made, ${Math.round(readFileSync(file).length / 1024)} KB, ${Object.keys(sent.idb).length} items`);

// Device 2: brand new, with its own starter data, then restore the file.
const two = await browser.newContext({ ...devices[to], serviceWorkers: 'block' });
const p2 = await two.newPage();
await p2.goto(server.url);
await openArchive(p2);
await p2.evaluate(() => localStorage.setItem('dodgy:only-on-device-2', 'yes'));
const own = await dump(p2);
await p2.locator('input[type=file][accept=".json,application/json"]').setInputFiles(file);
await Promise.all([p2.waitForEvent('load'), p2.getByRole('button', { name: 'Restore', exact: true }).click()]);
await p2.waitForSelector('.app-shell');
const got = await dump(p2);

const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]);
const d1 = diff(sent.idb, got.idb);
const d2 = diff(sent.local, got.local);
if (d1.length) fail(`${d1.length} items differ after restore: ${d1.slice(0, 5).join(', ')}`);
if (d2.length) fail(`settings differ after restore: ${d2.join(', ')}`);
if (!d1.length && !d2.length) console.log(`${to}: restored, all ${Object.keys(got.idb).length} items and ${Object.keys(got.local).length} settings match`);

// Undo the restore: device 2 goes back to its own data and settings.
await openArchive(p2);
await p2.getByRole('button', { name: /Undo last restore/ }).click();
await Promise.all([p2.waitForEvent('load'), p2.getByRole('button', { name: 'Restore', exact: true }).click()]);
await p2.waitForSelector('.app-shell');
const back = await dump(p2);
const d3 = diff(own.idb, back.idb);
const d4 = diff(own.local, back.local);
if (d3.length) fail(`${d3.length} items differ after undo: ${d3.slice(0, 5).join(', ')}`);
if (d4.length) fail(`settings differ after undo: ${d4.join(', ')}`);
if (!d3.length && !d4.length) console.log(`${to}: undo put back all ${Object.keys(back.idb).length} items and its own settings`);

await browser.close();
server.close();
