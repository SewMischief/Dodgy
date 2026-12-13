// Opens every side-bar section on simulated devices and checks each one draws without an error.
// Run after `npm run build`:  node scripts/e2e/screens.mjs
import { chromium, devices, serveDist } from './serve.mjs';

const SECTIONS = ['Home', 'Build', 'Plan', 'Review', 'Track', 'Stats', 'Library', 'Archive', 'The Field', 'Rules'];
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
  for (const s of [...SECTIONS, 'Your profile']) {
    errors.length = 0;
    await page.evaluate((label) => {
      const btns = [...document.querySelectorAll('.side-rail button')];
      (label === 'Your profile' ? document.querySelector('.side-rail .rail-logo-btn') : btns.find((b) => b.textContent.trim() === label))?.click();
    }, s);
    await page.waitForTimeout(700);
    const crashed = await page.locator('.crash-screen').count();
    if (errors.length || crashed) bad.push(`${s}${errors.length ? ': ' + errors[0] : ''}`);
  }
  console.log(`${bad.length ? 'FAIL' : 'PASS'}: ${name}, ${SECTIONS.length + 1} sections open${bad.length ? ' except ' + bad.join('; ') : ''}`);
  failures += bad.length;
  await ctx.close();
}
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
