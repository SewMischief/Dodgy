// The menu opens right away, with an empty field, and the players come in after it. A match that's started before they're here waits for them.
// If they can't be downloaded, the game says so, and tells the app, which then shows its Close.
const { launch } = require('./open.cjs');
let bad = 0;
const say = (what, got, want = true) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', what, ok ? '' : JSON.stringify(got) + ' want ' + JSON.stringify(want)); };
(async () => {
  const browser = await launch(), page = await browser.page({ viewport: { width: 480, height: 270 } });
  await page.addInitScript(() => { window.said = []; addEventListener('message', (e) => window.said.push(e.data.play)); }); // on its own, the page is its own app
  const said = () => page.evaluate('globalThis.said'), reopen = async () => { await page.reload(); await page.waitForFunction(() => globalThis.__ev && !document.getElementById('load')); };
  const now = () => page.evaluate(`({phase,at:phT,moved:P.some(p=>p.x!==p.x0||p.vx),shown:figs.filter(f=>f&&f.g.visible).length})`);
  await page.open();

  let send; const slow = new Promise((r) => { send = r; });
  await page.route('**/*.glb', async (r) => { await slow; await r.continue(); });
  await reopen();
  say('the menu is up before the players are here', await page.evaluate(`[!$('menu').hidden,!!Player,!!hand]`), [true, false, false]);
  say('the app hears it’s open', await said(), ['open']);
  await page.waitForTimeout(700); say('nobody moves, and nobody shows', await now(), { phase: 'demo', at: 0, moved: false, shown: 0 });
  await page.evaluate('startMatch()'); await page.waitForTimeout(700);
  say('a match waits for them too', await now(), { phase: 'look', at: 0, moved: false, shown: 0 });
  send(); await page.until('!!hand'); await page.until('phT>0');
  say('then it starts, with everyone there', (await now()).shown > 5);
  await page.until(`phase==='live'&&!soon.length`); say('and goes live', await page.evaluate('T>0'));
  say('the app heard nothing else', await said(), ['open']);

  await page.unroute('**/*.glb'); await page.route('**/*.glb', (r) => r.abort());
  await page.reload(); await page.waitForFunction(() => globalThis.said.includes('failed'));
  say('if they can’t be downloaded, it says so', await page.evaluate(`document.getElementById('load').textContent`), 'The game didn’t load.');
  await browser.close();
  console.log(bad ? bad + ' BAD' : 'all good');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
