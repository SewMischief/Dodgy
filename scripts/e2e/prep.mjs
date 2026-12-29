// Plan B step 6 (Prep), on the built app (run after `npm run build`):
//   node scripts/e2e/prep.mjs [--device="iPhone 15"] [--shots=/some/folder]
// Each event being set up shows its "things left" card from real data; each item opens the place to fix it;
// the event's layouts list has Build, Plan, 3D walk, and Share.
import { chromium, devices, openMode, serveDist } from './serve.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices[arg('device', 'iPad Pro 11')], serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const home = async () => {
  if (page.url().startsWith('http')) await page.evaluate(() => { localStorage.removeItem('dodgy:place'); sessionStorage.clear(); });
  await page.goto(server.url);
  await page.waitForSelector('.app-shell');
  await page.waitForTimeout(1500);
  await openMode(page, 'Prep');
  await page.waitForSelector('.ev-home .ev-card');
};
await home();
await page.waitForTimeout(1500); // first-start steps

// Every event being set up gets a card, worked out from its data.
const cards = page.locator('.ev-strip .ev-card.setup');
const n = await cards.count();
const seen = {};
for (let i = 0; i < n; i++) {
  await cards.nth(i).click();
  await page.waitForTimeout(400);
  const items = await page.locator('.ev-left-item').allInnerTexts();
  const ready = await page.locator('.ev-left.ready').count();
  seen[await cards.nth(i).locator('b').innerText()] = ready ? 'ready' : items.map((t) => t.split(' · ')[0].replace('›', '').trim());
}
console.log('  ', JSON.stringify(seen));
check(n > 0 && Object.keys(seen).length === n, `each of ${n} events being set up shows what's left`);

// Breakouts item opens Plan on the main layout.
const withBreakouts = Object.entries(seen).find(([, v]) => Array.isArray(v) && v.includes('Draw our breakouts'));
if (withBreakouts) {
  await cards.filter({ hasText: withBreakouts[0] }).click();
  await page.waitForTimeout(300);
  await page.locator('.ev-left-item', { hasText: 'Draw our breakouts' }).click();
  await page.waitForTimeout(1200);
  check((await page.locator('.ev-home').count()) === 0 && (await page.locator('canvas').count()) > 0, '"Draw our breakouts" opens the layout');
  await home();
}

// A new event with nothing in it: layout, teams, and schedule are left; Add the schedule opens Rosters › Schedule.
await page.evaluate(() => {
  const id = 'e2e-prep';
  const e = { id, name: 'Test Open 2027', status: 'setup', createdAt: Date.now(), updatedAt: Date.now(), layoutIds: [], checklist: [] };
  localStorage.setItem('dodgy:currentEvent', id);
  return new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const s = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      const g = s.get('events:index');
      g.onsuccess = () => {
        s.put(e, 'event:' + id);
        if (Array.isArray(g.result)) s.put([...g.result, { id, name: e.name, status: 'setup', updatedAt: e.updatedAt, layouts: 0 }], 'events:index');
        s.transaction.oncomplete = done;
      };
    };
  });
});
await home();
const fresh = await page.locator('.ev-left-item').allInnerTexts();
check(fresh.length === 3 && /Add the layout/.test(fresh[0]) && /Add the teams/.test(fresh[1]) && /Add the schedule/.test(fresh[2]), `a new event lists the layout, teams, and schedule (${fresh.length})`);
await page.locator('.ev-left-item', { hasText: 'Add the schedule' }).click();
await page.waitForTimeout(1000);
check(await page.getByRole('button', { name: 'Add a game' }).isVisible(), 'Add the schedule opens Rosters on the Schedule view');
const tour = await page.evaluate(() => localStorage.getItem('dodgy:rosters:tour'));
check(!!tour, 'and on a tournament made for this event');

// A new event's name without a year: the note under it takes its own row, so each label stays beside its box (Dec 28).
await home();
await page.locator('.pg-add').click();
await page.getByPlaceholder('e.g. Season Opener 2027').fill('Test Open');
await page.getByText('Saved as').waitFor();
if (shots) await page.screenshot({ path: `${shots}/new-event.png` });
const beside = await page.evaluate(() => {
  const label = [...document.querySelectorAll('.form-grid .field-label')].find((l) => l.textContent === 'Place').getBoundingClientRect();
  const box = document.querySelector('[placeholder="e.g. Kissimmee, FL"]').getBoundingClientRect();
  return box.left > label.left && label.top < box.bottom && box.top < label.bottom;
});
// A real iPhone makes its own kind of date box wider than its card (Goldy, Dec 28; WebKit bug 301648). This browser doesn't, so
// this only checks that they're drawn as plain boxes.
const plain = await page.locator('.form-grid input[type=date]').evaluateAll((l) => l.length === 2 && l.every((x) => getComputedStyle(x).appearance === 'none' && getComputedStyle(x).minWidth === '0px'));
check(plain, 'and its days are plain boxes, so they stay in the card on an iPhone');
check(beside, 'on New event, Place stays beside its box while the year note shows');

// Teams first, layout later (Dec 28): Scout has no layout until the event does, never World Cup 2026's, then the event's.
const put = (key, change) => page.evaluate(([k, body]) => new Promise((done) => {
  const o = indexedDB.open('keyval-store');
  o.onsuccess = () => {
    const s = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
    const g = s.get(k);
    g.onsuccess = () => {
      const v = body ? new Function('v', body)(g.result) : g.result;
      if (body) s.put(v, k);
      s.transaction.oncomplete = () => done(v);
    };
  };
}), [key, change]);
const scout = async () => {
  await page.evaluate((id) => {
    localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'tour', id, tab: 'matches' }, title: 'Scout' }));
    sessionStorage.setItem('dodgy:open', '1');
  }, tour);
  await page.goto(server.url);
  await page.getByLabel('Layout', { exact: true }).waitFor();
  await page.waitForTimeout(500);
  return page.getByLabel('Layout', { exact: true }).evaluate((s) => s.selectedOptions[0].textContent);
};
await put('track:tournaments', `for (const t of v) if (t.id === '${tour}') t.teams = v.find((x) => x.teams.length > 3).teams.slice(0, 2); return v;`);
const before = await scout();
check(before === 'No layout picked', `Scout has no layout for an event with none yet (${before})`);
await home();
await page.locator('.ev-card', { hasText: 'Test Open 2027' }).click();
await page.locator('.ev-left-item', { hasText: 'Add the layout' }).click();
await page.getByRole('button', { name: 'More for Test Open 2027' }).click();
await page.getByRole('button', { name: 'Add a layout' }).click();
await page.getByPlaceholder('e.g. Main field').fill('Later field');
await page.getByRole('button', { name: 'Create', exact: true }).click();
await page.waitForTimeout(1200);
const after = await scout();
check(after === 'Layout: Later field', `and the event’s own once it has one (${after})`);
check((await put('track:tournaments')).find((t) => t.id === tour).teams.length === 2, 'with its teams still there');

check(errors.length === 0, `no page errors${errors.length ? ': ' + errors[0] : ''}`);
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
