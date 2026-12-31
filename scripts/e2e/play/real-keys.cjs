// Mouse and keyboard in Play (Goldy, Dec 30: "Typical fps controls, with controls menu to switch"), with a real mouse and real keys, so the
// browser's own mouse capture is what's tested.  node scripts/e2e/play/real-keys.cjs [--shots=/some/folder]
const { join } = require('node:path');
const { launch } = require('./open.cjs');
const shots = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
let bad = 0;
const check = (ok, what, got) => (ok || bad++, console.log(ok ? 'ok  ' : 'FAIL', what, ok || got === undefined ? '' : JSON.stringify(got)));

(async () => {
  const browser = await launch();
  const page = await browser.page({ viewport: { width: 1280, height: 720 } });
  // Only pictures need anything drawn, and drawing is slow on a computer without a GPU.
  if (!shots)
    await page.addInitScript(() => {
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};
    });
  const ev = (s) => page.evaluate(s);
  const shot = async (n) => shots && (await page.screenshot({ path: join(shots, n + '.jpg'), type: 'jpeg', quality: 85 }));
  const until = async (what, s) => check(await page.until(s).then(() => true, () => false), what);
  const { keyboard: K, mouse: M } = page;
  const wait = (ms) => page.waitForTimeout(ms);
  // out in the open, with nobody shooting back
  const alone = `for(const p of P)p.safe=1e9;for(const p of P)if(p.i){p.x=145;p.y=5;p.ai&&(p.ai.rate=0)}`;
  const put = (x = 30) => ev(`{const p=P[0];B.length=0;occ.fill(0);p.x=${x};p.y=60;p.vx=p.vy=0;p.low=p.prone=p.auto=false;p.slide=p.dive=p.glide=p.slid=p.cut=0;p.stay=true;p.st=p.rest=0;p.hop=200;S.peek=S.zoom=false;view.yaw=view.pitch=0;${alone}}`);

  await page.open();
  await ev(`opt.size=1;opt.mode='practice';opt.recap=false;opt.map=true;menu()`);
  await page.click('#play');
  await until('Play takes the mouse', 'locked()');
  await K.press('4');
  check((await ev(`opt[boxKey()]`)) === 3, '4 picks spot 4 on the start box');
  await K.down('w'); // held through the countdown
  await until('the point starts', `phase==='live'`);
  await wait(500);
  check(await ev(`P[0].vx>8`), 'W held in the countdown runs at Go', await ev('P[0].vx'));
  await K.up('w');
  await put();
  await shot('playing');
  check(await ev(`getComputedStyle($('bF')).visibility==='hidden'&&getComputedStyle($('bR')).visibility==='visible'`), 'the thumb buttons are away, and your paint count stays');

  // aiming
  const aim = () => ev('[view.yaw,view.pitch]');
  await M.move(600, 300);
  let a = await aim();
  await M.move(700, 250);
  let b = await aim();
  check(Math.abs(b[0] - a[0] - 0.22) < 0.01 && Math.abs(b[1] - a[1] - 0.11) < 0.01, 'the mouse aims, right and up', [a, b]);
  const slow = await (async () => { a = await aim(); for (let i = 1; i <= 20; i++) { await M.move(700 + i * 5, 250); } return (await aim())[0] - a[0]; })();
  check(Math.abs(slow - 0.22) < 0.01, 'the same distance turns the same amount, fast or slow', slow);

  // shooting
  for (const button of ['left', 'right']) {
    await put();
    await M.down({ button });
    await wait(500);
    const n = await ev('P[0].hop');
    await M.up({ button });
    await wait(150);
    const m = await ev('P[0].hop');
    await wait(400);
    check(n < 199 && (await ev('P[0].hop')) === m, `${button} click shoots while it’s down, and stops`, [n, m]);
  }
  await M.down({ button: 'left' }); await M.down({ button: 'right' }); await M.up({ button: 'left' });
  check(await ev('firing()'), 'let go of one button, and the other still shoots');
  await M.up({ button: 'right' });
  check(!(await ev('firing()')), 'both up stops it');
  await ev('opt.rmb=1');
  await M.down({ button: 'right' });
  check(await ev('S.zoom&&!firing()'), 'set to Zoom, right click zooms and doesn’t shoot');
  await M.up({ button: 'right' });
  check(!(await ev('S.zoom')), 'and lets go');
  await ev('opt.rmb=0');

  // running
  for (const [k, v] of [['w', 'vx'], ['s', '-vx'], ['d', 'vy'], ['a', '-vy'], ['ArrowUp', 'vx']]) {
    await put(60);
    await K.down(k);
    await wait(500);
    const p = await ev('({vx:P[0].vx,vy:P[0].vy})'), got = v[0] === '-' ? -p[v.slice(1)] : p[v];
    check(got > 6, k + ' runs', p);
    await K.up(k);
  }
  // leaning
  for (const [k, s] of [['q', -1], ['e', 1]]) {
    await put();
    await wait(200);
    await K.down(k);
    await wait(600);
    const o = await ev('[P[0].ly,P[0].hd]');
    if (k === 'e') await shot('leaning');
    await K.up(k);
    await wait(700);
    const q = await ev('[P[0].ly,P[0].hd]');
    check(o[0] * s > 0.8 && o[1] === s, k + ' leans that way, in that hand', o);
    check(Math.abs(q[0]) < 0.2 && q[1] === s, 'letting go comes back in, same hand', q);
  }
  await K.down('q'); await K.down('e');
  check((await ev('keyLean()')) === 1, 'both held: the last one wins');
  await K.up('e');
  check((await ev('keyLean()')) === -1, 'and letting it go goes back to the first');
  await K.up('q');
  // crouch, slide, dive, reload, zoom, post up
  await put();
  await K.press('c'); await wait(150);
  check(await ev('P[0].low&&P[0].slide<=0'), 'C crouches when you’re still');
  await K.press('c'); await wait(150);
  check(!(await ev('P[0].low')), 'C again stands');
  await K.down('w'); await page.until('P[0].vx>20'); await K.press('c'); await wait(120);
  check(await ev('P[0].slide>0&&P[0].vx>10'), 'C on the run slides', await ev('[P[0].slide,P[0].vx]'));
  await K.press('c'); await wait(500);
  check(await ev('P[0].slide<=0&&P[0].low'), 'C in a slide cuts it to a crouch');
  await K.up('w');
  await put(); await K.down('w'); await K.down('Shift'); await wait(900); await K.press('c'); await wait(120);
  check(await ev('P[0].slide<=0&&P[0].low'), 'going slow, C crouches', await ev('[P[0].slide,P[0].vx]'));
  await K.up('Shift'); await K.up('w');
  await put(); await K.down('w'); await page.until('P[0].vx>20'); await K.press('Space'); await wait(120);
  check(await ev('P[0].dive>0||P[0].glide>0'), 'Space on the run dives');
  await K.up('w'); await wait(900);
  await put(); await K.press('Space'); await wait(900);
  check(await ev('P[0].prone&&P[0].x>34&&P[0].x<44'), 'Space standing still dives ahead', await ev('P[0].x'));
  await put(); await K.down('d'); await K.press('Space'); await wait(100); await K.up('d'); await wait(900);
  check(await ev('P[0].prone&&P[0].y>64&&P[0].y<73'), 'Space with D dives right', await ev('P[0].y'));
  await put(); await K.press('c'); await wait(150); await K.press('Space'); await wait(600);
  check(await ev('P[0].prone&&Math.abs(P[0].x-30)<.5'), 'Space in a crouch lies down', await ev('P[0].x'));
  await put(); await K.down('d'); await K.press('c'); await wait(100);
  check(await ev("P[0].slide>0||P[0].lead?.k==='slide'"), 'C with D slides right from a standstill'); await K.up('d'); await wait(1200);
  await put(); await ev('P[0].hop=20'); await K.press('r'); await wait(100);
  check(await ev('P[0].rl>0'), 'R reloads');
  await K.press('f'); check(await ev('S.zoom'), 'F zooms'); await K.press('f'); check(!(await ev('S.zoom')), 'F again stops');
  await K.press('v'); check(await ev('S.peek'), 'V is Post Up'); await K.press('v');

  // pausing: a script can't press the browser's own Esc, so it lets go of the mouse the way Esc does
  await K.down('w');
  await ev('document.exitPointerLock()');
  await until('losing the mouse pauses', `paused&&!locked()&&!$('card').hidden`);
  await K.up('w');
  await wait(400);
  await K.press('Escape');
  check(!(await ev('paused')) && !(await ev('S.keys.w')), 'Esc goes back in, and no key is stuck');
  await wait(100);
  await shot('click-to-aim');
  const hop = await ev('P[0].rl=0,P[0].hop');
  await M.click(300, 500);
  await until('a click on the field takes the mouse again', 'locked()');
  check((await ev('P[0].hop')) === hop, 'and that click isn’t a shot');

  // the controls menu
  await ev('setPause(true)');
  await until('any pause gives the mouse back', '!locked()');
  await page.click('#nav [data-a=settings]');
  await shot('settings');
  await page.click('#card [data-a=keys]');
  await shot('controls-menu');
  await page.click('[data-key=c]');
  await shot('controls-press');
  await K.press('Control');
  check(await ev(`waiting==='c'`), 'Ctrl can’t be picked');
  await K.press('Escape');
  check(await ev(`waiting===''&&codeOf('c')==='KeyC'&&paused`), 'Esc keeps the old key');
  await page.click('[data-key=c]'); await K.press('Space');
  check(await ev(`codeOf('c')==='Space'&&codeOf('dive')==='KeyC'`), 'a key in use trades places', await ev('opt.keys'));
  await page.click('[data-key=zoom]'); await K.press('z');
  await page.click('#card [data-k=rmb][data-v="1"]');
  await ev(`{const r=$('ms');r.value=2;r.dispatchEvent(new Event('input',{bubbles:true}))}`);
  check(await ev(`JSON.parse(localStorage['dodgy:fps:settings']).ms===2&&opt.rmb===1`), 'mouse speed and right click are saved');
  await page.click('#card .back button');
  check(await ev(`!!$('cardIn').querySelector('[data-a=keys]')`), 'Back goes to Settings');
  await page.click('#card .back button');
  await wait(1300);
  await page.click('#card [data-a=resume]');
  await until('Keep playing takes the mouse', 'locked()');
  await put(); await K.press('Space'); await wait(150);
  check(await ev('P[0].low&&!P[0].prone'), 'the new key works');
  await page.open();
  check(await ev(`codeOf('zoom')==='KeyZ'&&opt.ms===2`), 'it’s kept for next time');
  await page.click('summary:text-is("Settings")');
  await page.click('#menu [data-a=keys]');
  await page.click('#card [data-a=keysreset]');
  check(await ev(`codeOf('zoom')==='KeyF'&&opt.ms===1&&opt.rmb===0`), 'Reset puts it all back');
  await page.click('#card .back button');
  check(await ev(`$('card').hidden&&!$('menu').hidden`), 'from the start menu, Back goes there');
  await page.context().close();

  // the way the app shows it, in a frame
  const app = await browser.page({ viewport: { width: 1280, height: 720 } });
  const { frame, ev: inApp } = await app.openInApp((s) => s);
  await frame.click('#play');
  check(await frame.waitForFunction(() => globalThis.__ev('locked()'), null, { timeout: 5000 }).then(() => true, () => false), 'inside the app, Play takes the mouse too');
  await app.keyboard.down('w');
  check(await inApp('S.keys.w'), 'and the keys work there');
  await app.context().close();

  // a phone has none of it
  const phone = await browser.page({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  await phone.open();
  check(!(await phone.evaluate(`!!document.querySelector('[data-a=keys]')`)), 'an iPhone doesn’t show the mouse menu');
  await phone.tap('#play');
  await phone.waitForTimeout(300);
  check(!(await phone.evaluate('locked()||byMouse')), 'and a tap never takes a mouse');
  await browser.close();
  console.log(bad ? bad + ' failed' : 'all good');
  process.exit(bad ? 1 : 0);
})();
