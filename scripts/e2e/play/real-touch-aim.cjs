// The basics, with a real thumb on an iPhone, in both views and in real time: a thumb in the Run circle sprints off the break to a bunker, and the crosshair dragged onto an opp by
// eye hits them (Goldy, Dec 31: "if i can't shoot at what I'm aiming for, it's worthless anyway"). Nothing here knows about drop: the thumb only goes by what's on the screen.
const { launch } = require('./open.cjs');
let failures = 0;
const check = (ok, m) => {
  if (!ok) failures++;
  console.log((ok ? 'ok: ' : 'FAIL: ') + m);
};
async function device(browser, w, h, view) {
  const name = `${w} x ${h}, ${view ? 'third person' : 'your view'}`;
  const page = await browser.page({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
  // nothing needs drawing here, and without a GPU it makes the touches arrive late
  await page.addInitScript(() => {
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};
  });
  const cdp = await page.context().newCDPSession(page);
  const on = new Map();
  const touch = (type, id, x, y) => {
    if (type === 'touchEnd') on.delete(id);
    else on.set(id, { id, x, y });
    return cdp.send('Input.dispatchTouchEvent', { type: type === 'touchEnd' && on.size ? 'touchMove' : type, touchPoints: [...on.values()] });
  };
  await page.open();
  await page.evaluate(`opt.view3=${view};opt.help=0;opt.recap=false;opt.mode='match';opt.size=1;loadLayout(0);startMatch()`);

  // off the break, to the can or brick closest to your own start
  const [sx, sy, r] = await page.evaluate(`[...stickHome(),stickR]`);
  await page.until(`phase==='live'`);
  await page.evaluate(`P[1].ai.passive=true;window.goal=B.filter(b=>b.x>20&&b.x<60&&b.type!=='start').sort((a,b)=>hyp(a.x-P[0].x,a.y-P[0].y)-hyp(b.x-P[0].x,b.y-P[0].y))[0];window.fast=0;0`);
  await touch('touchStart', 1, sx, sy);
  let d = 99;
  for (let i = 0; i < 200 && d > 3.2; i++) {
    const q = await page.evaluate(`(()=>{const p=P[0];p.safe=9;fast=Math.max(fast,hyp(p.vx,p.vy));const a=Math.atan2(goal.y-p.y,goal.x-p.x)-view.yaw;return[Math.sin(a),-Math.cos(a),near(goal.p,p.x,p.y)[0],fast]})()`);
    d = q[2];
    await touch('touchMove', 1, sx + q[0] * r * 1.1, sy + q[1] * r * 1.1);
    await page.waitForTimeout(30);
  }
  await touch('touchEnd', 1);
  const fast = await page.evaluate('fast');
  check(d <= 3.2 && fast > 22, `${name}: a thumb in Run sprints off the break to a bunker, topping out at ${fast.toFixed(0)} ft a second, ending ${d.toFixed(1)} ft from it`);

  // the crosshair on an opp, by eye, then Shoot
  await page.evaluate(`toMenu();opt.mode='practice';opt.prac='still';startMatch()`);
  await page.until(`phase==='live'`);
  for (const [far, side, crouched] of [[25, -6, 0], [45, 8, 0], [70, -12, 0], [45, 5, 1], [90, 4, 0]]) {
    await page.evaluate(`(()=>{B=[];occ.fill(0);const p=P[0];Object.assign(p,{x:20,y:60,vx:0,vy:0,low:${!!crouched},prone:false});view.yaw=0;view.pitch=0;balls=[];Object.assign(P[1],{out:false,gone:false,wk:null});window.opp=()=>{const e=P[1];e.ai.passive=true;e.ai.state='still';e.ai.path=null;e.resp=0;Object.assign(e,{x:${20 + far},y:${60 + side},vx:0,vy:0,lx:0,ly:0});p.safe=9};clearInterval(window.keep);window.keep=setInterval(opp,5);opp()})()`);
    await page.waitForTimeout(900);
    let x = w * 0.62;
    let y = h * 0.45;
    let off = 99;
    await touch('touchStart', 2, x, y);
    for (let i = 0; i < 90 && off > 2; i++) {
      const q = await page.evaluate(`(()=>{const q=toScreen(px(P[1]),py(P[1]),topOf(P[1])*.72);return[q[0]-W/2,q[1]-H*crossY()]})()`);
      off = Math.hypot(...q);
      const k = Math.min(1, 9 / off) * 0.45;
      x += q[0] * k;
      y += q[1] * k;
      if (x < w * 0.5 || x > w - 20 || y < 60 || y > h - 20) {
        // out of room: lift, and start again in the middle, like anyone would
        await touch('touchEnd', 2);
        [x, y] = [w * 0.62, h * 0.45];
        await touch('touchStart', 2, x, y);
      } else await touch('touchMove', 2, x, y);
      await page.waitForTimeout(25);
    }
    await touch('touchEnd', 2);
    const b = await page.evaluate(`(()=>{const r=$('bF').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()`);
    const was = await page.evaluate('P[1].out?1:0');
    await touch('touchStart', 3, ...b);
    const before = await page.evaluate('P[0].stats.shots');
    let out = false;
    for (let i = 0; i < 70 && !out; i++) {
      await page.waitForTimeout(25);
      out = await page.evaluate('!!P[1].out');
    }
    const shots = (await page.evaluate('P[0].stats.shots')) - before;
    await touch('touchEnd', 3);
    check(!was && out, `${name}${crouched ? ', crouched' : ''}: crosshair on an opp's chest ${far} ft away (${off.toFixed(1)} px off by eye), hit after ${shots} shots`);
    await page.waitForTimeout(300);
    await page.evaluate('clearInterval(keep)');
  }
  await page.context().close();
}
(async () => {
  const browser = await launch();
  for (const [w, h] of [[844, 390], [390, 763]]) await Promise.all([0, 1].map((v) => device(browser, w, h, v)));
  await browser.close();
  console.log(failures ? `${failures} FAILED` : 'all good');
  process.exit(failures ? 1 : 0);
})();
