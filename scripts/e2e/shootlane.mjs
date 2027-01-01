// Shoot a lane from Plan and Walk, on the built app (run after `npm run build`):
//   node scripts/e2e/shootlane.mjs [folder for screenshots] [device]
// The Shoot button on a picked lane and breakout, where you stand in 3D, and on a plan someone sent, which never changes.
// The team's real app is never contacted: src/plans/standIn.ts answers for it.
import { chromium, devices, serveDist } from './serve.mjs';
import { standIn } from '../../src/plans/standIn.ts';

const shots = process.argv[2];
let failures = 0;
const server = await serveDist();
const FIELD = 'worldcup-2026', LANE = [8, 60, 110, 18], RUN = [4, 58, 30, 20, 55, 14];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const headers = { 'access-control-allow-origin': server.url.slice(0, -1), 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET, PUT, DELETE', 'access-control-allow-headers': 'content-type' };

async function run(device) {
  const tag = device.replace(/\W+/g, '-').toLowerCase(), team = standIn();
  const check = (ok, m) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${tag}: ${m}`);
    if (!ok) failures++;
  };
  async function phone(who) {
    const ctx = await browser.newContext({ ...devices[device], serviceWorkers: 'block' });
    await ctx.route('https://logistics.sewmischief.com/**', (r) => {
      const q = r.request();
      if (!new URL(q.url()).pathname.startsWith('/api/plans')) return r.fulfill({ contentType: 'text/html', body: '<h1>Team logistics</h1>' });
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
      const a = team.answer(who, q.method(), q.url(), q.postData() ?? undefined);
      return r.fulfill({ status: a.status, json: a.body, headers });
    });
    // What the field hands Play as it opens.
    await ctx.addInitScript(() => addEventListener('message', (e) => e.data?.setup?.lane && (window.top.__lane = e.data.setup.lane)));
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', (e) => check(false, 'page error: ' + e.message));
    const db = (key, change) => page.evaluate(([k, c]) => new Promise((done) => {
      indexedDB.open('keyval-store').onsuccess = (o) => {
        const st = o.target.result.transaction('keyval', 'readwrite').objectStore('keyval');
        st.get(k).onsuccess = (g) => (c ? (st.put({ ...g.target.result, ...c }, k).onsuccess = () => done(null)) : done(g.target.result));
      };
    }), [key, change]);
    const home = async () => {
      await page.evaluate(() => sessionStorage.clear()).catch(() => {});
      await page.goto(server.url);
      await page.locator('.start-mode-field').waitFor();
    };
    const menu = async () => {
      if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
      await page.locator('.fm-sheet').waitFor();
    };
    const tab = async (t) => (await menu(), await page.locator('.dm-bubble', { hasText: t }).click(), await page.waitForTimeout(1500));
    const view = async (t) => {
      const b = page.locator('button:visible', { hasText: new RegExp(`^\\W*${t}\\W*$`) }).first();
      if (await b.count()) await b.click(), await page.waitForTimeout(2500);
    };
    const plans = async () => {
      await home();
      await page.locator('.start-mode-field').click();
      await page.locator('.editor .field-area').waitFor();
      await menu();
      await page.locator('.fm-act', { hasText: 'Team plans' }).click();
      await page.locator('.tp-plans').waitFor();
    };
    /** Taps a spot of the field in 2D. */
    const tapAt = async (x, y) => {
      const p = await page.evaluate(([x, y]) => {
        const st = window.Konva.stages[0], g = st.find('Group').find((n) => n.scaleX() > 1.7), c = st.container().getBoundingClientRect(), p = g.getAbsoluteTransform().point({ x, y });
        return [c.left + p.x, c.top + p.y];
      }, [x, y]);
      await page.touchscreen.tap(...p);
      await page.waitForTimeout(600);
    };
    const snap = async (n) => shots && (await page.waitForTimeout(500), await page.screenshot({ path: `${shots}/${tag}-${n}.png` }));
    /** Taps a Shoot button, and gives what Play was handed. */
    const shoot = async (b) => {
      await page.evaluate(() => (window.__lane = null));
      await b.click();
      await page.waitForFunction(() => window.__lane, null, { timeout: 30000 });
      return page.evaluate(() => window.__lane);
    };
    await home();
    return { page, db, home, tab, view, plans, tapAt, snap, shoot, button: page.locator('.mark-shoot') };
  }
  const near = (a, x, y) => a && Math.hypot(a.x - x, a.y - y) < 1.5;

  const coach = await phone({ id: 'c', name: 'Coach', level: 'game' });
  await coach.db('layout:' + FIELD, { marks: [{ id: 'r1', layer: 'breakout', points: RUN, name: 'Snake' }, { id: 'l1', layer: 'lane', points: LANE }] });
  await coach.db('settings', { myName: 'Casey Coach', layers: { lane: true, breakout: true, bounce: true } });
  await coach.home();
  await coach.page.locator('.start-mode-field').click();
  await coach.page.locator('.editor .field-area').waitFor();
  await coach.tab('Plan');
  await coach.view('2D');
  await coach.tapAt(LANE[2], LANE[3]);
  check(await coach.button.isVisible(), 'Plan: a picked lane has Shoot');
  await coach.snap('plan-2d-lane');
  await coach.view('3D');
  check(await coach.button.isVisible(), 'Plan 3D: so does its card there');
  await coach.snap('plan-3d-lane');
  let at = await coach.shoot(coach.button);
  check(near(at, LANE[0], LANE[1]) && at.save && at.opps?.length > 0, 'it opens Play as the lane’s shooter, and a shot can be saved: ' + JSON.stringify(at));
  await coach.home();
  await coach.page.locator('.start-mode-field').click();
  await coach.page.locator('.editor .field-area').waitFor();
  await coach.tab('Plan');
  await coach.view('3D');
  const chip = coach.page.getByRole('button', { name: 'Shoot', exact: true });
  check(await chip.first().isVisible(), 'Plan 3D has Shoot beside Lane and Bounce');
  await coach.snap('plan-3d');
  at = await coach.shoot(chip.first());
  check(at.save && Number.isFinite(at.look), 'it opens Play where you stand: ' + JSON.stringify(at));

  // Sent to the team, and opened by a player.
  await coach.plans();
  await coach.page.getByRole('button', { name: 'Make it the Game plan' }).click();
  await coach.page.locator('.tp-field li.game').waitFor();
  const player = await phone({ id: 'p', name: 'Player', level: 'send' });
  await player.page.evaluate(() => localStorage.setItem('team-plans', '1'));
  await player.home();
  await player.page.locator('.dm-btn.red:visible').click();
  await player.page.locator('.fm-sheet > .fm-news').click();
  await player.page.locator('.tp-field li.game .tp-open').click();
  await player.page.locator('.tp-bar').waitFor();
  await player.page.waitForTimeout(1500);
  const copy = 'layout:team-' + [...team.plans.values()].find((x) => x.game).id, before = JSON.stringify(await player.db(copy)), own = JSON.stringify(await player.db('layout:' + FIELD));
  await player.snap('sent-2d');
  await player.tapAt(LANE[2], LANE[3]);
  check(await player.button.isVisible(), 'a sent plan: a tapped lane has Shoot');
  check(!(await player.page.locator('.mark-card').getByRole('button', { name: /Delete|Set|New/ }).count()) && !(await player.page.locator('.mark-card input').count()), 'and nothing that changes it');
  await player.snap('sent-2d-lane');
  await player.tapAt(RUN[4], RUN[5]);
  check(await player.button.isVisible(), 'so has a tapped breakout');
  await player.snap('sent-2d-breakout');
  await player.tapAt(LANE[2], LANE[3]);
  await player.view('3D');
  await player.snap('sent-3d');
  at = await player.shoot(player.button);
  check(near(at, LANE[0], LANE[1]) && !at.save, 'Shoot opens that lane, with no Save: ' + JSON.stringify(at));
  await player.page.waitForTimeout(1500);

  // Walk: nothing more on the field, and Shoot in its Options.
  await coach.home();
  await coach.page.locator('.start-mode-field').click();
  await coach.page.locator('.editor .field-area').waitFor();
  await coach.tab('Walk');
  await coach.view('3D');
  check((await chip.count()) === 0, 'Walk: no new button on the field');
  await coach.snap('walk-3d');
  await coach.page.locator('.dm-btn:visible').first().click();
  await coach.page.getByText('Options', { exact: true }).click();
  await coach.page.waitForTimeout(700);
  await chip.first().scrollIntoViewIfNeeded();
  await coach.snap('walk-options');
  at = await coach.shoot(chip.first());
  check(Number.isFinite(at.look), 'Walk: Shoot is in Options');
  check(JSON.stringify(await player.db(copy)) === before && JSON.stringify(await player.db('layout:' + FIELD)) === own, 'and neither the plan nor your own field changed');
}
const only = process.argv[3];
await Promise.all((only ? [only] : ['iPad Pro 11 landscape', 'iPhone 14', 'iPhone 14 landscape']).map((d) => run(d).catch((e) => (failures++, console.log('FAIL: ' + d + ': ' + e.message)))));
await browser.close();
server.close();
console.log(failures ? `${failures} FAILED` : 'All passed');
process.exit(failures ? 1 : 0);
