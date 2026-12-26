// An event's field in Dodgy's Fields is on the same screen as Field Day (Goldy, Dec 24), on the built app (after `npm run build`):
//   node scripts/e2e/eventfield.mjs [--shots=/some/folder]
// Build, Walk, Plan, and Play, one menu, team notes and details kept, bunkers locked, and Play leaves the field alone.
import { chromium, devices, gameIn, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function run(device) {
  const ok = (v, m) => {
    console.log(`${v ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!v) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => ok(false, 'page error: ' + e.message));
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${device.replace(/\W+/g, '-')}-event-${n}.jpg`, type: 'jpeg', quality: 80 });
  const layout = () =>
    page.evaluate(async () => {
      const db = await new Promise((r) => { const q = indexedDB.open('keyval-store'); q.onsuccess = () => r(q.result); });
      const s = db.transaction('keyval').objectStore('keyval');
      return new Promise((r) => { const g = s.get('layout:worldcup-2026'); g.onsuccess = () => r(g.result); });
    });
  const menu = async () => {
    await page.click('.sandbox .dm-btn');
    await page.waitForSelector('.dm-bubble');
    await page.waitForTimeout(400);
  };
  const bubble = async (name) => {
    await menu();
    await page.locator('.dm-bubble', { hasText: name }).click();
  };
  const act = (name) => page.locator('.fm-act', { hasText: name });
  const question = page.getByText('Field in use');

  await page.goto(server.url);
  await page.waitForSelector('.start-mode-field', { timeout: 60000 });
  await page.click('.dm-btn:visible');
  await page.click('.dm-other');
  await page.locator('.dm-more .fm-li', { hasText: 'Fields' }).click();
  await page.waitForSelector('.sandbox .dm-btn');
  await page.waitForTimeout(1500);
  const before = await layout();
  await menu();
  ok((await page.locator('.fm-field').innerText()).includes('World Cup 2026'), 'Fields opens the event’s field on the Fields screen');
  const bubbles = (await page.locator('.dm-bubble').allInnerTexts()).map((t) => t.trim());
  ok(bubbles.join() === 'Home,Build,Walk,Plan,Play', 'its bubbles: ' + bubbles.join(', '));
  ok((await act('Notes').count()) === 1 && (await act('Details').count()) === 1, 'team notes and event details are in the menu');
  await shot('menu');

  await act('Notes').click();
  await page.locator('.sheet textarea').first().waitFor();
  ok(true, 'team notes open');
  await page.keyboard.press('Escape');
  if (await page.locator('.sheet').count()) await page.locator('.sheet button[aria-label="Close"], .sheet .x').first().click();

  // Play, running forward into bunkers, changes nothing on the event's field.
  await bubble('Play');
  const game = await gameIn(page);
  // The first 3D picture takes about 20 s on a machine with no graphics chip, and the tap waits for it.
  await game.locator('#play').tap({ timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.keyboard.down('w');
  await page.waitForTimeout(4000);
  await page.keyboard.up('w');
  await shot('play');
  await game.locator('#pause').click();
  await game.locator('#card button', { hasText: 'Quit to menu' }).click();
  await game.locator('#leave').click();
  await page.waitForSelector('.play-game', { state: 'detached' });
  await page.waitForTimeout(900);
  const after = await layout();
  ok(JSON.stringify(after) === JSON.stringify(before), 'Play leaves the event’s field exactly as it was');

  // Build asks first; "no" stays where you were, "yes" opens Build, and leaving Build locks it again.
  await bubble('Build');
  await question.waitFor();
  await shot('locked');
  await page.locator('.sheet .btn', { hasText: 'Cancel' }).click();
  ok(!(await page.locator('.fc-bunkers').count()), 'saying no stays out of Build');
  await bubble('Build');
  await page.locator('.btn', { hasText: 'Unlock to fix' }).click();
  await page.waitForSelector('.fc-bunkers');
  await page.waitForTimeout(500);
  await menu();
  await page.locator('.fm-fold', { hasText: 'Field settings' }).click();
  ok(!(await page.locator('.fm-remove').count()), 'Unlock to fix opens Build, with no Delete for an event’s field');
  await shot('build');
  await page.locator('.dm-bubble', { hasText: 'Plan' }).click();
  await page.waitForTimeout(1200);
  await bubble('Build');
  await question.waitFor();
  ok(true, 'leaving Build locks it again');
  await page.locator('.sheet .btn', { hasText: 'Cancel' }).click();
  ok(JSON.stringify((await layout()).bunkers) === JSON.stringify(before.bunkers), 'and no bunker moved');

  // The shelf leads with it, with the same ⋯ as any field, less what belongs to its event.
  await menu();
  await page.locator('.fm-link', { hasText: 'Switch' }).click();
  await page.locator('.btn', { hasText: 'All fields' }).click();
  await page.waitForSelector('.fh-hero');
  await shot('shelf');
  await page.click('.fh-hero-dots');
  const more = await page.locator('.menu-list .btn').allInnerTexts();
  ok(more.length === 3 && more.some((t) => t.includes('Try on a copy')) && !more.some((t) => /Delete|Rename|Move/.test(t)), 'its ⋯: ' + more.join(', '));

  // A field with no event keeps team notes and its breakouts to play (Dodgy's review of PR 279), less the event's Details.
  await page.locator('.menu-list .btn', { hasText: 'Try on a copy' }).click();
  await page.waitForSelector('.fc-bunkers');
  await bubble('Plan');
  await page.getByRole('button', { name: 'Switch to 2D' }).click(); // Build leaves you in 3D
  await page.waitForSelector('.fm-plan.flat');
  await page.getByRole('button', { name: 'Breakout', exact: true }).click();
  await page.waitForTimeout(500);
  const c = await page.locator('canvas').first().boundingBox();
  await page.mouse.move(c.x + c.width * 0.05, c.y + c.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width * 0.3, c.y + c.height * 0.4, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  await menu();
  const acts = (await page.locator('.fm-act').allInnerTexts()).map((t) => t.trim());
  ok(acts.join() === 'Notes,Play breakouts', 'a field with no event has: ' + acts.join(', '));
  await shot('free');
  await act('Play breakouts').click();
  await page.waitForSelector('.fm-sheet', { state: 'detached' });
  await page.waitForTimeout(1200);
  ok(!(await page.locator('.fm-plan-tools').count()), 'Play breakouts opens');
  await shot('free-play');
  await ctx.close();
}

// One at a time: Play draws in 3D, and two at once starve each other. --device= checks just one.
const only = process.argv.find((a) => a.startsWith('--device='))?.split('=')[1];
for (const d of only ? [only] : ['iPhone 15', 'iPad Pro 11 landscape']) await run(d);
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All good');
process.exit(failures ? 1 : 0);
