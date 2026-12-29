// Quick notes never leak, get lost, or change the field, on the built app (run after `npm run build`):
//   node scripts/e2e/notesafe.mjs
// Just-me notes, and an event's own notes and to-dos, stay out of every shared file and come back with a reopened event; a reload mid-word loses nothing;
// while a note is open, a drag moves nothing and a drawing tool left on draws nothing; the box's words never overlap.
import { readFileSync } from 'node:fs';
import { chromium, devices, serveDist } from './serve.mjs';

let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();
const LID = 'worldcup-2026';
await Promise.all(['iPhone SE (3rd gen)', 'iPhone 15', 'iPad Pro 11'].map(async (device) => {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const page = await (await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block', acceptDownloads: true })).newPage();
  page.setDefaultTimeout(20000);
  await page.route(/logistics\.sewmischief/, (r) => r.abort());
  // No share sheet here, so files download and can be read.
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const db = (key, change) => page.evaluate(([k, c]) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      const g = st.get(k);
      g.onsuccess = () => (c ? (st.put({ ...g.result, ...c }, k).onsuccess = () => done(null)) : done(g.result));
    };
  }), [key, change]);
  const btn = page.getByRole('button', { name: 'New note' });
  const input = page.getByLabel('Your note', { exact: true });
  const done = page.getByRole('button', { name: 'Done', exact: true }).last();
  const goto = async (place) => {
    await page.evaluate((p) => localStorage.setItem('dodgy:place', JSON.stringify(p)), place);
    await page.reload();
    await btn.waitFor();
    await page.waitForTimeout(700);
  };
  const file = async (tap) => {
    const [d] = await Promise.all([page.waitForEvent('download'), tap()]);
    return readFileSync(await d.path(), 'utf8');
  };
  const spot = async (x, y) => {
    const c = await page.locator('canvas').first().boundingBox();
    const s = Math.min(c.width / 164, c.height / 134);
    return [c.x + (c.width - 150 * s) / 2 + x * s, c.y + (c.height - 120 * s) / 2 + y * s];
  };
  const drag = async ([x0, y0], [x1, y1]) => {
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6);
    await page.mouse.up();
    // A drag slides the view, so it goes back to where spots are measured from.
    await page.getByRole('button', { name: 'Fit' }).dispatchEvent('click');
    await page.waitForTimeout(300);
  };
  const tag = async () => (await page.locator('.nt-chip').first().innerText()).trim();

  await page.goto(server.url);
  await btn.waitFor();
  await page.waitForTimeout(1200);
  await db('layout:' + LID, {
    marks: [{ id: 'm1', layer: 'breakout', points: [25, 112, 60, 112], name: 'Low run' }],
    zones: [{ id: 'z1', name: 'Middle', points: [100, 78, 122, 78, 122, 94, 100, 94], color: '#ffcc00' }],
    notes: [{ id: 'mine', text: 'Private tip', at: 1 }, { id: 'ours', text: 'Team tip', at: 2, team: true }],
  });
  await db('settings', { layers: { breakout: true, lane: true, bounce: true }, show: { zones: true, names: true } });

  // Nothing moves while a note is open.
  await goto({ name: 'sandbox', open: { id: LID, mode: 'plan' } });
  const drawn = async () => { const l = await db('layout:' + LID); return JSON.stringify([l.marks, l.zones]); };
  const before = await drawn();
  await page.touchscreen.tap(...(await spot(42, 112)));
  await page.waitForTimeout(400);
  check(await page.locator('.mark-card').isVisible(), 'the line is picked');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${device.slice(0, 9)}-line.png` });
  await btn.click();
  check((await tag()) === 'Low run', 'a note starts out about the picked line');
  await drag(await spot(60, 112), await spot(75, 100));
  await page.touchscreen.tap(...(await spot(113, 88)));
  await page.waitForTimeout(300);
  const zone = await tag();
  check(zone === 'Middle', `a tap on a zone makes it about the zone (${zone})`);
  await drag(await spot(113, 88), await spot(125, 98));
  await done.click();
  await page.waitForTimeout(700);
  check((await drawn()) === before, 'dragging a line’s end or a zone moves nothing');

  // A drawing tool left on.
  await goto({ name: 'sandbox', open: { id: LID, mode: 'plan' } });
  await page.locator('.fm-plan-tools button, .fm-plan button', { hasText: 'Breakout' }).first().click();
  await page.waitForTimeout(300);
  await btn.click();
  await drag(await spot(30, 104), await spot(60, 90));
  await page.waitForTimeout(400);
  await page.touchscreen.tap(...(await spot(74.978, 64.76)));
  await page.waitForTimeout(300);
  check(/Middle brick/.test(await tag()), 'with a drawing tool on, a tap still picks');
  await page.waitForTimeout(500);
  check((await drawn()) === before, 'and nothing is drawn');

  // The words in the box.
  await input.fill('Check the gap');
  await page.getByRole('button', { name: 'Share with team' }).click();
  await page.waitForTimeout(200);
  const boxes = await page.locator('.nt-who, .nt-link, .nt-done').evaluateAll((l) => l.map((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, e.textContent]; }));
  const over = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1).map((b) => a[4] + ' / ' + b[4]));
  check(!over.length && boxes.every((b) => b[2] <= page.viewportSize().width), `no words overlap once it's shared ${over}`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${device.slice(0, 9)}-shared.png` });
  await page.getByRole('button', { name: 'Make it just me' }).click();
  await page.waitForTimeout(400);

  // A reload in the middle of a word.
  await input.pressSequentially(' now');
  await page.reload();
  await btn.waitFor();
  await page.waitForTimeout(3500);
  const kept = (await db('layout:' + LID)).notes.filter((n) => n.text.startsWith('Check the gap'));
  check(kept.length === 1 && kept[0].text === 'Check the gap now' && !kept[0].team, 'a reload mid-word keeps every word, once');
  check(!(await page.evaluate(() => localStorage.getItem('dodgy:note-draft'))), 'and tidies up after itself');

  // Shared files. The event has notes of its own, typed on its page, and a to-do.
  const ev = await db('event:' + (await db('layout:' + LID)).eventId);
  await goto({ name: 'event', id: ev.id });
  await page.getByLabel('Event page').selectOption('notes');
  await page.locator('.ev-panel textarea').fill('Bench two starters');
  await page.locator('.ev-panel textarea').blur();
  await page.waitForTimeout(500);
  await db('event:' + ev.id, { checklist: [{ id: 'c1', text: 'Ask about lane 3' }] });
  check((await db('layout:' + LID)).event.notes === 'Bench two starters', 'the event’s notes are on its layout too');
  const PRIVATE = ['Private tip', 'Check the gap', 'Bench two starters', 'Ask about lane 3'];
  const leaks = (text) => PRIVATE.filter((t) => text.includes(t)).join(', ') || (text.includes('Team tip') ? '' : 'no team note');
  await goto({ name: 'track', start: { name: 'tour', id: ev.tournamentId }, title: 'Scout' });
  await page.locator('.dm-btn:visible').click();
  const rosters = leaks(await file(() => page.getByText('Share event').click()));
  check(!rosters, `Share event leaves your own notes and to-dos out ${rosters}`);
  await goto({ name: 'layouts' });
  await page.getByLabel('More for ' + (await db('layout:' + LID)).name, { exact: true }).last().click();
  const field = leaks(await file(() => page.getByRole('button', { name: 'Share file' }).click()));
  check(!field, `so does a layout's own file ${field}`);

  await goto({ name: 'event', id: ev.id });
  await page.getByRole('button', { name: 'Close out' }).click();
  await page.waitForTimeout(1500);
  await goto({ name: 'archive' });
  await page.locator('.arc-body .lib-row', { hasText: ev.name }).click();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${device.slice(0, 9)}-archive.png` });
  const pack = leaks(await file(() => page.getByRole('button', { name: 'Share file' }).click()));
  check(!pack, `so does a shared archive ${pack}`);
  await page.getByRole('button', { name: 'Reopen', exact: true }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Reopen', exact: true }).click();
  await page.waitForTimeout(1500);
  const back = (await db('layout:' + LID))?.notes.map((n) => n.text) ?? [];
  check(['Private tip', 'Team tip', 'Check the gap now'].every((t) => back.includes(t)), 'reopening the event brings your own notes back');
  const again = await db('event:' + ev.id);
  check(again.notes === 'Bench two starters' && again.checklist.length === 1, 'and the event’s own notes and to-dos');
}));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
