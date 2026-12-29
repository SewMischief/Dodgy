// The default layout (Goldy, Dec 22), on the built app (run after `npm run build`):
//   node scripts/e2e/defaultlayout.mjs [--shots=/some/folder]
// Picked on a field in Fields, it's what Fields leads with and what Scout falls back on; nothing is moved. Home follows
// the event picked with Switch (Goldy, Dec 26), and its menu folds Background to one row.
import { chromium, devices, openMenuItem, serveDist } from './serve.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const server = await serveDist();
const browser = await chromium.launch();

async function run(device, tag) {
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${tag} ${m}`);
    if (!ok) failures++;
  };
  const ctx = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
  const shot = (n) => shots && page.screenshot({ path: `${shots}/${tag}-${n}.jpg`, type: 'jpeg', quality: 75 });
  const local = (k) => page.evaluate((key) => localStorage.getItem(key), k);
  /** Reads a saved record, or changes it first with the body of a function (v) => v. */
  const idb = (key, change) =>
    page.evaluate(async ([k, body]) => {
      const db = await new Promise((r) => { const q = indexedDB.open('keyval-store'); q.onsuccess = () => r(q.result); });
      const t = db.transaction('keyval', 'readwrite');
      const s = t.objectStore('keyval');
      const v = await new Promise((r) => { const g = s.get(k); g.onsuccess = () => r(g.result); });
      const out = body ? new Function('v', body)(v) : v;
      if (body) s.put(out, k);
      await new Promise((r) => { t.oncomplete = r; });
      return out;
    }, [key, change]);
  const open = async (place) => {
    if (page.url().startsWith('http'))
      await page.evaluate((p) => {
        sessionStorage.clear();
        if (p) { localStorage.setItem('dodgy:place', JSON.stringify(p)); sessionStorage.setItem('dodgy:open', '1'); } else localStorage.removeItem('dodgy:place');
      }, place);
    await page.goto(server.url);
    await page.waitForSelector(place ? '.app-page' : '.start-mode-field', { timeout: 60000 });
    await page.waitForTimeout(800);
  };
  const home = () => page.locator('.start-field').getAttribute('aria-label');

  await open();
  const auto = await home();
  const layouts = await idb('layouts:index');
  const want = layouts.find((l) => l.name.startsWith('Lonestar'));
  const before = JSON.stringify([await idb('events:index'), layouts]);

  // Home's menu, as Goldy marked it up: Show the name, then Background as a dropdown; no Default layout, no Fields.
  await page.click('.dm-btn');
  await page.waitForTimeout(400);
  const menu = await page.locator('.fm-sheet').innerText();
  check(!/Default layout|Home screen|Slide show/.test(menu), 'Home’s menu has no Default layout, and Background is folded');
  await shot('menu');
  await page.click('.dm-other');
  check(!(await page.locator('.dm-more').innerText()).includes('Fields'), 'App settings has no Fields');
  await shot('menu-settings');
  await page.click('.dm-bg');
  check((await page.locator('.dm-radio').count()) === 3 && !(await page.locator('.dm-more').count()), 'Background opens to three choices and folds App settings');
  await shot('menu-background');
  await page.locator('.dm-radio input[type=file]').setInputFiles('public/icon-192.png');
  await page.waitForSelector('.start-pic');
  check((await page.locator('.dm-bg').innerText()).includes('My picture') && !(await page.locator('.dm-radio').count()), 'a picked picture shows, and the dropdown folds');
  await page.click('.dm-bg');
  await page.locator('.dm-radio', { hasText: 'The layout' }).click();
  check(!(await page.locator('.start-pic').count()) && (await page.locator('.dm-bg').innerText()).includes('The layout'), 'The layout goes back');
  await page.locator('.dm-switch').check();
  check((await page.locator('.start-label').innerText()) === auto.replace('Plan on ', ''), 'Show the name works');
  await page.locator('.dm-switch').uncheck();

  // Every field is reached from Home's Field button; Fields leads with the default picked there.
  await page.keyboard.press('Escape');
  await page.click('.start-mode-field');
  await page.waitForSelector('.fm-plan-tools');
  await page.locator('.dm-btn:visible').last().click();
  await page.getByText('Switch').first().click();
  await page.getByRole('button', { name: 'All fields' }).click();
  await page.waitForSelector('.fh-hero');
  await page.locator('.fh-events summary').click();
  await page.locator('.sb-card', { hasText: want.name }).getByText('Make it the default').click();
  check((await page.locator('.fh-hero-text').innerText()).includes(want.name), 'Fields leads with it');
  check((await page.getByRole('button', { name: 'New field' }).count()) === 1, 'New field is still there');
  await shot('fields');
  await open();
  check((await home()) === 'Plan on ' + want.name, 'with nothing coming up, Home goes by it too');
  check(before === JSON.stringify([await idb('events:index'), await idb('layouts:index')]), 'no event or layout changed');

  // Scout: a tournament with its own layout keeps it; one without uses the default, and practice does too.
  const tours = await idb('track:tournaments');
  const tour = tours.find((t) => t.name === 'World Cup 2026');
  const breakouts = { name: 'track', start: { name: 'tour', id: tour.id, tab: 'breakouts' }, title: 'Scout' };
  const pick = page.getByLabel('Layout', { exact: true });
  if (tag === 'iPad') {
    await open(breakouts);
    check((await pick.inputValue()) === tour.layoutId, 'a tournament with a layout keeps its own');
    await idb('track:tournaments', `for (const t of v) if (t.id === '${tour.id}') delete t.layoutId; return v;`);
    await open(breakouts);
    check((await pick.locator('option').first().innerText()) === 'Default layout: ' + want.name, 'one with no event uses the default');
    check(!(await page.getByText('Pick this tournament').count()), 'and its Breakouts open');
    // The event's own tournament (that one is another division of it) goes by its event.
    await idb('track:tournaments', "for (const t of v) if (t.id === 'worldcup-2026-pro') delete t.layoutId; return v;");
    await open({ ...breakouts, start: { ...breakouts.start, id: 'worldcup-2026-pro' } });
    check((await pick.inputValue()) === 'worldcup-2026', 'one in an event takes the event’s layout, not the default');
  }
  await open({ name: 'track', start: { name: 'home' }, title: 'Scout' });
  await openMenuItem(page, 'Practice game');
  await page.waitForTimeout(1500);
  const game = JSON.parse(await local('dodgy:place')).start.id;
  check((await idb('track:match:' + game))?.layoutId === want.id, 'a practice game is on the default');

  await page.evaluate(() => localStorage.setItem('dodgy:default-layout', 'gone'));
  await open();
  check((await home()) === auto, 'a deleted default goes back to World Cup 2026’s layout');

  // Switch picks the event, and Home follows it.
  await page.click('.dm-btn');
  await page.locator('.fm-link', { hasText: 'Switch' }).click();
  await page.locator('.ev-card', { hasText: 'Lonestar' }).click();
  await page.waitForTimeout(500);
  await open();
  check((await home()).includes('Lonestar'), 'Switch changes Home’s layout');
  await page.click('.start-mode-field');
  await page.waitForSelector('.fm-plan-tools');
  check(JSON.parse(await local('dodgy:sandbox:last')).id === want.id, 'and Field opens it in Plan');

  // An event with no layout yet: Home shows whoever picks the default the "Waiting for layout" field, which opens in Build and keeps its changes. Field
  // opens Fields, never another event's layout.
  const ev = 'event:' + (await local('dodgy:currentEvent'));
  await idb(ev, 'return { ...v, layoutIds: [] };');
  await open();
  check(/No layout yet/.test(await page.locator('.start-fields').innerText()), 'a teammate isn’t shown the "Waiting for layout" field until it’s everyone’s default');
  await page.evaluate(() => localStorage.setItem('team-tournament', JSON.stringify({ can: true })));
  await open();
  const waiting = page.locator('.start-field[aria-label^="Waiting for"]');
  await waiting.waitFor();
  await page.waitForTimeout(1200);
  await shot('home-waiting');
  await waiting.click();
  await page.waitForSelector('.editor, canvas, .field-wrap');
  await page.waitForTimeout(1500);
  await shot('build-waiting');
  const last = JSON.parse(await local('dodgy:sandbox:last'));
  check(last.id === 'waiting-for-layout' && last.mode === 'make', 'the "Waiting for layout" field opens in Build');
  check(!(await page.getByText('Unlock to fix').count()), 'and it isn’t locked');
  await idb('layout:waiting-for-layout', 'return { ...v, bunkers: v.bunkers.slice(1) };');
  await open();
  check((await idb('layout:waiting-for-layout')).bunkers.length === 73, 'an update or a restart keeps what was changed on it');
  check(!(await idb(ev)).layoutIds.length, 'and it’s never the event’s own layout');
  await page.click('.start-mode-field');
  await page.waitForSelector('.fh-hero');
  check(!(await page.locator('.fm-plan-tools').count()), 'Field opens Fields, not another layout');
  await idb('layouts:index', "return v.filter((l) => l.id !== 'waiting-for-layout');");
  await idb('layout:waiting-for-layout', 'return undefined;');
  await open();
  check(/No layout yet/.test(await page.locator('.start-fields').innerText()), 'and once it’s deleted, Home just says there’s no layout yet');

  // A layout picked as Home's background before v3.6 becomes the default, once.
  await page.evaluate((id) => { localStorage.removeItem('dodgy:default-layout'); localStorage.setItem('dodgy:home-bg', JSON.stringify({ kind: 'layout', id })); }, want.id);
  await idb('settings', `for (const k in v) if (Array.isArray(v[k])) v[k] = v[k].filter((x) => x !== 'default-layout'); return v;`);
  await open();
  check((await local('dodgy:default-layout')) === want.id && !(await local('dodgy:home-bg')), 'an old background pick carries over');
  await ctx.close();
}

await Promise.all([run('iPad Pro 11', 'iPad'), run('iPhone 15', 'iPhone')]);
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : 'All good');
process.exit(failures ? 1 : 0);
