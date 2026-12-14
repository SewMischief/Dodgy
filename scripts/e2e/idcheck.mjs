// Plan B step 4 dry run, on the built app (run after `npm run build`):
//   node scripts/e2e/idcheck.mjs [--device="Pixel 7"]
// Opens Your profile › Undo a data move › Check the ID move, prints the report, and checks nothing changed.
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
const snapshot = () =>
  page.evaluate(
    () =>
      new Promise((done) => {
        const o = indexedDB.open('keyval-store');
        o.onsuccess = () => {
          const s = o.result.transaction('keyval').objectStore('keyval');
          const ks = s.getAllKeys();
          const vs = s.getAll();
          vs.onsuccess = () => done(JSON.stringify([ks.result, vs.result]));
        };
      }),
  );
await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.waitForTimeout(1500);
await page.evaluate(() => document.querySelector('.side-rail .rail-logo-btn')?.click());
await page.locator('.arc-moves summary').click();
const before = await snapshot();
await page.getByRole('button', { name: /Check the ID move/ }).click();
await page.locator('.id-report').waitFor();
const lines = await page.locator('.id-report li').allTextContents();
lines.forEach((l) => console.log('  ' + l));
check(lines.length >= 4 && lines.at(-1) === 'Nothing was changed.', 'the dry run shows its report');
check((await snapshot()) === before, 'the dry run changed nothing on the device');
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
