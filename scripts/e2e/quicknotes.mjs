// Quick notes (Goldy, Dec 26: "add new notes easily, whenever they hit us"), on the built app (run after `npm run build`):
//   node scripts/e2e/quicknotes.mjs
// The Note button is beside the face on every page; a note saves by itself, starts as Just me, and is about what's
// tapped; leaving right after typing loses nothing; the list finds it and opens it where it was made.
import { chromium, devices, serveDist } from './serve.mjs';

let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();
await Promise.all(['iPhone 15', 'iPad Pro 11 landscape'].map(async (device) => {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const page = await (await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' })).newPage();
  await page.route(/logistics\.sewmischief/, (r) => r.abort());
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const saved = (key) => page.evaluate((k) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const r = o.result.transaction('keyval').objectStore('keyval').get(k);
      r.onsuccess = () => done(r.result);
    };
  }), key);
  const notes = async () => (await saved('layout:worldcup-2026')).notes ?? [];
  const btn = page.getByRole('button', { name: 'New note' });
  const input = page.getByLabel('Your note', { exact: true });
  const goto = async (place) => {
    await page.evaluate((p) => localStorage.setItem('dodgy:place', JSON.stringify(p)), place);
    await page.reload();
    await btn.waitFor();
    await page.waitForTimeout(700);
  };
  /** Where a spot on the field is on screen, from the canvas's own size (7 ft of space around the field). */
  const spot = async (x, y) => {
    const c = await page.locator('canvas').first().boundingBox();
    const s = Math.min(c.width / 164, c.height / 134);
    return [c.x + (c.width - 150 * s) / 2 + x * s, c.y + (c.height - 120 * s) / 2 + y * s];
  };

  await page.goto(server.url);
  await btn.waitFor();
  await page.waitForTimeout(1200);

  // Home: a general note, saved with no Save button, even when the app is left at once.
  await btn.click();
  check(await input.evaluate((e) => e === document.activeElement), 'typing starts right away');
  await input.fill('Bring extra pods');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.waitForTimeout(300);
  check((await saved('notes:general'))?.[0]?.text === 'Bring extra pods', 'a general note from Home saves by itself');

  // A field: the tag starts as the field, a tap on a bunker makes the note about it.
  await goto({ name: 'sandbox', open: { id: 'worldcup-2026', mode: 'plan' } });
  const before = (await notes()).length;
  await btn.click();
  check(/World Cup 2026/.test(await page.locator('.nt-chip').innerText()), 'on a field it starts out about the field');
  await input.fill('Soft on the snake side');
  await page.touchscreen.tap(...(await spot(74.978, 64.76)));
  await page.waitForTimeout(700);
  check(/Middle brick/.test(await page.locator('.nt-chip').innerText()), 'a tap on a bunker makes the note about it');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${device.slice(0, 4)}-box.png` });
  let n = (await notes()).at(-1);
  check((await notes()).length === before + 1 && n.about?.name === 'Middle brick' && !n.team, 'one note is saved, on the bunker, just for you');
  await page.getByRole('button', { name: 'Share with team' }).click();
  await page.waitForTimeout(500);
  check((await notes()).at(-1).team === true, 'sharing is its own tap');
  await page.getByRole('button', { name: 'Make it just me' }).click();
  await page.waitForTimeout(500);
  check(!(await notes()).at(-1).team, 'and it can go back to just you');

  // Typing, then leaving for Home in the same moment, loses nothing.
  await input.fill('Soft on the snake side, late');
  await page.getByRole('button', { name: /^Menu for/ }).click();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await page.waitForSelector('.start-mode-field');
  await page.waitForTimeout(600);
  check((await notes()).at(-1).text === 'Soft on the snake side, late', 'words typed just before leaving are kept');
  check((await page.locator('.nt-box').count()) === 0, 'the box closes with its page');

  // The list: Here first, then All with search, and a tap opens the note on its field with the bunker picked.
  await btn.click();
  await page.getByRole('button', { name: 'Notes ›' }).click();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByLabel('Search notes').fill('middle late');
  await page.waitForTimeout(500);
  check((await page.locator('.note-row').count()) === 1, 'search finds it by its words and its bunker');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${device.slice(0, 4)}-list.png` });
  await page.locator('.nt-open').click();
  await page.locator('.nt-box').waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(700);
  check((await input.inputValue().catch(() => '')) === 'Soft on the snake side, late' && /Middle brick/.test(await page.locator('.nt-chip').innerText()), 'a tap opens it on its field');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.waitForTimeout(300);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${device.slice(0, 4)}-dot.png` });

  // Holding the bunker shows its card with the note and a Note button.
  const [bx, by] = await spot(74.978, 64.76);
  await page.mouse.move(bx, by);
  await page.mouse.down();
  await page.waitForTimeout(900);
  await page.mouse.up();
  await page.waitForTimeout(400);
  check(/snake side, late/.test(await page.locator('.bunker-card').innerText()), 'the bunker’s card has its note');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${device.slice(0, 4)}-card.png` });
  await page.locator('.bunker-card').getByRole('button', { name: 'Note' }).click();
  check(/Middle brick/.test(await page.locator('.nt-chip').innerText()), 'and starts another about it');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.waitForTimeout(300);
  check((await notes()).length === before + 1, 'an empty note is never saved');

  // 3D: the same tap.
  await page.locator('.bunker-card').getByRole('button', { name: 'Close' }).click();
  await page.locator('.fm-dim').click();
  await page.waitForTimeout(5000);
  await btn.click();
  // Across the field, some bunker is always in the way.
  const v = page.viewportSize();
  for (const fx of [0.4, 0.5, 0.6, 0.7]) await page.touchscreen.tap(v.width * fx, v.height * 0.53).then(() => page.waitForTimeout(300));
  check(!/World Cup 2026/.test(await page.locator('.nt-chip').innerText()), 'in 3D, a tap on a bunker works too');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${device.slice(0, 4)}-3d.png` });
  await page.getByRole('button', { name: 'Done' }).click();

  // A player's page: the note goes on the player, and is only for you.
  await goto({ name: 'teams' });
  await page.getByText('Red Legion').first().click();
  await page.getByRole('tab', { name: 'Info' }).click();
  await page.locator('.tp-player').first().click();
  await page.getByRole('tab', { name: 'Scouting' }).click();
  await page.waitForTimeout(500);
  const who = (await page.locator('.tp-hero h2').innerText()).trim().replace(/^#\S+ /, '');
  await btn.click();
  const tag = (await page.locator('.nt-chip').innerText()).trim();
  check(tag === who, `on a player it’s about the player (${tag}, ${who})`);
  await input.fill('Jumps early');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.waitForTimeout(400);
  check(/Jumps early/.test(await page.locator('.tp-notes').innerText()) && /Just me/.test(await page.locator('.tp-notes').innerText()), 'it shows on the player’s page, just for you');
}));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
