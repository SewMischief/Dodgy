// Plan B step 2 checks for Your profile › This device (run after `npm run build`):
//   node scripts/e2e/profile.mjs [--device="Pixel 7"]
// Import brings in a layout and a match file, and a backup file asks "Restore?"; the storage meter shows;
// the Ready check lists pass or fail with this device's version.
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, devices, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const dir = mkdtempSync(join(tmpdir(), 'dodgy-files-'));
const layoutFile = join(dir, 'layout.dodgy.json');
writeFileSync(layoutFile, JSON.stringify({ v: 1, name: 'Imported check', bunkers: [], zones: [] }));
const junk = join(dir, 'notes.txt');
writeFileSync(junk, 'not a dodgy file');

const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPad Pro 11')], acceptDownloads: true, serviceWorkers: 'block' });
const page = await ctx.newPage();
await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.evaluate(() => document.querySelector('.side-rail .rail-logo-btn')?.click());
await page.getByRole('button', { name: /Import a file/ }).waitFor();

const input = page.locator('.this-device input[type=file]');
await input.setInputFiles([layoutFile, junk]);
await page.locator('.td-msg').waitFor({ timeout: 5000 }).catch(() => {});
const msg = (await page.locator('.td-msg').textContent().catch(() => '')) ?? '';
check(msg.includes('Imported check'), 'Import brings a layout file into The Field');
check(msg.includes('notes.txt: That isn’t a Dodgy file.'), 'a file that isn’t Dodgy’s gets a plain message, and the rest still come in');

const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Back up everything/ }).click()]);
await input.setInputFiles(await download.path());
check(await page.getByText('Restore this backup?').waitFor({ timeout: 5000 }).then(() => true, () => false), 'a backup file brought in by Import asks "Restore?" first');
await page.getByRole('button', { name: 'Cancel' }).click();

check(await page.locator('.storage-meter').isVisible(), 'the storage meter shows how much Dodgy uses');
await page.getByRole('button', { name: /Ready check/ }).click();
await page.locator('.ready-list li').first().waitFor({ timeout: 5000 }).catch(() => {});
const items = await page.locator('.ready-list li').count();
check(items === 4 && (await page.locator('.ready-version').textContent())?.startsWith('Dodgy '), `the Ready check lists ${items} checks with this device’s version`);

await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
