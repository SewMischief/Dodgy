// The totals of what scouts call out, on the built app (run after `npm run build`): node scripts/e2e/littlethings.mjs [--device="iPhone 15"]
// Three calls are added to a built-in game, then read back on Stats › Little things and on that player's page.
import { chromium, devices, serveDist } from './serve.mjs';

const device = process.argv.find((a) => a.startsWith('--device='))?.split('=')[1] ?? 'iPad Pro 11';
let failures = 0;
const check = (ok, m) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${m}`);
  if (!ok) failures++;
};
const server = await serveDist();
const browser = await chromium.launch();
const page = await (await browser.newContext({ ...devices[device], serviceWorkers: 'block' })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.setDefaultTimeout(10000);
await page.goto(server.url);
await page.waitForSelector('.app-shell');
await page.waitForTimeout(2500);
const open = async () => {
  await page.evaluate(() => localStorage.setItem('dodgy:place', JSON.stringify({ name: 'track', start: { name: 'stats' }, title: 'Stats' })));
  await page.reload();
  await page.waitForSelector('.st-bar');
};
const tab = (v) => page.locator('.st-bar select').first().selectOption(v);
await open();
await tab('little');
check(/Nothing called out/.test(await page.locator('.stats-body').textContent()), 'with nothing said, it says so and shows no zeros');

const who = await page.evaluate(
  () =>
    new Promise((done) => {
      const o = indexedDB.open('keyval-store');
      o.onsuccess = () => {
        const st = o.result.transaction('keyval', 'readwrite').objectStore('keyval');
        const keys = st.getAllKeys();
        keys.onsuccess = () => {
          const key = keys.result.find((k) => String(k).startsWith('track:match:wc26-bc-dyn'));
          const g = st.get(key);
          g.onsuccess = () => {
            const m = g.result;
            const p = m.points.find((x) => x.done);
            const player = p.lineupA.find((id) => !/unknown/.test(id));
            const x = p.sideA === 'left' ? 34.5 : 115.5;
            const e = (i, fact, more) => ({ id: 'lt' + i, kind: 'note', phase: 0, beat: 1, team: 'A', player, x, y: 18, fact, text: fact, ...more });
            p.events.push(e(1, 'top'), e(2, 'top'), e(3, 'soup', { spotUnknown: true }));
            st.put(m, key);
            const t = st.get('track:tournaments');
            t.onsuccess = () => done({ team: m.teamA, player, name: t.result.flatMap((x) => x.teams).flatMap((x) => x.players).find((x) => x.id === player).name });
          };
        };
      };
    }),
);
await open();
await tab('little');
await page.locator('.chart-card').first().waitFor();
const card = async (title) => (await page.locator('.chart-card', { hasText: title }).first().textContent().catch(() => '')) ?? '';
check((await card('Shots over the top, by player')).includes(`${who.name}2`), 'who shoots over the top, and how often');
check(/Dorito 22/.test(await card('Shots over the top, by bunker')), 'and from where: the baby Dorito is Dorito 2');
check((await card('Paint breaking in the barrel, by player')).includes(`${who.name}1`), 'soup is there, with no made-up bunker');
check((await page.locator('.chart-card', { hasText: 'barrel, by bunker' }).count()) === 0, 'a spot nobody knows gets no bunker card');
check(await page.locator('.chart-card').evaluateAll((l) => l.every((c) => c.getBoundingClientRect().right <= innerWidth)), 'no card runs off the side');
if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-page.png` });
await tab('players');
await page.locator('table.stats .link-btn', { hasText: who.name }).first().click();
const profile = (await page.locator('.profile').textContent()) ?? '';
check(/2Shots over the top/.test(profile) && /1Paint breaking in the barrel/.test(profile) && !/Ref checks/.test(profile), 'the player’s page counts theirs, and leaves out what nobody said');
const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
check(wide <= 0 && !errors.length, `it fits the width, with no errors ${errors.join(' ')}`);
if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-player.png`, fullPage: true });
await browser.close();
server.close();
process.exitCode = failures ? 1 : 0;
