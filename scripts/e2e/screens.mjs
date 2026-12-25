// Opens every mode, each of its tabs, and every page in App settings on simulated devices and checks each one draws without an error.
// Run after `npm run build`:  node scripts/e2e/screens.mjs
import { chromium, devices, openMode, openSettings, serveDist } from './serve.mjs';

const MODES = ['Prep', 'Live', 'Review'];
const PAGES = ['Fields', 'Library', 'Rules', 'Profile'];
const server = await serveDist();
const browser = await chromium.launch();
let failures = 0;
for (const name of ['iPad Pro 11', 'iPhone 15', 'Pixel 7']) {
  const ctx = await browser.newContext({ ...devices[name], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  const bad = [];
  let opened = 0;
  const look = async (what, go) => {
    errors.length = 0;
    await go();
    await page.waitForTimeout(700);
    opened++;
    const crashed = await page.locator('.crash-screen').count();
    if (errors.length || crashed) bad.push(`${what}${errors.length ? ': ' + errors[0] : ''}`);
  };
  for (const m of MODES) {
    await look(m, () => openMode(page, m));
    for (const t of await page.locator('.mode-tab').allTextContents()) await look(`${m} › ${t}`, () => page.locator('.mode-tab', { hasText: t }).click());
  }
  for (const p of PAGES) await look(p, () => openSettings(page, p));
  console.log(`${bad.length ? 'FAIL' : 'PASS'}: ${name}, ${opened} pages open${bad.length ? ' except ' + bad.join('; ') : ''}`);
  failures += bad.length;
  await ctx.close();
}
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
