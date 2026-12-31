// The Controls card (Goldy, Dec 29): move, remove, and put back Play's buttons. On an iPhone and an iPad, upright and sideways: drags
// every button all over, and checks that nothing overlaps or leaves the screen, that it's kept, that turning the device keeps each way's
// own places, that the point waits, and that moved buttons and a moved Run stick still work.
//   node scripts/e2e/play/controls-card.cjs [--shots=/some/folder]
const { launch } = require('./open.cjs');
const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const check = (ok, m) => {
  if (!ok) failures++;
  console.log((ok ? 'ok: ' : 'FAIL: ') + m);
};
// How deep the worst overlap is, and anything off the screen, with the buttons as they are in the game
const LOOK = `(()=>{const on=Object.keys(BTN).map(id=>[id,btnSpot(id)]).filter(q=>q[1]),all=[...on,...btnFixed().map((s,i)=>['fixed'+i,s]),...leanSpots().map((s,i)=>['Lean'+i,s])],bad=[];
  const near=(a,b)=>{const c=(p,q)=>Math.max(q.x-q.w/2,Math.min(q.x+q.w/2,p.x)),d=(p,q)=>Math.max(q.y-q.h/2,Math.min(q.y+q.h/2,p.y));if(a.round&&b.round)return hyp(a.x-b.x,a.y-b.y)-(a.w+b.w)/2;if(!a.round&&!b.round)return Math.max(Math.abs(a.x-b.x)-(a.w+b.w)/2,Math.abs(a.y-b.y)-(a.h+b.h)/2);const[p,q]=a.round?[a,b]:[b,a];return hyp(p.x-c(p,q),p.y-d(p,q))-p.w/2};
  all.forEach(([i,a],n)=>{if(a.x-a.w/2<-1||a.y-a.h/2<-1||a.x+a.w/2>W+1||a.y+a.h/2>H+1)bad.push(i+' off the screen');for(const[j,b]of all.slice(n+1))if(!(i==='run'&&j.startsWith('Lean'))&&!(j==='run'&&i.startsWith('Lean'))&&!(i.startsWith('Lean')&&j.startsWith('Lean'))&&!(i.startsWith('fixed')&&j.startsWith('fixed'))&&near(a,b)<-1.5)bad.push(i+' on '+j+' '+Math.round(near(a,b)))});return bad})()`;
const PLACES = `Object.fromEntries(Object.keys(BTN).map(id=>[id,btnSpot(id)]).filter(q=>q[1]).map(([i,s])=>[i,[Math.round(s.x),Math.round(s.y)]]))`;

async function device(browser, a, b) {
  const name = `${a} x ${b}`;
  const page = await browser.page({ viewport: { width: a, height: b }, hasTouch: true });
  await page.addInitScript((draw) => {
    if (!draw) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};
    const raf = requestAnimationFrame;
    let k = 0;
    window.requestAnimationFrame = (f) => (k++ < 1 ? raf(f) : 0);
  }, !!shots);
  const start = `opt.recap=false;opt.size=1;startMatch();while(phase!=='live')tick(1/60);P[0].safe=99`;
  const drag = async (sel, x, y) => {
    const q = await page.locator(sel).boundingBox();
    await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 3 });
    await page.mouse.up();
  };
  const shot = async (n) => {
    if (!shots) return;
    await page.evaluate('draw(1/60,1);draw(1/60,1)');
    await page.screenshot({ path: `${shots}/${n}-${a}x${b}.png` });
  };
  await page.open();
  await page.evaluate('noLock=true'); // these clicks stand in for a thumb. A real mouse gets captured, and has real-keys.cjs
  await page.evaluate(start);
  const before = await page.evaluate(PLACES);
  const clock = await page.evaluate('clock');

  // From Pause, Settings
  const open = async () => {
    await page.click('#pause');
    await page.click('#nav [data-a=settings]');
    await page.click('#card [data-a=buttons]');
  };
  const shut = async () => {
    await page.click('#cc .done button:last-child');
    await page.click('#card [data-a=viewok]');
    await page.click('#card [data-a=resume]');
  };
  await open();
  check(await page.evaluate(`paused&&!$('ctl').hidden&&!$('hud').hidden&&$('card').hidden`), `${name}: opens from Pause's Settings, over the paused game`);
  const wide = await page.evaluate(`(()=>{const r=$('cc').getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=W&&r.bottom<=H})()`);
  check(wide, `${name}: the card fits`);
  await shot('open');

  // Put every button on, then drag each one onto the worst spots
  for (;;) {
    const put = page.locator('#tray button').first();
    if (!(await put.count())) break;
    await put.click();
  }
  check((await page.evaluate(`Object.keys(BTN).filter(i=>!btnSpot(i)).length`)) === 0, `${name}: every button can be put back`);
  check(!(await page.evaluate(LOOK)).length, `${name}: with all of them on, nothing touches: ${await page.evaluate(LOOK)}`);
  const worst = [];
  const ids = await page.evaluate('Object.keys(BTN)');
  for (const [x, y] of [[4, 4], [a - 3, b - 3], [a / 2, b - 5], [a / 2, 10], [a - 5, b / 3]])
    for (const id of ids) {
      await page.evaluate(`$('cc').style.pointerEvents='none'`);
      await drag(`.ring[data-b=${id}]`, x, y);
      const bad = await page.evaluate(LOOK);
      if (bad.length) worst.push(`${id} to ${Math.round(x)},${Math.round(y)}: ${bad}`);
    }
  check(!worst.length, `${name}: dragging all ${ids.length} into every corner and each other, nothing overlaps. ${worst.slice(0, 4).join(' | ')}`);
  await page.evaluate(`$('cc').style.pointerEvents=''`);

  // Reset, then one place of our own
  await page.click('#cc [data-c=reset]');
  check(JSON.stringify(await page.evaluate(PLACES)) === JSON.stringify(before), `${name}: Reset puts them back where they started`);
  await drag('.ring[data-b=bF]', a * 0.3, b * 0.45);
  await drag('.ring[data-b=run]', a * 0.75, b * 0.72);
  await page.click('.rm[data-rm=bZ]');
  await page.click('.rm[data-rm=mini]');
  await shot('moved');
  const mine = await page.evaluate(PLACES);
  check(!mine.bZ && !mine.mini && mine.run[0] > a / 2 && mine.bF[0] < a / 2, `${name}: moved Shoot and Run, removed Zoom and the minimap`);
  await shut();
  check((await page.evaluate('clock')) === clock && !(await page.evaluate('paused')), `${name}: the point waited, and goes on`);
  check(JSON.stringify(await page.evaluate(PLACES)) === JSON.stringify(mine), `${name}: the game shows them where they were left`);

  // They work where they are now
  await page.mouse.move(...mine.bF);
  await page.mouse.down();
  check(await page.evaluate('firing()'), `${name}: the moved Shoot shoots`);
  await page.mouse.up();
  await page.mouse.move(...mine.run);
  await page.mouse.down();
  await page.mouse.move(mine.run[0], mine.run[1] - 40, { steps: 5 });
  check(await page.evaluate(`!!S.m&&(()=>{const x=P[0].x;for(let i=0;i<30;i++)tick(1/60);return hyp(P[0].vx,P[0].vy)>3})()`), `${name}: the moved Run stick runs`);
  await page.mouse.up();

  // Turned on its side and back
  await page.setViewportSize({ width: b, height: a });
  await page.evaluate('resize()');
  check(!(await page.evaluate(LOOK)).length, `${name}: turned, nothing overlaps: ${await page.evaluate(LOOK)}`);
  check(await page.evaluate(`!btnSpot('bZ')&&(stickHome()[0]<W/2)`), `${name}: turned, it has its own places, and Zoom is still gone`);
  await page.setViewportSize({ width: a, height: b });
  await page.evaluate('resize()');
  check(JSON.stringify(await page.evaluate(PLACES)) === JSON.stringify(mine), `${name}: turned back, they're where they were`);

  // Kept after closing Play, and the other hand gets the mirror image
  await page.open();
  await page.evaluate('noLock=true'); // these clicks stand in for a thumb. A real mouse gets captured, and has real-keys.cjs
  await page.evaluate(start);
  check(JSON.stringify(await page.evaluate(PLACES)) === JSON.stringify(mine), `${name}: kept after closing Play`);
  await page.evaluate('opt.swap=true;menu()');
  check(Math.abs((await page.evaluate(PLACES)).run[0] - (a - mine.run[0])) <= 2 && !(await page.evaluate(LOOK)).length, `${name}: Swap thumbs mirrors them`);
  await page.evaluate('opt.swap=false;menu()');

  // Removing one leaves the others following the settings: Post Up comes back when Shoot or leaning stops doing its job
  await page.evaluate('BT=noChanges(false);opt.all=false;opt.snap=opt.sideLean=true;menu();setPause(true);setCard();openCtl()');
  await page.evaluate(`$('cc').style.pointerEvents='none'`); // on the smallest iPhone the card starts over some buttons
  await page.click('.rm[data-rm=bZ]');
  const peek = [];
  for (const [snap, lean] of [[true, true], [false, true], [true, false], [true, true]]) peek.push(await page.evaluate(`(opt.snap=${snap},opt.sideLean=${lean},menu(),!!btnSpot('bP')&&!btnSpot('bZ')&&!btnSpot('bL'))`));
  check(peek.join() === 'false,true,true,false', `${name}: with Zoom removed, Post Up still comes and goes with the settings: ${peek}`);
  await page.evaluate('opt.snap=false;menu();ctlUI()');
  await page.click('.rm[data-rm=bP]');
  check(!(await page.evaluate(`!!btnSpot('bP')`)), `${name}: and stays gone once you remove it yourself`);
  await page.evaluate('BT=noChanges(false);opt.all=DEF.all;opt.snap=true;closeCtl();setPause(false)');
  await page.evaluate(`$('cc').style.pointerEvents=''`);

  // From Play's own menu, and Escape
  await page.evaluate('toMenu()');
  await page.evaluate(`$('togs').closest('details').open=true`);
  await page.click('#togs [data-a=buttons]');
  check(await page.evaluate(`!$('ctl').hidden&&$('menu').hidden`), `${name}: opens from Play's menu too`);
  await page.click('#cc [data-c=reset]');
  await page.keyboard.press('Escape');
  check(await page.evaluate(`$('ctl').hidden&&!$('menu').hidden&&$('hud').hidden`), `${name}: and goes back to it`);
  await page.context().close();
}

(async () => {
  const browser = await launch();
  await Promise.all([[390, 763], [763, 390], [568, 320], [1133, 744]].map(([a, b]) => device(browser, a, b)));
  console.log(failures ? `${failures} problems` : 'PASS');
  await browser.close();
  process.exitCode = failures ? 1 : 0;
})();
