// The two-phone test page (src/play/online), on two pretend phones, with the very files that go online, and the real relay. Both phones have to tell the same story.
//   WORKERD=… node scripts/e2e/play/online.cjs [part of a name] [--shots=/some/folder]
// It needs root for the pretend networks (pretend-net.py). It runs three checks at a time, and draws nothing unless it takes pictures: a computer without a GPU can't keep up.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');

const root = resolve(__dirname, '../../..'), SHOTS = process.argv.find((a) => a.startsWith('--shots='))?.slice(8), ONLY = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), KEY = 'sesame', made = mkdtempSync(join(tmpdir(), 'online-'));
const IPHONE = { width: 844, height: 390 }, IPAD = { width: 1180, height: 820 };
// one way: ms, jitter, percent lost, how many in a row. Phone companies often block the direct road.
const WIFI = { relay: [12, 2, 0.1, 1], direct: [4, 3, 0.3, 1] }, DATA = { relay: [30, 5, 0.4, 2], direct: null }, BUSY = { relay: [60, 15, 2.5, 2], direct: null }, BAD = { relay: [120, 40, 7, 3], direct: null };

/** What each page writes down: who was out, every ball's places, and where you were and your friend was shown, all as seat 0 sees the field. */
const LOG = `{const M=NET.match,L=globalThis.__log={outs:[],balls:{},me:{},them:{},scores:[],stages:[],late:0},flip=(x,y,z)=>NET.link.seat?[150-x,120-y,z]:[x,y,z],turn=(x,y)=>NET.link.seat?[-x,-y]:[x,y];
 const o=netOut;netOut=(e,b)=>{if(!e.out)L.outs.push({point:M.point,seat:e.i?1-NET.link.seat:NET.link.seat,k:M.k});o(e,b)};
 const s=M.steps.bind(M);M.steps=b=>{const q=balls.find(x=>x.net===b),n=s(b);if(q&&n>=0&&M.together)(L.balls[M.point+':'+(b.mine?NET.link.seat:1-NET.link.seat)+':'+b.id+(q.b>1?'~':'')]||={})[b.done-n]=flip(q.x,q.y,q.z);return n};
 const t=tick;tick=d=>{t(d);if(L.stages.at(-1)?.[0]!==M.stage)L.stages.push([M.stage,M.k,M.point]);if(M.together){const p=P[0],f=P[1];if(!p.out)L.me[M.k]=[...flip(p.x,p.y,M.point),...turn(p.lx,p.ly),p.st];if(M.them&&!f.out)L.them[M.shown.toFixed(3)]=[...flip(f.x,f.y,M.point),...turn(f.lx,f.ly),f.st]}const c=NET.link.news?.score.join();if(c&&L.scores.at(-1)!==c)L.scores.push(c)}}`;

let slot = +(process.env.SLOT ?? 40); // set it to run this twice at once
/** Two phones on this network, each with its own browser, and the relay. */
async function two(net, { views = [IPHONE, IPAD], bots = true, draw = false, more = '', env = {} } = {}) {
  const S = slot++, pipe = { stdio: ['pipe', 'pipe', 'inherit'] }, road = spawn('python3', [join(__dirname, 'pretend-net.py'), String(S), JSON.stringify(net)], pipe);
  await new Promise((r) => road.stdout.once('data', r));
  const inside = (n) => ['ip', 'netns', 'exec', n + S], [ip, ...at] = inside('c'), files = spawn(ip, [...at, 'python3', '-m', 'http.server', '8100', '--bind', '127.0.0.1', '-d', join(made, 'page')], { stdio: 'ignore' });
  const { serve } = await import(join(root, 'relay/local.mjs')), relay = await serve({ KEY, BUILD: readFileSync(join(made, 'page/build.txt'), 'utf8'), FROM: 'http://127.0.0.1:8100', A_DAY: '600000', ...env }, { host: `10.${S}.0.3`, port: 8200, run: inside('c') });
  const url = `http://10.${S}.0.3:8200/`, browsers = [], errors = [];
  const phone = async (n, viewport) => {
    const sh = join(made, n + S + '.sh');
    writeFileSync(sh, `#!/bin/sh\nexec ${inside(n).join(' ')} /opt/pw-browsers/chromium_headless_shell "$@"\n`, { mode: 0o755 });
    const b = await chromium.launch({ executablePath: sh, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
    browsers.push(b);
    // one that hasn't been here before
    const fresh = async () => {
      const c = await b.newContext({ viewport, hasTouch: true });
      if (!draw) await c.addInitScript(() => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; });
      return { open: () => page(c, n) };
    };
    return { ...(await fresh()), fresh };
  };
  const page = async (c, n) => {
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(`${n}: ${e.message} ${(e.stack ?? '').split('\n')[1] ?? ''}`));
    p.ev = (code) => p.evaluate((s) => globalThis.__ev(s), code);
    p.says = () => p.ev(`$('msg').textContent`);
    p.until = async (code, what = code, ms = 15000) => p.waitForFunction((s) => globalThis.__ev(s), code, { polling: 30, timeout: ms }).catch(() => { throw new Error('never: ' + what); });
    p.up = async () => {
      await p.waitForFunction(() => globalThis.__ev && !document.getElementById('load') && globalThis.__ev('!!hand'), null, { polling: 50, timeout: 60000 }).catch(() => { throw new Error('it never opened'); });
      await p.ev(LOG + more + (bots ? ';opt.div=4;netBot=true;netSpawn()' : ''));
    };
    await p.goto(url + '#' + KEY, { waitUntil: 'domcontentloaded' });
    await p.up();
    return p;
  };
  const phones = await Promise.all(['a', 'b'].map((n, i) => phone(n, views[i])));
  return {
    errors, phones, url,
    tell: (m) => road.stdin.write(JSON.stringify(m) + '\n'),
    open: () => Promise.all(phones.map((p) => p.open())),
    numbers: () => relay.log(),
    async stop() {
      await Promise.all(browsers.map((b) => b.close()));
      relay.stop();
      files.kill();
      road.stdin.end();
      await new Promise((r) => road.once('exit', r));
    },
  };
}

/** Both pages' stories, side by side. It gives back what differs, which has to be nothing, and the numbers. */
async function story(a, b) {
  const [A, B] = await Promise.all([a, b].map((p) => p.ev(`({log:__log,seat:NET.link.seat,right:NET.match.looks.right,wrong:NET.match.looks.wrong,late:netLate(),freezes:NET.match.friend.freezes,road:NET.link.road(),pics:NET.pics,point:NET.match.point})`)));
  const bad = [], last = Math.min(A.point, B.point), outs = (X) => X.log.outs.filter((o) => o.point < last).map((o) => `${o.point}:${o.seat}`).sort().join(' ');
  if (outs(A) !== outs(B)) bad.push(`who was out: ${outs(A)} | ${outs(B)}`);
  const n = Math.min(A.log.scores.length, B.log.scores.length);
  if (A.log.scores.slice(0, n).join(' ') !== B.log.scores.slice(0, n).join(' ')) bad.push(`scores: ${A.log.scores.join(' ')} | ${B.log.scores.join(' ')}`);
  let same = 0, balls = 0, worst = 0, after = 0;
  for (const [k, l] of Object.entries(A.log.balls)) {
    const m = B.log.balls[k];
    if (!m) continue;
    balls++;
    for (const [d, [x, y, z]] of Object.entries(l)) if (m[d]) { const far = Math.hypot(m[d][0] - x, m[d][1] - y, m[d][2] - z); same++; if (k.endsWith('~')) after = Math.max(after, far); else worst = Math.max(worst, far); }
  }
  // Once it bounced it can't get anyone out. Off a bunker's edge, one phone can count it a step sooner, because each sees the field from its own end, and off someone it starts again from a rounded place.
  if (worst > 1e-6 || after > 2) bad.push(`a ball was in two places, ${worst.toFixed(2)} ft apart, or ${after.toFixed(2)} after a bounce`);
  const shown = [[A, B], [B, A]].map(([X, Y]) => {
    const e = [];
    for (const [k, v] of Object.entries(X.log.them)) {
      const f = Math.floor(+k), u = +k - f, p = Y.log.me[f], q = Y.log.me[f + 1];
      if (p && q && p[2] === v[2] && q[2] === v[2]) e.push(Math.hypot(...[0, 1].map((i) => p[i] + p[i + 3] + (q[i] + q[i + 3] - p[i] - p[i + 3]) * u - v[i] - v[i + 3])));
    }
    e.sort((x, y) => x - y);
    return { off95: +(e[Math.floor(e.length * 0.95)] ?? 0).toFixed(2), most: +(e.at(-1) ?? 0).toFixed(2) };
  });
  return { bad, points: last - 1, outs: outs(A), hits: [A, B].map((X) => X.right + X.wrong), wrong: [A, B].map((X) => X.wrong), late: [A.late, B.late], freezes: [A.freezes, B.freezes], road: [A.road, B.road], pics: [A.pics, B.pics], balls, same, shown };
}

const play = (net, secs, ok, o) => async () => {
  const t = await two(net, o);
  try {
    const [a, b] = await t.open();
    await a.until('NET.match.together', 'the two were never in a match');
    await wait(secs * 1000);
    const s = await story(a, b);
    return { ...s, bad: [...t.errors, ...s.bad, ...(s.points < 1 ? ['no point was played'] : []), ...ok(s)] };
  } finally {
    await t.stop();
  }
};
const smooth = (ms, freezes) => (s) => [...(Math.max(...s.late) > ms ? [`late by ${s.late} ms`] : []), ...(Math.max(...s.freezes) > freezes ? [`${s.freezes} freezes`] : [])];

// This phone's player takes a hit.
const HIT = `netTouch(P[0],{s:1,o:1,b:0,x:P[0].x,y:P[0].y,z:4,ox:115,oy:60,vx:-200,vy:0,vz:0,soft:1,net:{id:60000+NET.match.point,k:NET.match.k-20,mine:false,far:0,age:20,done:120,rand:Math.random}})`;
/** The same point is on, on each of them, and has been for a moment, so a hit counts. */
const live = async (...l) => {
  for (const t = Date.now(); Date.now() - t < 20000; await wait(50)) {
    const on = await Promise.all(l.map((p) => p.ev(`NET.match.stage==='live'&&NET.match.left<-12&&!NET.match.out.includes(true)&&NET.match.point`)));
    if (on[0] !== false && on.every((n) => n === on[0])) return;
  }
  throw new Error('never: the point began');
};
const score = (p) => p.ev('score.join()');
/** Two phones, and what to do with them. `is` notes what isn't as it should be. */
const act = (net, f, o) => async () => {
  const t = await two(net, { bots: false, ...o }), bad = [], more = {};
  const is = (got, want, what) => (typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want)) || bad.push(`${what}: ${JSON.stringify(got)}`);
  try {
    await f(t, is, more);
  } catch (e) {
    bad.push(e.message.split('\n')[0]);
  }
  bad.push(...t.errors);
  await t.stop();
  return { bad, ...more };
};

const checks = {
  'home wifi': play(WIFI, 40, smooth(150, 0)),
  'phone data, with no direct road': play(DATA, 40, smooth(165, 1)), // 123 to 156 ms and hardly ever a freeze, by itself on a quiet computer
  'a busy venue, with no direct road': play(BUSY, 40, smooth(260, 20)), // the relay's road stops for a moment at each lost packet, so friends do freeze here: 8 to 19 times in 40 seconds
  'a bad signal': play(BAD, 40, () => []),
  'a page loads again in the middle of a point': act(WIFI, async (t, is) => {
    const [a, b] = await t.open();
    await live(a, b);
    await a.ev(HIT);
    await b.until('score[0]===1', 'B got the point');
    is([await score(a), await score(b)], ['0,1', '1,0'], 'the score after one point');
    is(await a.says(), (s) => /You’re out/.test(s), 'A is told');
    is(await b.says(), (s) => /Got them/.test(s), 'B is told');
    await live(a, b);
    const seat = await a.ev('NET.link.seat');
    await a.reload({ waitUntil: 'domcontentloaded' });
    await b.until(`NET.match.stage==='alone'&&P[1].gone&&P[0].m.inf`, 'B is alone while A loads');
    is(await b.says(), (s) => /The other phone isn’t ready|Waiting for the other phone/.test(s), 'B says why');
    await a.up();
    await b.until(`NET.match.stage==='count'`, 'the count');
    await b.until('NET.match.friend.kept.length>3', 'B sees A again in the count', 2000);
    await live(a, b);
    is([await a.ev('NET.link.seat'), await score(a), await score(b)], [seat, '0,1', '1,0'], 'the seat and the score after it came back');
    await b.ev(HIT);
    await a.until('score[0]===1', 'A got the next point');
    is([await score(a), await score(b)], ['1,1', '1,1'], 'the score after two points');
  }),
  'both hit at once': act(DATA, async (t, is) => {
    const [a, b] = await t.open();
    await live(a, b);
    const point = await a.ev('NET.match.point');
    await Promise.all([a.ev(HIT), b.ev(HIT)]);
    await Promise.all([a, b].map((p) => p.until(`/Both out/.test($('msg').textContent)`, 'both are told')));
    await live(a, b);
    is([await score(a), await score(b), (await a.ev('NET.match.point')) - point], ['0,0', '0,0', 1], 'they play it again');
    is(await Promise.all([a, b].map((p) => p.ev('P.map(p=>p.out).join()'))), ['false,false', 'false,false'], 'both are back in');
  }),
  'the link opened twice on one phone, and a third phone': act(WIFI, async (t, is) => {
    const [a, b] = await t.open();
    await live(a, b);
    const a2 = await t.phones[0].open();
    await live(a2, b);
    is(await a.says(), 'Open on another pageTap here to play on this one.', 'the first page');
    const c = await (await t.phones[1].fresh()).open();
    is(await c.says(), 'Two phones are already inIt tries again by itself.', 'a third phone');
    await a.touchscreen.tap(400, 200);
    await live(a, b);
    is(await a2.says(), 'Open on another pageTap here to play on this one.', 'the second page');
    await a.close();
    await live(c, b);
    is(await c.says(), (s) => !/already/.test(s), 'the third phone is in');
  }),
  'the direct road drops, and comes back': act(WIFI, async (t, is, more) => {
    const [a, b] = await t.open();
    await live(a, b);
    for (const p of [a, b]) await p.until(`NET.link.road()==='direct'`, 'the direct road', 20000);
    await t.tell({ direct: null });
    await wait(6000);
    const s = await story(a, b);
    Object.assign(more, { late: s.late, freezes: s.freezes, shown: s.shown });
    is([s.bad, s.road], [[], ['relay', 'relay']], 'it goes on by the relay');
    is(s.freezes, (f) => Math.max(...f) <= 1, 'freezes');
    await t.tell({ direct: WIFI.direct });
    for (const p of [a, b]) await p.until(`NET.link.road()==='direct'`, 'the direct road again', 30000);
  }, { bots: true }),
  'no signal for a second, then for 9': act(WIFI, async (t, is) => {
    const [a, b] = await t.open();
    await live(a, b);
    const point = await b.ev('NET.match.point');
    await t.tell({ cut: 'a' });
    await wait(1000);
    await t.tell({ cut: '' });
    await wait(3000);
    is(await Promise.all([a, b].map((p) => p.ev('[NET.match.stage,NET.match.point,NET.link.linked].join()'))), Array(2).fill(['live', point, true].join()), 'the same point goes on after a second');
    await t.tell({ cut: 'a' });
    await b.until(`NET.match.stage==='alone'`, 'B stops waiting', 6000);
    is(await b.says(), 'The other phone’s signal droppedIt goes on when it’s back.', 'B says why');
    await a.until(`/Connecting/.test($('msg').textContent)`, 'A says why', 6000);
    is(await a.ev(`$('net').textContent`), (s) => /Connecting|sound/.test(s), 'A’s line');
    await wait(3500);
    await t.tell({ cut: '' });
    await live(a, b);
    is(await a.says(), (s) => !/Connecting/.test(s), 'A is back');
    await a.ev(HIT);
    await b.until('score[0]===1', 'the score goes on');
  }),
  'a phone locks in the middle of a point': act(DATA, async (t, is) => {
    const [a, b] = await t.open(), cdp = await a.context().newCDPSession(a);
    const lock = async (v) => {
      if (!v) await cdp.send('Page.setWebLifecycleState', { state: 'active' });
      await a.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
        document.dispatchEvent(new Event('visibilitychange'));
      }, v);
      if (v) await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
    };
    await live(a, b);
    const point = await b.ev('NET.match.point');
    await lock(true);
    await b.until(`NET.match.stage==='alone'`, 'B is told', 5000);
    is(await b.says(), 'The other phone isn’t readyIt’s loading, or it’s off the screen.', 'B says why');
    await wait(6000);
    await lock(false);
    await live(a, b);
    is(await a.ev('Math.abs(NET.match.k-NET.match.friend.kept.at(-1).k)<30'), true, 'A’s clock is right again');
    is((await b.ev('NET.match.point')) - point, 1, 'it only starts one point');
    await b.ev(HIT);
    await a.until('score[0]===1', 'the score goes on');
  }),
  'a phone that stops for a second': act(DATA, async (t, is, more) => {
    const [a, b] = await t.open();
    await live(a, b);
    for (let i = 0; i < 12; i++) {
      await [a, b][i % 2].evaluate(() => { for (const t = performance.now(); performance.now() - t < 1000; ); });
      await wait(1500);
    }
    const s = await story(a, b);
    Object.assign(more, s);
    is(s.bad, [], 'both tell the same story');
  }, { bots: true }),
  'who decides, and how your paint looks': act(DATA, async (t, is, more) => {
    const [a, b] = await t.open();
    await live(a, b);
    await a.ev('setPause(true)');
    await a.click('[data-net=decide][data-v=shooter]');
    await a.click('[data-net=look][data-v=late]');
    await b.until(`NET.link.news.set.decide==='shooter'&&NET.link.news.set.look==='late'`, 'the other phone hears it');
    await b.ev('setPause(true)');
    is(await b.evaluate(() => [...document.querySelectorAll('#card [aria-pressed=true]')].map((x) => x.textContent)), ['A bot plays this phone', 'Who shot it', 'Leaves late'], 'the other phone’s card');
    await a.click('[data-a=resume]');
    is(await a.ev(`$('card').hidden`), true, 'the card closes');
    await wait(25000);
    const s = await story(a, b);
    Object.assign(more, s);
    is(s.bad, [], 'both tell the same story');
  }, { bots: true }),
  'taps: sound, the card, and a bot': act(WIFI, async (t, is) => {
    const [a, b] = await t.open();
    await live(a, b);
    is(await a.ev(`$('net').textContent`), 'Tap here for sound', 'the line, before a touch');
    const at = async (sel) => { const r = await a.locator(sel).boundingBox(); await a.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); };
    await at('#net');
    await a.until(`ac&&ac.state==='running'`, 'the sound starts');
    is(await a.ev(`$('card').hidden`), true, 'the first tap only starts the sound');
    await a.until(`/ms late · \\d+ freezes? · (Direct|Relay) · \\d+ pictures a second/.test($('net').textContent)`, 'the line has the numbers');
    await wait(300);
    await at('#net');
    is(await a.ev(`$('card').hidden`), false, 'the next tap opens the card');
    const k = await a.ev('NET.match.k');
    await wait(500);
    is((await a.ev('NET.match.k')) - k, (n) => n > 20, 'the game goes on behind it');
    await at('[data-net=bot]');
    is(await a.ev('!!P[0].ai'), true, 'a bot plays');
    await at('[data-a=resume]');
    is(await a.ev(`$('card').hidden`), true, 'the card closes');
    await a.touchscreen.tap(30, 30);
    is(await a.ev(`$('card').hidden`), false, 'the button at the top left opens it too');
    await at('[data-net=bot]');
    is(await a.ev('!P[0].ai&&!paused'), true, 'you play again');
    // nobody has touched anything for a long time
    await a.ev(`globalThis.__said=[];NET.link.say=m=>__said.push(m.t);NET.link.news={...NET.link.news,phase:'wait',idle:true}`);
    await a.until(`/Still there/.test($('msg').textContent)`, 'it asks');
    await at('[data-a=resume]');
    is(await a.ev('__said.includes("touch")'), true, 'a tap answers');
  }),
  'a whole match, then the next one': act(WIFI, async (t, is) => {
    const [a, b] = await t.open();
    for (let i = 0; i < 11; i++) {
      await live(a, b);
      await b.ev(HIT);
      await a.until(`score[0]===${i + 1}`, `point ${i + 1}`);
    }
    await a.until(`NET.match.stage==='done'`, 'the match ends');
    is([await a.says(), await b.says()], ['You win 11 to 0The next match starts by itself.', 'You lose 0 to 11The next match starts by itself.'], 'both are told');
    await live(a, b);
    is([await score(a), await score(b)], ['0,0', '0,0'], 'the next one starts from nothing');
  }),
  'today’s limit': act(WIFI, async (t, is) => {
    const [a] = await t.open();
    is(await a.says(), (s) => /^That’s all for todayIt starts over at \d+ [AP]M\.$/.test(s), 'it says so');
    is(await a.ev('P[0].m.inf'), true, 'you can still play alone');
  }, { env: { A_DAY: '5' } }),
  'an old page': act(WIFI, async (t, is, more) => {
    const [a] = await t.open().catch(async () => t.open());
    await a.until(`/newer test/.test($('msg').textContent)`, 'it says so');
  }, { env: { BUILD: 'newer' } }),
};

/** The same files that go online, with one line more: a way in. */
async function make() {
  const { build } = await import('vite');
  await build({ configFile: join(root, 'relay/vite.config.mjs'), logLevel: 'error', build: { outDir: join(made, 'page') }, plugins: [{ name: 'way-in', transform: (code, id) => (id.endsWith('/src/play/game.js') ? code + '\nglobalThis.__ev = (s) => eval(s);\n' : undefined) }] });
}
const clean = () => rmSync(made, { recursive: true, force: true });

(async () => {
  if (require.main !== module) return;
  await make();
  const left = Object.entries(checks).filter(([n]) => n.includes(ONLY));
  await Promise.all([0, 1, 2].map(async (i) => {
    for (await wait(i * 400); left.length; ) {
      const [name, run] = left.shift(), t = Date.now(), r = await run().catch((e) => ({ bad: [e.message.split('\n')[0]] }));
      console.log(r.bad.length ? 'FAILED' : 'ok', name, `${((Date.now() - t) / 1000).toFixed(0)} s`, JSON.stringify(r));
      if (r.bad.length) process.exitCode = 1;
    }
  }));
  clean();
})();
if (require.main !== module) module.exports = { make, clean, two, story, WIFI, DATA, BUSY, BAD, wait };
