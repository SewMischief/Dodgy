// Setting Play's camera with your fingers (Goldy, Dec 29), with real touches on an iPhone and an iPad, upright and sideways:
// one finger for height and swing, a pinch for distance and width, and nothing in the paused game hears any of it.
//   node scripts/e2e/play/camera-by-finger.cjs [--shots=/some/folder]
const { launch } = require('./open.cjs');
const shots = process.argv.find((a) => a.startsWith('--shots='))?.split('=')[1];
let failures = 0;
const check = (ok, m) => {
  if (!ok) failures++;
  console.log((ok ? 'ok: ' : 'FAIL: ') + m);
};

async function device(browser, w, h) {
  const name = `${w} x ${h}`;
  const page = await browser.page({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: shots ? 2 : 1 });
  await page.addInitScript((draw) => {
    if (!draw) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};
    const raf = requestAnimationFrame;
    let k = 0;
    window.requestAnimationFrame = (f) => (k++ < 1 ? raf(f) : 0);
  }, !!shots);
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  // fingers go from one set of points to another
  const move = async (a, b, end = true) => {
    for (let n = 1; n <= a.length; n++) await send('touchStart', a.slice(0, n));
    for (let i = 1; i <= 10; i++) await send('touchMove', a.map((p, j) => [0, 1].map((k) => p[k] + ((b[j][k] - p[k]) * i) / 10)));
    if (end) await send('touchEnd', []);
  };
  const v = () => page.evaluate('({vd:opt.vd,vh:opt.vh,vs:opt.vs,vw:opt.vw})');
  const same = (a, b, but) => Object.keys(a).every((k) => k === but || a[k] === b[k]);
  const shot = async (n) => {
    if (!shots) return;
    await page.evaluate('draw(0,1);draw(0,1)');
    await page.screenshot({ path: `${shots}/${n}-${w}x${h}.png` });
  };
  const cx = w / 2;
  const cy = h * 0.65;
  const pinch = (from, to) => move([[cx - from, cy], [cx + from, cy]], [[cx - to, cy], [cx + to, cy]]);

  await page.open();
  page.setDefaultTimeout(8000);
  await page.evaluate(`opt.recap=false;opt.view3=0;startMatch();while(phase!=='live')tick(1/60);for(let i=0;i<40;i++)tick(1/60);hudTick(true)`);
  const still = `JSON.stringify([clock,view.yaw,view.pitch,P[0].x,P[0].y,P[0].st,P[0].hd,balls.length])`;
  const before = await page.evaluate(still);
  if (await page.evaluate(`!!$('vb').getBoundingClientRect().width`)) await page.tap('#vb');
  else {
    await page.tap('#pause');
    await page.tap('#nav [data-a=view]');
  }
  check(await page.evaluate(`paused&&!$('card').hidden&&$('card').classList.contains('cam')&&!document.querySelector('#card input')`), `${name}: View opens it, paused, with no sliders`);
  const fits = `(()=>{const c=$('card').firstElementChild,r=c.getBoundingClientRect();return r.left>=0&&r.right<=W&&r.top>=0&&r.bottom<H*.4&&c.scrollWidth<=c.clientWidth+1&&[...c.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=43.5)})()`;
  check(await page.evaluate(fits), `${name}: the bar fits in first person`);

  // Hands on the field show how: each one clear of the bar, the crosshair, the others, and the edges. They go while a finger moves the camera
  const hands = () => page.evaluate(`(()=>{const c=$('card'),o=e=>e.getBoundingClientRect(),all=[...c.querySelectorAll('.hands p,.hands .seg')],R=all.map(o),bar=o($('cardIn')),hit=(a,b)=>a.left<b.right-.5&&b.left<a.right-.5&&a.top<b.bottom-.5&&b.top<a.bottom-.5,mid={left:W/2-22,right:W/2+22,top:H/2-22,bottom:H/2+22};
    return{say:all.map(e=>e.innerText.replace(/\\s+/g,' ').trim()),clear:[...c.querySelectorAll('.hands svg')].every(e=>o(e).width>=70&&o(e).height>=70)&&R.every((r,i)=>r.left>=0&&r.right<=W&&r.bottom<=H&&all[i].scrollWidth<=all[i].clientWidth+1&&!hit(r,bar)&&!hit(r,mid)&&!R.some((q,j)=>j!==i&&hit(r,q))),
     moving:c.classList.contains('moving'),big:c.querySelector('.moved').textContent,gone:['.btns','#bG','#vb'].every(q=>getComputedStyle(document.querySelector('#hud '+q)).visibility==='hidden')}})()`);
  const back = () => page.until(`!$('card').classList.contains('moving')`);
  let see = await hands();
  check(see.say.join('|') === 'Pinch Wider view' && see.clear && !see.moving && see.gone, `${name}: first person shows one hand: ${see.say}${see.clear ? '' : ', in the way'}`);
  await shot('hands-first');

  // First person: only width
  let a = await v();
  await move([[cx, cy]], [[cx + 60, cy - 60]]);
  check(same(a, await v()), `${name}: first person, one finger does nothing`);
  check(!(await hands()).moving, `${name}: and the hand stays`);
  await pinch(130, 90);
  let b = await v();
  check(b.vw > 5 && same(a, b, 'vw'), `${name}: first person, pinching sees wider: ${b.vw}`);
  const fov = await page.evaluate('setCam(0,1),cam.fov-fovs()');
  check(Math.abs(fov - b.vw) < 0.01, `${name}: and the camera shows it`);
  see = await hands();
  check(see.moving && see.big === `Width +${Math.round(b.vw)}`, `${name}: the hand goes and it says ${see.big}`);
  await shot('first');
  await pinch(40, 160);
  check((await v()).vw === -20, `${name}: spreading all the way stops at the narrowest`);
  await page.tap('#card [data-a=viewreset]');
  check((await v()).vw === 0, `${name}: Reset`);

  // Third person
  await page.tap('#card [data-k=view3][data-v="1"]');
  check(await page.evaluate(fits), `${name}: the bar fits in third person`);
  see = await hands();
  check(see.say.join('|') === 'Drag up Higher|Drag sideways Move over|Pinch Closer or farther|Move camera Wider view' && see.clear && !see.moving, `${name}: third person shows three, and what a pinch does: ${see.clear ? 'all clear' : 'in the way'}`);
  await shot('hands');
  a = await v();
  const cam = () => page.evaluate('setCam(0,1),[cam.position.x,cam.position.y,cam.position.z]');
  const c0 = await cam();
  await move([[cx, cy]], [[cx + 5, cy - h * 0.15]]);
  b = await v();
  check(b.vh > a.vh + 2 && same(a, b, 'vh') && (await cam())[1] > c0[1] + 2, `${name}: finger up raises the camera, and nothing else: ${b.vh}`);
  check((await page.evaluate(`document.querySelector('#card [data-o=vh]').textContent`)) === `${b.vh} ft`, `${name}: the bar says so`);
  check((await page.evaluate(`JSON.parse(localStorage.getItem('dodgy:fps:settings')).vh`)) === b.vh, `${name}: and it's saved`);
  see = await hands();
  check(see.moving && see.big === `Height ${b.vh} ft`, `${name}: the hands go and it says ${see.big}`);
  let t = Date.now();
  await back();
  t = Date.now() - t;
  await shot('back');
  check(t > 1000 && t < 4000, `${name}: the hands come back about 2 seconds later`);
  await move([[cx, cy]], [[cx + 3, cy + 3]], false);
  see = await hands();
  check(see.moving && !see.big, `${name}: a finger that hasn't moved it yet shows no old number`);
  await page.waitForTimeout(2300);
  check((await hands()).moving, `${name}: and a finger left down keeps the hands away`);
  await send('touchEnd', []);
  await move([[cx, cy]], [[cx + 5, cy + h * 0.1]]);
  await shot('height');
  check((await v()).vh < b.vh, `${name}: finger down lowers it`);
  // the camera follows the finger sideways, whichever hand the marker is in
  for (const hd of [1, -1]) {
    await page.evaluate(`P[0].hd=${hd};opt.vs=0;tpH=${hd}`);
    a = await v();
    await move([[cx, cy]], [[cx + hd * 100, cy + 5]]);
    b = await v();
    const side = await page.evaluate(`(setCam(0,1),-(cam.position.x-px(P[0]))*Math.sin(view.yaw)+(cam.position.z-py(P[0]))*Math.cos(view.yaw))`);
    check(b.vs > 1 && same(a, b, 'vs') && side * hd > 0.5, `${name}: finger ${hd > 0 ? 'right' : 'left'} swings it that way, ${hd > 0 ? 'right' : 'left'}-handed: ${b.vs}`);
    if (hd > 0) await shot('swing');
    await move([[cx, cy]], [[cx - hd * 170, cy]]);
    check((await v()).vs === 0, `${name}: and back stops in the middle`);
  }
  await page.evaluate(`P[0].hd=1;tpH=1`);
  a = await v();
  await pinch(130, 80);
  b = await v();
  check(b.vd > a.vd + 3 && same(a, b, 'vd'), `${name}: pinching backs it up: ${b.vd}`);
  await shot('distance');
  // High up it stops before your player leaves the picture, and says what to do about it. Backing up, or lower down, it's the number again
  await page.evaluate('opt.vd=10;opt.vh=18;still3=0');
  await pinch(40, 110);
  see = await hands();
  const why = await page.evaluate(`(()=>{const r=document.querySelector('.moved').getBoundingClientRect(),n=document.createRange();n.selectNodeContents(document.querySelector('.moved'));const t=n.getBoundingClientRect();return t.left>=0&&t.right<=W&&t.bottom<H/2-22&&r.top>=$('cardIn').getBoundingClientRect().bottom-.5})()`);
  check(see.moving && see.big === 'Lower the camera to get closer' && why && (await page.evaluate('far3()>opt.vd+1')), `${name}: pinching in, high up: ${see.big}${why ? '' : ', in the way'}`);
  await shot('why');
  await pinch(130, 120);
  b = await page.evaluate('far3()');
  check((await hands()).big === (b >= 30 ? 'Distance 30 ft' : `Distance ${Math.round(b * 10) / 10} ft`), `${name}: backing up, high up: ${(await hands()).big}`);
  await page.evaluate('opt.vd=8;opt.vh=4.5');
  await pinch(40, 170);
  check((await v()).vd === 3, `${name}: spreading brings it in, to 3 ft at the closest`);
  await back();
  await page.tap('#card [data-pn="1"]');
  check((await hands()).say[2] === 'Pinch Wider view', `${name}: Wider view changes what the Pinch hand says`);
  a = await v();
  await pinch(130, 100);
  b = await v();
  check(b.vw > 3 && same(a, b, 'vw'), `${name}: on Wider view, pinching sees wider: ${b.vw}`);

  // One finger left down after a pinch doesn't nudge anything
  a = [[cx - 120, cy], [cx + 120, cy]];
  await move(a, [[cx - 100, cy], [cx + 100, cy]], false);
  // A browser hands over moves once a picture, so on a busy computer the last one is still on its way here
  await page.until(`(q=>q.length===2&&Math.abs(q[0][0]-${cx - 100})<1&&Math.abs(q[1][0]-${cx + 100})<1)([...camF.values()])`);
  b = await v();
  await page.evaluate(`$('card').dispatchEvent(new PointerEvent('pointerup',{pointerId:[...camF.keys()][1]}))`); // DevTools can't lift just one
  await send('touchMove', [[cx - 100, cy - 90]]);
  await send('touchEnd', []);
  check(same(b, await v()), `${name}: the finger left after a pinch does nothing`);
  // starting on the bar does nothing either
  const bar = await page.locator('#card .cv').boundingBox();
  await move([[bar.x + 5, bar.y + 5]], [[bar.x + 5, bar.y + 120]]);
  check(same(b, await v()), `${name}: a drag that starts on the bar does nothing`);
  // a mouse wheel, for a computer
  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, 60);
  await page.waitForTimeout(100);
  check((await v()).vw > b.vw, `${name}: a mouse wheel works like a pinch`);

  await page.waitForTimeout(600); // a touch right after the wheel only stops its scroll
  check((await page.evaluate(still)) === before, `${name}: the point never moved`);
  await page.tap('#card [data-a=viewreset]');
  check(await page.evaluate('SL.every(q=>opt[q[0]]===DEF[q[0]])'), `${name}: Reset puts it all back`);
  await page.tap('#card [data-a=viewok]');
  await page.tap('#card [data-a=resume]');
  check(await page.evaluate(`!paused&&$('card').hidden&&getComputedStyle($('hud')).opacity==='1'`), `${name}: Done, then Keep playing`);
  await page.evaluate('toMenu()');
  check(await page.evaluate(`document.querySelectorAll('#views button').length===2&&!document.querySelector('#views input')`), `${name}: Play's menu has just the two views`);
  await page.context().close();
}

(async () => {
  const browser = await launch();
  await Promise.all([[844, 390], [393, 852], [390, 763], [375, 553], [1180, 820], [820, 1180]].map(([w, h]) => device(browser, w, h)));
  await browser.close();
  console.log(failures ? `${failures} FAILED` : 'all good');
  process.exit(failures ? 1 : 0);
})();
