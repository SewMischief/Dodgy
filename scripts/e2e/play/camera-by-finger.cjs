// Setting Play's camera, with real touches on iPhones and iPads, upright and sideways: v4.72's four sliders (Goldy, Jan 1), two more for how solid you and your marker look, and a finger on the field,
// which still does height and swing, and a pinch for distance (width in first person). The sliders follow, and nothing in the paused game hears any of it.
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
  const v = () => page.evaluate('Object.fromEntries(SETS.map(q=>[q[0],opt[q[0]]]))');
  const same = (a, b, but) => Object.keys(a).every((k) => k === but || a[k] === b[k]);
  const shot = async (n) => {
    if (!shots) return;
    await page.evaluate('draw(0,1);draw(0,1)');
    await page.screenshot({ path: `${shots}/${n}-${w}x${h}.png` });
  };
  const cx = w > h ? w * 0.3 : w / 2; // clear of the sliders
  let cy = h * 0.65;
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
  check(await page.evaluate(`paused&&!$('card').hidden&&$('card').classList.contains('cam')&&document.querySelectorAll('#card input').length===3`), `${name}: View opens it, paused, with Width, Marker, and Player for first person`);
  const fits = `(()=>{const c=$('cardIn'),r=c.getBoundingClientRect();return r.left>=0&&r.right<=W&&r.top>=0&&r.bottom<=H&&((opt.view3?r.top>H*crossY()+20:r.bottom<H/2-20)||r.left>W/2+22)&&c.scrollWidth<=c.clientWidth+1&&c.scrollHeight<=c.clientHeight+1&&[...c.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=43.5)&&[...c.querySelectorAll('.sl')].every(l=>l.querySelector('input').getBoundingClientRect().height>=(W<H&&H<=620?32.5:39.5)&&[...l.children].every(e=>e.scrollWidth<=e.clientWidth+1))})()`;
  // what a slider says, and that its thumb is there too
  const says = (k) => page.evaluate(`(r=>Math.abs(r.value-setAt('${k}'))<=r.step/2+.001?r.nextSibling.textContent:'thumb at '+r.value)(document.querySelector('#card [data-r=${k}]'))`);
  // drag a slider's thumb from where it is to a spot along it, 0 to 1
  const slide = async (k, to, end = true) => {
    const [x, y, wide, at] = await page.evaluate(`(r=>{const b=r.getBoundingClientRect();return[b.left+12,b.top+b.height/2,b.width-24,+r.style.getPropertyValue('--at')]})(document.querySelector('#card [data-r=${k}]'))`);
    await move([[x + wide * at, y]], [[x + wide * to, y]], end);
  };
  check(await page.evaluate(fits), `${name}: the sliders fit, clear of the crosshair, in first person`);
  // Marker and Player, down to almost invisible. Each view keeps its own
  const fade = async (keys) => {
    for (const k of keys) {
      const was = await v();
      await slide(k, 0);
      const is = await v();
      check(is[k] === 0.05 && same(was, is, k) && (await says(k)) === '5%', `${name}: ${k} slides down to ${await says(k)}, and changes nothing else`);
      check((await page.evaluate(`JSON.parse(localStorage.getItem('dodgy:fps:settings')).${k}`)) === 0.05, `${name}: and it's saved`);
      await slide(k, 1);
      check((await v())[k] === 1 && (await says(k)) === 'Solid', `${name}: and back up to ${await says(k)}`);
      await slide(k, 0.5);
      check(Math.abs((await v())[k] - 0.5) < 0.06, `${name}: and halfway: ${await says(k)}`);
    }
  };
  await fade(['mk1', 'pl1']);

  // First person: only width
  let a = await v();
  await move([[cx, cy]], [[cx + 60, cy - 60]]);
  check(same(a, await v()), `${name}: first person, one finger does nothing`);
  await pinch(130, 90);
  let b = await v();
  check(b.vw1 > 5 && same(a, b, 'vw1'), `${name}: first person, pinching sees wider, and leaves third person alone: ${b.vw1}`);
  const fov = await page.evaluate('setCam(0,1),cam.fov-fovs()');
  check(Math.abs(fov - b.vw1) < 0.01, `${name}: and the camera shows it`);
  check((await says('vw1')) === `+${Math.round(b.vw1)}`, `${name}: its slider follows: ${await says('vw1')}`);
  await shot('first');
  await pinch(40, 160);
  check((await v()).vw1 === -20, `${name}: spreading all the way stops at the narrowest`);
  await page.tap('#card [data-a=viewreset]');
  b = await v();
  check(b.vw1 === 0 && b.mk1 === 1 && b.pl1 === 1, `${name}: Reset`);

  // Third person, where they're under you on an upright screen
  if (h > w) cy = h * 0.25;
  await page.tap('#card [data-k=view3][data-v="1"]');
  check(await page.evaluate(fits), `${name}: the sliders fit, clear of the crosshair, in third person`);
  await fade(['mk3', 'pl3']);
  a = await v();
  const cam = () => page.evaluate('setCam(0,1),[cam.position.x,cam.position.y,cam.position.z]');
  const c0 = await cam();
  await move([[cx, cy]], [[cx + 5, cy - h * 0.15]]);
  b = await v();
  check(b.vh > a.vh + 2 && same(a, b, 'vh') && (await cam())[1] > c0[1] + 2, `${name}: finger up raises the camera, and nothing else: ${b.vh}`);
  check((await says('vh')) === `${b.vh} ft`, `${name}: its slider follows: ${await says('vh')}`);
  check((await page.evaluate(`JSON.parse(localStorage.getItem('dodgy:fps:settings')).vh`)) === b.vh, `${name}: and it's saved`);
  await shot('height');
  await move([[cx, cy]], [[cx + 5, cy + h * 0.1]]);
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
  await page.evaluate('opt.vd=8');
  await pinch(40, 170);
  check((await v()).vd === 3, `${name}: spreading brings it in, to 3 ft at the closest`);
  check(!(await page.$('#card [data-pn]')), `${name}: no Pinch switch`);

  // The sliders, one at a time, end to end
  await page.evaluate(`Object.assign(opt,{vd:10,vh:1.5,vs:.2,vw:0});viewCard()`);
  await shot('sliders');
  for (const [k, lo, hi] of [['vh', -3, 25], ['vs', 0, 12], ['vw', -20, 40], ['vd', 3, 30]]) {
    await page.evaluate(`Object.assign(opt,{vd:10,vh:1.5,vs:.2,vw:0});viewCard()`);
    a = await v();
    const eye = (await cam()).concat(await page.evaluate('cam.fov'));
    await slide(k, 1);
    b = await v();
    const moved = (await cam()).concat(await page.evaluate('cam.fov')).some((q, n) => Math.abs(q - eye[n]) > 1);
    check(b[k] === hi && same(a, b, k) && moved, `${name}: ${k} slides to ${b[k]}, moves the camera, and changes nothing else`);
    const text = await says(k);
    check(text === (k === 'vw' ? '+40' : `${hi} ft`), `${name}: and says ${text}`);
    check((await page.evaluate(`JSON.parse(localStorage.getItem('dodgy:fps:settings')).${k}`)) === hi, `${name}: and it's saved`);
    await slide(k, 0);
    check((await v())[k] === lo, `${name}: and back to ${(await v())[k]}`);
  }
  // Slide, then drag, then pinch: each starts from where the last one left it
  await page.evaluate(`Object.assign(opt,{vd:10,vh:1.5,vs:.2,vw:0});viewCard()`);
  await slide('vh', 0.3);
  a = await v();
  await move([[cx, cy]], [[cx + 3, cy - h * 0.05]]);
  b = await v();
  check(b.vh > a.vh && b.vh < a.vh + 4 && (await says('vh')) === `${b.vh} ft`, `${name}: a drag goes on from the slider: ${a.vh} to ${b.vh}`);
  await pinch(130, 110);
  await slide('vs', 0.3);
  a = await v();
  check(a.vh === b.vh && a.vd > 10 && a.vs > 3, `${name}: pinch and Swing leave Height alone: ${JSON.stringify(a)}`);
  // High up it stops before your player leaves the picture. Distance says how far back it really is, and why it stops
  const why = () => page.evaluate(`(e=>{if(e.hidden)return'';const r=e.getBoundingClientRect();return(r.left>=0&&r.right<=W&&r.top>=0&&r.bottom<=H?'':'off the screen: ')+e.textContent})(document.querySelector('#card .why'))`);
  check((await why()) === '', `${name}: nothing to explain so far`);
  for (const how of ['slider', 'pinch']) {
    await page.evaluate(`Object.assign(opt,{vd:22,vh:16,vs:.2,vw:0});viewCard()`);
    await (how === 'slider' ? slide('vd', 0) : pinch(30, 160));
    const real = await page.evaluate('far3()');
    check(real > 4 && (await says('vd')) === `${Math.round(real * 10) / 10} ft` && (await why()) === 'Lower the camera to get closer', `${name}: high up, closer by ${how} stops at ${await says('vd')}: ${await why()}`);
  }
  await shot('why');
  // held back at the same spot, the slider itself never changes, but the setting does
  await page.evaluate(`Object.assign(opt,{vd:3,vh:16,vs:.2,vw:0});viewCard();opt.vd=22;save()`);
  await slide('vd', 0);
  check((await page.evaluate(`JSON.parse(localStorage.getItem('dodgy:fps:settings')).vd`)) === 3, `${name}: closer than the camera can go is saved too`);
  await slide('vh', 0.1);
  check((await why()) === '' && (await page.evaluate('far3()')) < 6, `${name}: lowering it does get closer: ${await says('vd')}`);
  await slide('vd', 0.3);
  check((await why()) === '', `${name}: and there's nothing to explain`);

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
  await move([[bar.x + 5, bar.y + 5]], [[bar.x + 5, bar.y - 120]]);
  check(same(b, await v()), `${name}: a drag that starts on the bar does nothing`);
  // a mouse wheel, for a computer
  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, 60);
  await page.waitForTimeout(100);
  check((await v()).vd > b.vd, `${name}: a mouse wheel works like a pinch`);

  await page.waitForTimeout(600); // a touch right after the wheel only stops its scroll
  check((await page.evaluate(still)) === before, `${name}: the point never moved`);
  await page.tap('#card [data-a=viewreset]');
  check(await page.evaluate('SETS.every(q=>opt[q[0]]===DEF[q[0]])'), `${name}: Reset puts it all back`);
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
