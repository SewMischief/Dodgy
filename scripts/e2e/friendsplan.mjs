// A plan someone sends opens with everything drawn on it, in Field Day and in Dodgy's Fields, on the built apps (run after
// `npm run build` and `npm run build:field`):
//   node scripts/e2e/friendsplan.mjs [--app=field|dodgy] [--shots=<folder>]
// One device draws a lane on World Cup 2026 and sends a pack: a slide, and the layout file, which has Dodgy's saved
// breakouts in it. Another, which has its own World Cup 2026 with nothing on it, opens that pack: before Dec 29 the lane
// was dropped, and nothing said so. Then it goes to Build, and takes a slide and a picture of the layout there.
// The team's notes go along in Dodgy. Field Day, which never shows them, neither keeps them nor sends them on.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, devices, dist, fieldDist, openNewField, serveDist } from './serve.mjs';

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const shots = arg('shots');
const APPS = [
  { app: 'Field Day', key: 'field', dir: fieldDist, db: 'dodgy-field', slide: 'picture', pack: 'Send it all to a friend' },
  { app: 'Dodgy', key: 'dodgy', dir: dist, db: 'keyval-store', event: 'worldcup-2026', slide: 'slide', pack: 'Send a pack' },
].filter((a) => !arg('app') || a.key === arg('app'));
let failures = 0;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

for (const { app, key, dir, db, event, slide, pack: PACK } of APPS) {
  const server = await serveDist(undefined, { dir });
  const ok = (v, m) => {
    console.log(`${v ? 'PASS' : 'FAIL'}: ${app}: ${m}`);
    if (!v) failures++;
  };
  const open = async () => {
    const ctx = await browser.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', acceptDownloads: true });
    await ctx.addInitScript(() => (navigator.canShare = () => false)); // so files are saved, not shared
    await ctx.route((u) => /^https?:$/.test(u.protocol) && u.hostname !== '127.0.0.1', (r) => r.abort());
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => ok(false, `page error: ${e.message}`));
    await page.goto(server.url);
    await page.waitForSelector(event ? '.start-mode-field' : '.field-start');
    await page.waitForTimeout(800);
    return { ctx, page };
  };
  /** Dodgy's Fields: one field, or the list of them. Field Day opens on the list. */
  const go = async (page, where) => {
    await page.evaluate((w) => {
      localStorage.setItem('dodgy:place', JSON.stringify({ name: 'sandbox', open: w }));
      sessionStorage.setItem('dodgy:open', '1');
    }, where);
    await page.reload();
  };
  const fields = (page) => page.evaluate((db) => new Promise((done) => {
    const o = indexedDB.open(db);
    o.onsuccess = () => {
      const s = o.result.transaction('keyval').objectStore('keyval'), k = s.getAllKeys(), v = s.getAll();
      v.onsuccess = () => {
        const all = k.result.map((key, i) => [String(key), v.result[i]]);
        const layers = all.find(([key]) => key === 'settings')?.[1]?.layers ?? {};
        done({ layers, list: all.filter(([key, l]) => key.startsWith('layout:') && !l.eventId).map(([, l]) => ({ id: l.id, name: l.name, lines: l.marks?.length ?? 0, notes: l.notes?.length ?? 0, breakouts: (all.find(([key]) => key === 'track:breakouts:' + l.id)?.[1] ?? []).map((b) => b.name).join() })) });
      };
    };
  }), db);
  /** Dodgy's breakouts, saved with a field. Field Day has none. */
  const saveBreakout = (page, layoutId, name) => page.evaluate(([db, layoutId, name]) => new Promise((done) => {
    indexedDB.open(db).onsuccess = (e) => {
      const t = e.target.result.transaction('keyval', 'readwrite');
      t.objectStore('keyval').put([{ id: name, layoutId, name, slots: [{ label: 'Snake', steps: [{ beat: 1, x: 40, y: 100 }] }], updatedAt: 1 }], 'track:breakouts:' + layoutId);
      t.oncomplete = done;
    };
  }), [db, layoutId, name]);
  const NOTE = { id: 'n', text: 'Their snake is slow', at: 1, team: true };
  const addNote = (page, layoutId) => page.evaluate(([db, layoutId, note]) => new Promise((done) => {
    indexedDB.open(db).onsuccess = (e) => {
      const t = e.target.result.transaction('keyval', 'readwrite'), s = t.objectStore('keyval');
      s.get('layout:' + layoutId).onsuccess = (g) => s.put({ ...g.target.result, notes: [note] }, 'layout:' + layoutId);
      t.oncomplete = done;
    };
  }), [db, layoutId, NOTE]);
  const menu = async (page) => {
    await page.waitForTimeout(400);
    if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
    await page.waitForSelector('.fm-sheet');
    await page.waitForTimeout(400);
  };
  const send = async (page, what) => {
    await menu(page);
    await page.locator('.fm-one button', { hasText: 'Save or send' }).click();
    await page.getByRole('button', { name: what }).click();
  };
  const shelf = async (page) => {
    if (event) await go(page, 'shelf');
    else if (!(await page.locator(':is(.fh-hero, .field-start)').count())) {
      await menu(page);
      await page.locator('.dm-bubble', { hasText: 'Home' }).click();
    }
    await page.waitForSelector('.fh-hero, .fh-first, .field-start');
    await page.waitForTimeout(500);
  };
  const importing = async (page) => {
    await openNewField(page);
    await page.locator('.sb-start', { hasText: 'Import' }).click();
    await page.waitForSelector('input[type=file]', { state: 'attached' });
    await page.waitForTimeout(300);
  };
  /** Gives the Import sheet these files, and waits for the field it opens. */
  const bring = async (page, files) => {
    await shelf(page);
    await importing(page);
    await page.locator('input[type=file]').first().setInputFiles(files);
    await page.waitForSelector('.field-wrap canvas');
    await page.waitForTimeout(1500);
  };
  const shot = (page, n) => shots && page.screenshot({ path: `${shots}/${key}-${n}.jpg`, type: 'jpeg', quality: 80 });

  // Theirs: a lane on World Cup 2026, sent as a pack.
  const a = await open();
  await addNote(a.page, event ?? 'example-world-cup-2026');
  if (event) {
    await saveBreakout(a.page, event, 'Fast snake');
    await go(a.page, { id: event, mode: 'plan' });
  } else await a.page.locator('.start-mode', { hasText: 'Plan' }).click();
  await a.page.locator('.fm-plan-add', { hasText: 'Lane' }).click();
  const box = await a.page.locator('.field-wrap canvas').first().boundingBox();
  const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy];
  await a.page.mouse.move(...at(0.3, 0.5));
  await a.page.mouse.down();
  await a.page.mouse.move(...at(0.7, 0.42), { steps: 8 });
  await a.page.mouse.up();
  await a.page.getByRole('button', { name: 'Set', exact: true }).click();
  await a.page.waitForTimeout(900);
  await send(a.page, new RegExp('^Take a ' + slide));
  await a.page.getByText(slide + ' 1 added').waitFor();
  const got = [];
  a.page.on('download', (d) => got.push(d));
  await send(a.page, new RegExp('^' + PACK));
  await a.page.waitForTimeout(2500);
  const folder = mkdtempSync(join(tmpdir(), 'pack-'));
  const pack = [];
  for (const d of got) {
    pack.push(join(folder, d.suggestedFilename()));
    await d.saveAs(pack.at(-1));
  }
  const file = pack.find((f) => f.endsWith('.json'));
  ok(file && pack.length === 2, `the pack is a ${slide} and the layout (${pack.map((f) => f.split('/').at(-1)).join(', ')})`);
  const sent = JSON.parse(readFileSync(file, 'utf8'));
  ok(sent.notes.length === (event ? 1 : 0), event ? 'with the team’s note' : 'without a hidden team note that was on the field');
  writeFileSync(file, JSON.stringify({ ...sent, notes: [NOTE] })); // as Dodgy sends it
  await a.ctx.close();

  // Mine: my own World Cup 2026 with nothing on it (Field Day comes with one), and lanes hidden, as they start.
  const { ctx, page } = await open();
  const bare = join(folder, 'bare.dodgy.json');
  writeFileSync(bare, JSON.stringify({ ...sent, marks: [], notes: [] }));
  await bring(page, bare);
  const had = (await fields(page)).list;
  const mine = had.find((l) => l.name === 'World Cup 2026');
  ok(mine && had.every((l) => !l.lines), 'I have World Cup 2026 with nothing drawn on it');
  await bring(page, file);
  const now = await fields(page);
  const theirs = now.list.find((l) => !had.some((h) => h.id === l.id));
  ok(theirs?.lines === 1, `their lane is here after opening the file (${now.list.map((l) => `${l.name}: ${l.lines} lines`).join(', ')})`);
  ok(now.layers.lane === true, 'and lanes are showing');
  ok(theirs?.notes === (event ? 1 : 0), event ? 'the team’s note came too' : 'the team’s note in the file stayed out');
  if (event) ok(theirs?.breakouts === 'Fast snake', `the breakout saved with it came too (${theirs?.breakouts || 'none'})`);
  await shot(page, 'opened');
  ok(now.list.find((l) => l.id === mine.id).lines === 0 && theirs?.name === 'World Cup 2026 (2)', 'my own is as it was, and theirs has its own name');
  await bring(page, pack);
  const after = (await fields(page)).list;
  ok(after.length === now.list.length, 'the whole pack opens the same one, not another copy');
  if (event) ok(after.find((l) => l.id === theirs?.id)?.breakouts === 'Fast snake', 'with its breakout in there once');
  await menu(page);
  ok((await page.locator('.fm-sheet').innerText()).includes(theirs?.name), `the ${slide} opens on their layout (${theirs?.name})`);
  await shot(page, 'pack');

  // On a field opened from a slide, the first tap on Build could land back in Plan (Dec 29).
  await page.locator('.dm-bubble', { hasText: 'Build' }).click();
  const built = await page.waitForSelector('.view3d canvas', { timeout: 10000 }).then(() => true, () => false);
  ok(built, 'Build opens from there on the first tap');
  if (!built) await (await menu(page), page.locator('.dm-bubble', { hasText: 'Build' }).click());
  await page.waitForTimeout(1500);

  // Build shows the field in 3D, with no flat field behind it: both of these said they couldn't.
  const says = (text) => page.getByText(text).first().waitFor({ timeout: 8000 }).then(() => true, () => false);
  await send(page, new RegExp('^Take a ' + slide));
  ok(await says(slide + ' 1 added'), `Take a ${slide} works in Build`);
  await shot(page, 'build-slide');
  await menu(page);
  await page.locator('.fm-one button', { hasText: 'Save or send' }).click();
  await page.getByText('More ways').click();
  const picture = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
  await page.getByRole('button', { name: 'Picture of the layout' }).click();
  const saved = await picture;
  ok(saved?.suggestedFilename().endsWith('-layout.png'), 'and so does Picture of the layout');
  if (shots && saved) await saved.saveAs(`${shots}/${key}-layout.png`);
  await menu(page);
  await page.locator('.dm-bubble', { hasText: 'Plan' }).click();
  await page.waitForTimeout(800);
  const next = await page.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.endsWith('sandbox:last'))[1]).mode);
  ok(next === 'plan', `Plan, picked from Build, is where it opens next time (${next})`);

  // A file that isn't a layout, then a pasted code that isn't one.
  await shelf(page);
  await importing(page);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":') });
  const said = page.getByText('That doesn’t look like a layout.');
  await said.waitFor();
  await shot(page, 'bad');
  ok(!/JSON|token|Unexpected/i.test(await page.locator('.sheet').innerText()), 'a bad file gets a plain message');
  await page.locator('.sheet-head button').click();
  await importing(page);
  ok(!(await said.count()), 'and it’s gone when Import opens again');
  await page.getByText('Paste a layout code').click();
  await page.locator('.sheet textarea').fill('hello');
  await page.getByRole('button', { name: 'Import code' }).click();
  await said.waitFor();
  ok(true, 'a bad code gets the same message');
  await ctx.close();
  server.close();
}
await browser.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
