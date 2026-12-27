// Team plans on the built app (run after `npm run build`), against a stand-in for the team's app (src/plans/standIn.ts):
//   node scripts/e2e/teamplans.mjs [--device="iPhone 15"] [--shots=/some/folder]
// The real one is never contacted: every call to its address is answered here.
import { chromium, devices, serveDist } from './serve.mjs';
import { standIn } from '../../src/plans/standIn.ts';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const shots = arg('shots');
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const team = standIn();
const headers = { 'access-control-allow-origin': server.url.slice(0, -1), 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET, PUT, DELETE', 'access-control-allow-headers': 'content-type' };
const browser = await chromium.launch();
const errors = [];
const FIELD = 'worldcup-2026';

/** Someone's phone. */
async function phone(who) {
  const ctx = await browser.newContext({ ...devices[arg('device', 'iPhone 15')], serviceWorkers: 'block' });
  const p = { who, signal: true, asked: 0 };
  await ctx.route('https://logistics.sewmischief.com/**', async (r) => {
    const q = r.request();
    if (!p.signal) return r.abort();
    if (!new URL(q.url()).pathname.startsWith('/api/plans')) return r.fulfill({ contentType: 'text/html', body: '<h1>Team logistics</h1>' });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    p.asked++;
    if (p.slowList && q.url().endsWith('/api/plans')) await new Promise((ok) => setTimeout(ok, p.slowList));
    if (p.slow && q.method() === 'GET' && !q.url().endsWith('/api/plans')) await new Promise((ok) => setTimeout(ok, p.slow));
    const a = p.off ? { status: 403, body: { error: 'Team plans are for the team.' } } : team.answer(p.who, q.method(), q.url(), q.postData() ?? undefined);
    return r.fulfill({ status: a.status, json: a.body, headers });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errors.push(e.message));
  const db = (key, change) => page.evaluate(([k, c]) => new Promise((done) => {
    const o = indexedDB.open('keyval-store');
    o.onsuccess = () => {
      const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
      const g = st.get(k);
      g.onsuccess = () => {
        if (!c) return done(g.result);
        st.put({ ...g.result, ...c }, k).onsuccess = () => done(null);
      };
    };
  }), [key, change]);
  const home = async () => {
    // Closed and opened again: a reload would come back to the page it was on.
    await page.evaluate(() => sessionStorage.clear()).catch(() => {});
    await page.goto(server.url);
    await page.locator('.start-mode-field').waitFor();
  };
  const menu = async () => {
    if (!(await page.locator('.fm-sheet').count())) await page.locator('.dm-btn:visible').first().click();
    await page.locator('.fm-sheet').waitFor();
  };
  /** From Home: the field in Plan, then Team plans in its menu. */
  const plansFromField = async () => {
    await home();
    await page.locator('.start-mode-field').click();
    await page.locator('.editor .field-area').waitFor();
    await menu();
    await page.locator('.fm-act', { hasText: 'Team plans' }).click();
    await page.locator('.tp-plans').waitFor();
  };
  const shot = (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
  await home();
  return Object.assign(p, {
    page, db, home, menu, plansFromField, shot,
    red: page.locator('.dm-btn.red:visible'),
    /** The red Dodgy, then the menu's first row. */
    async getPlans() {
      await page.locator('.dm-btn.red:visible').click();
      await page.locator('.fm-sheet > .fm-news').click();
    },
  });
}
const until = async (test, ms = 10000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) if (await test()) return true;
  return false;
};
const run = (id, name, points) => ({ id, layer: 'breakout', points, name });
const goHome = async (p) => {
  await p.menu();
  await p.page.locator('.dm-bubble', { hasText: 'Home' }).click();
  await p.page.locator('.start-mode-field').waitFor();
};

// The coach draws, and sends.
const [coach, player] = await Promise.all([phone({ id: 'c', name: 'Coach', level: 'game' }), phone({ id: 'p', name: 'Player', level: 'send' })]);
await coach.page.waitForTimeout(500);
check(coach.asked === 0 && (await coach.red.count()) === 0, 'nobody signed in here yet: Home never asks for plans');
await coach.db('layout:' + FIELD, {
  marks: [run('r1', 'Snake', [4, 58, 30, 20, 55, 14]), { id: 'l1', layer: 'lane', points: [8, 60, 110, 18] }],
  notes: [{ id: 'n1', text: 'Team note', at: 1, team: true }, { id: 'n2', text: 'Private note', at: 2 }],
});
await coach.db('settings', { myName: 'Casey Coach' });
await coach.db('track:breakouts:' + FIELD, {});
await coach.page.evaluate((id) => new Promise((ok) => {
  const o = indexedDB.open('keyval-store');
  const b = (n, team) => ({ id: n, layoutId: id, name: n, team, slots: [{ label: 'One', steps: [{ beat: 1, x: 5, y: 60 }] }], updatedAt: 1 });
  o.onsuccess = () => (o.result.transaction('keyval', 'readwrite').objectStore('keyval').put([b('Ours'), b('Theirs', 'Another team')], 'track:breakouts:' + id).onsuccess = ok);
}), FIELD);
await coach.plansFromField();
check((await coach.page.locator('.tp-send-row input').inputValue()) === 'Casey’s plan', 'a first plan is named after you');
await coach.page.getByRole('button', { name: 'Make it the Game plan' }).click();
await coach.page.locator('.tp-field li.game').waitFor();
await coach.page.getByRole('button', { name: 'Send', exact: true }).click();
await coach.page.getByRole('button', { name: 'Send again' }).waitFor();
const game = [...team.plans.values()].find((x) => x.game);
check(team.plans.size === 2 && game?.layout === FIELD && game.layoutName.length > 0, 'the team has the Game plan and the coach’s own');
const sent = JSON.stringify(game.data);
check(sent.includes('Team note') && !sent.includes('Private note'), 'team notes go with it, personal notes never do');
check(sent.includes('Ours') && !sent.includes('Theirs'), 'so do our breakouts, and never the ones scouted');
check(game.data.marks.every((m) => m.by === 'Casey Coach'), 'each line says who drew it');
await coach.shot('send');
await coach.page.getByText('What to send: all but bunker names').click();
await coach.page.getByLabel('Send team notes').click();
check((await coach.page.locator('.tp-part').last().innerText()).startsWith('Bunker names') && !(await coach.page.getByLabel('Send bunker names').isChecked()), 'bunker names are last, and off to start with');
await coach.page.locator('.tp-part', { hasText: 'Breakouts' }).locator('span').click();
await coach.page.locator('.tp-pick', { hasText: 'Ours' }).click();
await coach.page.locator('.tp-pic g').nth(1).locator('text').click(); // the lane, on the picture
check(/Left out: 1 breakout, 1 shooting lane, team notes, and bunker names\./.test(await coach.page.locator('.tp-out').innerText()), 'what stays out is said before it’s sent');
await coach.page.waitForTimeout(300); // the switch slides over
await coach.shot('parts');
await coach.page.getByRole('button', { name: 'Send again' }).click();
const own = () => [...team.plans.values()].find((x) => !x.game && x.byId === 'c');
await until(() => own().version === 2);
check(!JSON.stringify(own().data).includes('Team note') && own().data.bunkers.every((b) => !b.name) && own().data.marks.map((m) => m.id).join() === 'r1' && !own().data.breakouts.length, 'what’s switched off isn’t sent, one line or a whole part, and the rest is');
check(JSON.stringify(team.plans.get(game.id).data).includes('Team note'), 'and the Game plan isn’t touched');

// The player gets them from Home, in one tap.
await player.page.evaluate(() => localStorage.setItem('team-plans', '1'));
await player.home();
await player.red.waitFor();
check(/team plans/.test(await player.red.getAttribute('aria-label')), 'new plans turn the Dodgy red, and it says so aloud');
await player.shot('home');
await player.red.click();
await player.page.locator('.fm-sheet > .fm-news').waitFor();
check(/^Update plans\s*(Game plan and Casey’s plan|Casey’s plan and Game plan)$/.test(await player.page.locator('.fm-sheet > :first-child').innerText()), 'the first thing in the menu is the update, and which plans');
await player.page.waitForTimeout(400);
await player.shot('menu');
await player.page.locator('.fm-news').click();
await player.page.getByText('You have the 2 newest plans.').waitFor();
check((await player.red.count()) === 0, 'then it’s purple again');
await player.shot('got');
const mine = JSON.stringify(await player.db('layout:' + FIELD));
await player.page.locator('.tp-field li.game .tp-open').click();
await player.page.locator('.tp-bar').waitFor();
check(/Game plan\s*Coach,/.test(await player.page.locator('.tp-bar').innerText()), 'on the field, it says whose plan it is and when it was saved');
const s = await player.db('settings');
check(s.layers?.lane && s.layers?.breakout, 'its lanes and breakouts show, though they were hidden here');
await player.page.waitForTimeout(500);
await player.shot('field');
// The Note button sits between the face and the plan's name. A note here is only ever yours: a newer plan replaces the team's.
const [noteBox, barBox] = [await player.page.locator('.nt-btn').boundingBox(), await player.page.locator('.tp-bar').boundingBox()];
check(noteBox.x + noteBox.width <= barBox.x, 'the Note button never covers whose plan it is');
await player.page.getByRole('button', { name: 'New note' }).click();
await player.page.getByLabel('Your note', { exact: true }).fill('Watch the snake');
check((await player.page.getByRole('button', { name: 'Share with team' }).count()) === 0, 'a note on a teammate’s plan is just for you');
await player.page.getByRole('button', { name: 'Done', exact: true }).click();
await player.menu();
await player.page.locator('.dm-bubble', { hasText: 'Plan' }).click();
await player.page.getByRole('button', { name: 'Draw on my own copy' }).waitFor();
check(true, 'drawing on a coach’s plan offers a copy of your own instead');
const copyId = 'layout:team-' + game.id;

// A newer one never swaps in by itself.
await player.page.locator('.tp-field li.game .tp-open').click();
await player.page.locator('.tp-bar').waitFor();
await coach.db('layout:' + FIELD, { marks: [run('r9', 'Dorito', [4, 62, 50, 106])] });
await coach.plansFromField();
await coach.page.getByRole('button', { name: 'Replace the Game plan' }).click();
await coach.page.waitForTimeout(400);
await coach.shot('replace');
const asked = await coach.page.locator('.sheet').innerText();
await coach.page.getByRole('button', { name: 'Replace it' }).click();
await until(() => team.plans.get(game.id).version === 2);
check(/its bunkers and breakouts are replaced.*Anything else it has stays/.test(asked) && team.plans.get(game.id).data.marks.some((m) => m.id === 'l1') && team.plans.get(game.id).data.notes.length === 1, 'replacing says what it replaces, and the rest stays');
await player.page.evaluate(() => window.dispatchEvent(new Event('online')));
await player.page.locator('.tp-bar.new').waitFor();
check((await player.red.count()) === 1, 'on a field, the Dodgy turns red too');
check((await player.db(copyId)).marks.length === 2, 'with a plan open, a newer one only says it’s there');
await player.shot('newer');
player.slow = 1500;
await player.page.locator('.tp-bar').click();
await player.page.getByRole('button', { name: 'Get the newer plan' }).click();
await player.page.locator('.pg-sub button').click();
await player.page.locator('.tp-bar').waitFor();
await player.page.waitForTimeout(2500);
player.slow = 0;
check((await player.db(copyId)).marks.length === 2 && (await player.page.locator('.tp-bar.new').count()) === 1, 'back on the field before it arrives: the open plan stays, and still says there’s a newer one');
await goHome(player);
await player.red.waitFor();
await player.getPlans();
await player.page.getByText('You have the newest plan.').waitFor();
check((await player.db(copyId)).marks.map((m) => m.id).sort().join() === 'l1,r9', 'one tap puts the whole newer plan there');
check((await player.db(copyId)).notes.some((n) => n.text === 'Watch the snake' && !n.team), 'and your own note on it stays');
check(JSON.stringify(await player.db('layout:' + FIELD)) === mine, 'and the player’s own layout is never touched');
await player.menu();
await player.page.locator('.dm-bubble', { hasText: 'Home' }).click();
await player.page.locator('.start-mode-field').waitFor();
await player.page.waitForTimeout(800);
check((await player.red.count()) === 0, 'with the newest, Home says nothing');

// No signal.
player.signal = false;
await player.home();
await player.page.waitForTimeout(800);
check((await player.red.count()) === 0, 'no signal is no reason to turn red');
await player.plansFromField();
await player.page.getByRole('button', { name: 'Try to update' }).waitFor();
check(/May be old\s*Last checked/.test(await player.page.locator('.tp-reach').innerText()), 'Team plans says when it last checked');
await player.shot('old');
await player.page.locator('.tp-field li.game .tp-open').click();
await player.page.locator('.tp-bar.old').waitFor();
check(true, 'the saved copy still opens, marked');
await player.plansFromField();
await player.page.getByRole('button', { name: 'Send', exact: true }).click();
await player.page.getByText('is waiting to go').waitFor();
await player.shot('waiting');
player.signal = true;
player.who = null;
await player.plansFromField();
await player.page.getByText('Sign in above, and it sends by itself.').waitFor();
check(await player.page.getByRole('button', { name: 'Sign in' }).isVisible(), 'signed out with a plan waiting: it says to sign in, with the button there');
await player.shot('signin');
player.who = { id: 'p', name: 'Player', level: 'send' };
await player.home();
check(await until(() => [...team.plans.values()].some((x) => x.byId === 'p')), 'a plan sent with no signal goes by itself once there is some, even after closing Dodgy');

// Two people change it at once.
await coach.page.locator('.tp-field li.game .tp-open').click();
await coach.page.locator('.tp-bar').waitFor();
await coach.page.waitForTimeout(800);
await coach.menu();
await coach.page.locator('.fm-act', { hasText: 'Team plans' }).click();
await coach.page.getByRole('button', { name: 'Update the Game plan' }).waitFor();
Object.assign(team.plans.get(game.id), { version: 3, by: 'Assistant', byId: 'a', save: '' });
await coach.page.getByRole('button', { name: 'Update the Game plan' }).click();
await coach.page.getByText('Assistant saved the Game plan before yours got there').waitFor();
check(team.plans.get(game.id).by === 'Assistant' && [...team.plans.values()].filter((x) => x.byId === 'c').length === 2, 'the first save stays, and the second is sent as its own plan');
await coach.shot('clash');

// Dodgy closed during its very first look.
const late = await phone({ id: 'l', name: 'Late', level: 'view' });
late.slowList = 2500;
await late.plansFromField();
await late.home();
late.slowList = 0;
await late.home();
check(await until(async () => (await late.red.count()) === 1), 'closed during its first look ever, it looks again the next time');

// Taking one down, and people who only look.
const count = team.plans.size;
await coach.page.getByRole('button', { name: 'More for Game plan' }).click();
await coach.page.getByRole('button', { name: 'Remove for the whole team' }).click();
await coach.page.getByRole('button', { name: 'Remove', exact: true }).click();
check(await until(() => team.plans.size === count - 1), 'the Game plan can be removed');
player.who = { ...player.who, level: 'view' };
await player.plansFromField();
await player.page.getByText('Removed from the team’s plans').waitFor();
check((await player.page.locator('.tp-send').count()) === 0, 'someone who only looks has no Send');
player.who = { ...player.who, level: 'send' };
player.off = true;
await player.home();
await player.plansFromField();
await player.page.getByText('Team plans are for the team.').waitFor();
check((await player.page.locator('.tp-send').count()) === 0, 'someone taken off the team has no Send');
player.off = false;
player.who = null;
await player.home();
await player.plansFromField();
await player.page.getByRole('button', { name: 'Sign in' }).click();
await player.page.locator('.tm-page iframe').waitFor();
check(true, 'signed out: it says so, and Sign in opens the team’s app');
check(!errors.length, `no errors ${errors.join('; ')}`);
await browser.close();
server.close();
process.exit(failures ? 1 : 0);
