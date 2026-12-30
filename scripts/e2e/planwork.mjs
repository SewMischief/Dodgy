// Work drawn in Plan isn't lost (AC's bug hunt, Dec 29), on the built app (run after `npm run build`):
//   node scripts/e2e/planwork.mjs [--shots=/some/folder]
// A tap beside the zone name box keeps the zone, a typed name is one Undo step, and a full device says so. A copied field
// keeps its breakouts, a teammate's plan opens them (only to look), and a deleted note comes back with Undo.
import { chromium, devices, serveDist, spotOnGlass } from './serve.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const shots = arg('shots');
let failures = 0;
const server = await serveDist(undefined, arg('dist') ? { dir: arg('dist') } : {});
const browser = await chromium.launch();
const LID = 'worldcup-2026';
await Promise.all(['iPhone 15', 'iPad Pro 11 landscape'].map(async (device) => {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${device}: ${m}`);
    if (!ok) failures++;
  };
  const page = await (await browser.newContext({ ...devices[device], deviceScaleFactor: 1, serviceWorkers: 'block' })).newPage();
  page.setDefaultTimeout(6000);
  await page.route(/logistics\.sewmischief/, (r) => r.abort());
  page.on('pageerror', (e) => e.message !== 'Full' && check(false, 'page error: ' + e.message));
  const db = (key, change) => page.evaluate(([k, c]) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const t = o.result.transaction('keyval', 'readwrite');
      const st = t.objectStore('keyval');
      let out;
      st.get(k).onsuccess = (e) => {
        out = e.target.result;
        if (c) st.put((0, eval)(`(${c})`)(out), k);
      };
      t.oncomplete = () => done(out);
    };
  }), [key, change && String(change)]);
  const go = async (place) => {
    await page.evaluate((p) => localStorage.setItem('dodgy:place', JSON.stringify(p)), place);
    await page.reload();
    await page.waitForTimeout(1500);
  };
  const plan = (id = LID) => go({ name: 'sandbox', open: { id, mode: 'plan' } });
  const shot = async (name) => shots && page.screenshot({ path: `${shots}/${device.slice(0, 4)}-${name}.png` });
  /** The device runs out of room, or has some again. */
  const full = (on) => page.evaluate((on) => {
    const p = IDBObjectStore.prototype;
    p.real ??= p.put;
    p.put = on ? function () { this.transaction.abort(); throw new DOMException('Full', 'QuotaExceededError'); } : p.real;
  }, on);
  const menu = () => page.locator('.dm-btn:visible').first().click();
  const step = async (what, job) => {
    try {
      await job();
    } catch (e) {
      await full(false).catch(() => {});
      check(false, `${what}: ${e.message.split('\n')[0]}`);
      await shot('failed-' + what.replace(/\W+/g, '-'));
    }
  };
  const breakout = (id, team) => ({ id, layoutId: LID, name: id, team, updatedAt: 1, slots: [{ label: 'Snake', steps: [{ beat: 1, x: 40, y: 100 }] }, { label: 'Can', steps: [{ beat: 1, x: 28, y: 50 }] }] });

  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(2500);
  await db('track:breakouts:' + LID, `() => ${JSON.stringify([breakout('Fast snake'), breakout('Saved from a match', 'Seattle Uprising'), breakout('Theirs', 'Red Legion')])}`);

  await step('a zone', async () => {
    await plan();
    const before = (await db('layout:' + LID)).zones.length;
    await menu();
    await page.getByRole('button', { name: 'Add Zone' }).click();
    const draw = async () => {
      const c = await page.locator('canvas').first().boundingBox();
      const [x, y] = [c.x + c.width / 2, c.y + c.height / 2];
      await page.mouse.move(x + 50, y);
      await page.mouse.down();
      for (let i = 1; i <= 16; i++) await page.mouse.move(x + 50 * Math.cos(i * 0.38), y + 50 * Math.sin(i * 0.38));
      await page.mouse.up();
      await page.getByPlaceholder('e.g. Gateway').waitFor();
    };
    await draw();
    await page.getByPlaceholder('e.g. Gateway').fill('Gate');
    await page.mouse.click(5, page.viewportSize().height - 5);
    await page.waitForTimeout(700);
    const zones = (await db('layout:' + LID)).zones;
    check(zones.length === before + 1 && zones.at(-1).name === 'Gate', 'a tap beside the name box keeps the zone, with its name');
    await draw();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.waitForTimeout(700);
    check((await db('layout:' + LID)).zones.length === before + 1, 'Cancel still leaves it out');
  });

  await step('names', async () => {
    // A zone of its own around the middle, so this doesn't lean on the one before.
    const ring = Array.from({ length: 16 }, (_, i) => [75 + 14 * Math.cos(i * 0.39), 60 + 14 * Math.sin(i * 0.39)]).flat();
    await db('layout:' + LID, `(l) => ({ ...l, zones: [{ id: 'z', name: 'Gate', color: '#4ad7ff', points: ${JSON.stringify(ring)} }] })`);
    await plan();
    const z = (await db('layout:' + LID)).zones.at(-1);
    await page.mouse.click(...(await spotOnGlass(page, 84, 62)));
    const name = page.locator('.name-ins input').first();
    await name.waitFor();
    await name.press('End');
    await name.pressSequentially(' one');
    await page.waitForTimeout(500);
    check((await db('layout:' + LID)).zones.at(-1).name === z.name + ' one', 'a typed name is saved');
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await page.waitForTimeout(600);
    const after = (await db('layout:' + LID)).zones.at(-1);
    check(after.id === z.id && after.name === z.name, 'one Undo takes back the typing, and nothing else');
  });

  await step('a layers file', async () => {
    const LAY = 'layout:' + LID;
    const line = (points) => ({ id: 'c1', layer: 'lane', points, by: 'Coach' });
    await db(LAY, `(l) => ({ ...l, marks: [${JSON.stringify(line([10, 60, 60, 30]))}] })`);
    await plan();
    await menu();
    await page.getByRole('button', { name: /save or send/i }).click();
    await page.locator('.ss-list input[type=file]').setInputFiles({ name: 'l.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ v: 1, kind: 'dodgy-layers', marks: [line([10, 60, 90, 20])] })) });
    await page.getByText('1 line now as Coach changed it. Undo brings yours back').waitFor();
    await shot('layers');
    const on = await page.evaluate(() => {
      const t = document.querySelector('.editor > .toast').getBoundingClientRect();
      return [...document.querySelectorAll('button')].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width && b.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top;
      }).map((b) => b.textContent);
    });
    check(!on.length, `and the message is on no button ${on.join(', ')}`);
    await page.waitForTimeout(700);
    check((await db(LAY)).marks[0].points[2] === 90, 'a line the coach changed comes in, and it says so');
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await page.waitForTimeout(700);
    check((await db(LAY)).marks[0].points[2] === 60, 'and Undo brings yours back');

    // From your own other device: its newer line comes in, until you move it here.
    const mine = (x) => ({ ...line([10, 60, x, 30]), id: 'g1', by: 'Me' });
    const add = async (x, said, at = Date.now()) => {
      await menu();
      await page.getByRole('button', { name: /save or send/i }).click();
      await page.locator('.ss-list input[type=file]').setInputFiles({ name: 'l.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ v: 1, kind: 'dodgy-layers', marks: [{ ...mine(x), at }] })) });
      await page.getByText(said).waitFor();
      await page.waitForTimeout(700);
      return (await db(LAY)).marks.find((m) => m.id === 'g1').points[2];
    };
    check((await add(70, 'Added 1 line')) === 70, 'a line from your other device comes in');
    check((await add(80, 'Updated 1 line. Undo brings the old one back')) === 80, 'and so does the newer one, sent again');
    check((await add(75, '1 line here is newer, so it stays', 1)) === 80, 'and an older file doesn’t put the old one back');
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await page.waitForTimeout(700);
    check((await db(LAY)).marks.find((m) => m.id === 'g1').points[2] === 70, 'and Undo brings the old one back');
  });

  await step('a full device', async () => {
    await full(true);
    await page.locator('.name-ins input').first().waitFor({ state: 'detached' }).catch(() => {});
    await page.getByRole('button', { name: 'Redo' }).first().click();
    await page.getByText(/Not saved. This device may be out of room/).waitFor();
    check(true, 'Plan says when a change isn’t saved');
    await shot('full-plan');
    await full(false);
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await page.waitForTimeout(800);
    check((await page.getByText(/Not saved/).count()) === 0, 'and stops once there’s room and it’s saved');
    await go({ name: 'track', start: { name: 'breakout', layoutId: LID, id: 'Fast snake', back: { name: 'home' } }, title: 'Scout' });
    await page.waitForSelector('.bk-deck');
    await full(true);
    await menu();
    await page.getByRole('button', { name: /wait for/i }).click();
    await page.waitForTimeout(700);
    check(/Not saved/.test(await page.locator('.bk-said.on').innerText()), 'Breakouts says it too, not “saved”');
    await shot('full-breakout');
    await full(false);
  });

  await step('breakouts', async () => {
    // A teammate's plan, as sync.ts leaves it here.
    const l = await db('layout:' + LID);
    await db('layout:team-x1', `() => (${JSON.stringify({ ...l, id: 'team-x1', name: 'World Cup 2026: Break one', eventId: undefined })})`);
    await db('layouts:index', `(a) => [...a, { ...a.find((x) => x.id === '${LID}'), id: 'team-x1', name: 'World Cup 2026: Break one' }]`);
    await db('track:breakouts:team-x1', `() => ${JSON.stringify([{ ...breakout('Coach break'), layoutId: 'team-x1' }])}`);
    await go({ name: 'sandbox', open: { id: 'team-x1', mode: 'walk' } });
    await menu();
    await page.getByRole('button', { name: 'Breakouts', exact: true }).click();
    await shot('list');
    await page.getByRole('button', { name: 'Coach break' }).click();
    await page.waitForSelector('.bk-deck');
    await page.waitForTimeout(500);
    check((await page.locator('.title, h1').allInnerTexts()).some((t) => /Coach break/.test(t)), 'a breakout in a teammate’s plan opens from the plan');
    check((await page.locator('.bk.fixed').count()) === 1, 'only to look at');
    await shot('look');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForTimeout(400);
    check(await page.locator('.bk-guess').isVisible(), 'and it plays');
  });

  await step('a copied field', async () => {
    const copyOf = async (name, how) => {
      const had = new Set((await db('layouts:index')).map((x) => x.id));
      await go({ name: 'sandbox', open: 'shelf' });
      await page.getByRole('button', { name: 'More for ' + name, exact: true }).first().click();
      await page.getByRole('button', { name: how }).click();
      await page.waitForTimeout(1500);
      const copy = (await db('layouts:index')).find((x) => !had.has(x.id));
      const its = await db('track:breakouts:' + copy.id);
      check(its?.length === 3 && its.every((b) => b.layoutId === copy.id), `${how}: the copy has the field’s breakouts`);
      return copy.name;
    };
    await copyOf(await copyOf('World Cup 2026', 'Try on a copy'), 'Duplicate');
  });

  await step('a deleted note', async () => {
    const LAY = 'layout:' + LID;
    await db(LAY, `(l) => ({ ...l, notes: [{ id: 'n1', text: 'Soft on the snake side', at: 1 }] })`);
    await plan();
    await menu();
    await page.getByRole('button', { name: /^Notes/ }).click();
    await page.locator('.note-row').getByRole('button', { name: 'Delete' }).click();
    await page.waitForTimeout(700);
    check(!(await db(LAY)).notes.length, 'Delete takes a note out');
    await shot('deleted');
    await page.locator('.nt-undo').getByRole('button', { name: 'Undo' }).click();
    await page.waitForTimeout(700);
    check((await db(LAY)).notes[0]?.text === 'Soft on the snake side', 'and Undo brings it back');
  });
}));
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
