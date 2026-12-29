// How often the picture is drawn, and how sharp it is, on a screen with 2 dots for each dot of the page.
// Phones and tablets draw a steady 30 pictures a second, and computers up to 60 (Goldy, Dec 28). In Low Power Mode, Safari holds every page to 30, and that
// alone must not make the picture softer. A device that can't keep up gets a softer one, which is remembered, and each point tries a step sharper.
const { launch } = require('./open.cjs');
const every = (n) => 1000 / n, IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15', ANDROID = 'Mozilla/5.0 (Linux; Android 15; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
let bad = 0;
const say = (what, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', what, JSON.stringify(got), ok ? '' : 'want ' + JSON.stringify(want)); };
(async () => {
  const browser = await launch();
  /** `turns` is how often the browser lets the page draw, each second. */
  const open = async (width, height, turns, touch = true, userAgent) => {
    const page = await browser.page({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: touch, userAgent });
    // nothing is really drawn, and the clock only moves when turns() says so
    await page.addInitScript((touch) => {
      Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => (touch ? 5 : 0) });
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};
      const raf = requestAnimationFrame; let k = 0; window.requestAnimationFrame = (f) => (k++ < 1 ? raf(f) : 0);
    }, touch);
    // pfLog is when each picture was drawn, and whether any was wiped by a new size after that
    const load = async () => { await page.open(); await page.evaluate(`globalThis.pfAt=1e6;globalThis.pfLog=[];globalThis.pfWiped=0;globalThis.turns=(n,s)=>{for(let i=0;i<n*s;i++)frame(pfAt+=1000/n)};
      {const was=draw,size=gl.setSize.bind(gl);let fresh=true;draw=(...a)=>{was(...a);fresh=true;pfLog.push(pfAt)};gl.setSize=(...a)=>{size(...a);fresh=false};const turn=frame;frame=(t)=>{turn(t);if(!fresh)pfWiped++}}turns(${turns},1)`); };
    const play = (code) => page.evaluate(`(()=>{if(phase==='demo'){startMatch();for(const q of P)q.safe=1e9}${code};return ptScale})()`);
    await load();
    return { page, load, play, ev: page.evaluate };
  };
  const PHONE = [844, 390], TABLET = [1180, 820], DESK = [1440, 900];

  console.log('how often');
  // 10 seconds of pictures: how many each second, and the longest and shortest wait between two
  const RATE = (n) => `{turns(${n},1);pfLog=[];turns(${n},10);const g=pfLog.slice(1).map((v,i)=>v-pfLog[i]);globalThis.pfGot=[Math.round(pfLog.length/10),Math.round(Math.min(...g)),Math.round(Math.max(...g))]}`;
  const phone = await open(...PHONE, 60), tablet = await open(...TABLET, 60, true, IPAD), desk = await open(...DESK, 60, false), android = await open(...TABLET, 60, true, ANDROID), mac = await open(...DESK, 60, false, IPAD);
  for (const [name, on, n, want] of [['an iPhone', phone, 60, [30, 33, 33]], ['an iPhone in Low Power Mode', phone, 30, [30, 33, 33]], ['an iPhone with a faster screen', phone, 120, [30, 33, 33]],
    ['an iPad, which says it’s a Mac', tablet, 60, [30, 33, 33]], ['an iPad in Low Power Mode', tablet, 30, [30, 33, 33]], ['an Android tablet with a faster screen', android, 90, [30, 33, 33]],
    ['a computer', desk, 60, [60, 17, 17]], ['a computer with a faster screen', desk, 120, [60, 17, 17]], ['a Mac', mac, 60, [60, 17, 17]]]) { await on.play(RATE(n)); say(name + ': a second, shortest wait, longest', await on.ev('pfGot'), want); }
  // the times an iPad really gave in Low Power Mode: a little early, a little late, and one held up
  await tablet.play(`turns(30,1);pfLog=[];for(const ms of[33,30,36,32,35,31,34,29,38,33,48,19,33,34,33])frame(pfAt+=ms)`);
  say('in Low Power Mode, every chance to draw is used', await tablet.ev('pfLog.length'), 15);
  say('a new size is never left blank', await tablet.ev(`(()=>{turns(60,1);pfLog=[];resize();frame(pfAt+=1000/60);return pfLog.length})()`), 1);
  // flick() compares this with a touch's own time, so it has to be the same kind of clock
  say('a flick can tell when the last picture was', await tablet.ev('turns(60,1);lt===pfLog[pfLog.length-1]'), true);
  // the game goes just as fast, and so does the paint: three seconds of running and shooting, 30 pictures a second against 60
  // (no bunkers: whether a ball clips an edge or bounces is luck, and drawing uses up some of the same luck)
  const RUN = `(()=>{let seed=7;Math.random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};opt.mode='practice';opt.size=1;opt.prac='still';loadLayout(0);startMatch();let n=0;while(phase!=='live'&&n++<900)turns(60,1/60);
    B.length=0;occ.fill(0);const p=P[0],x=p.x,y=p.y,t=T,many=pfLog.length;for(const q of P)q.safe=1e9;S.keys.w=true;S.fire.add(1);turns(60,3);S.fire.clear();S.keys={};
    return{pictures:pfLog.length-many,seconds:T-t,feet:hyp(p.x-x,p.y-y),shots:p.stats.shots,paint:Math.max(...balls.map(b=>b.x))-p.x}})()`;
  const a = await phone.ev(RUN), b = await desk.ev(RUN), near = (k, by) => Math.abs(a[k] - b[k]) <= by || [a[k], b[k]];
  say('three seconds of running and shooting, at 30 pictures a second and at 60', [a.pictures, b.pictures], [90, 180]);
  // one step of the game, at most, between the two
  say('  the same time, distance run, shots, and paint in the air', [near('seconds', .02), near('feet', .5), near('shots', 1), near('paint', 6)], [true, true, true, true]);
  say('  and it did go somewhere', a.seconds > 2.9 && a.feet > 20 && a.shots > 20 && a.paint > 50, true);
  for (const o of [android, mac]) await o.page.close();

  console.log('how sharp');
  await phone.load();
  say('an iPhone starts at', await phone.play(''), 2);
  say('and keeps up', await phone.play(`turns(60,8)`), 2);
  say('Low Power Mode goes on while paused', await phone.play(`setPause(true);turns(30,1);setPause(false);turns(30,8)`), 2);
  say('it goes off while paused, but this phone can only do 20', await phone.play(`setPause(true);turns(60,1);setPause(false);turns(20,15)`), 1);
  say('no picture was wiped as it got softer', await phone.ev('pfWiped'), 0);
  await phone.load();
  say('that is remembered', await phone.ev('ptScale'), 1);
  say('a new point tries a step sharper', await phone.play(''), 1.25);
  say('and another', await phone.play('newPoint()'), 1.5);
  say('but not when drawing takes too long', await phone.play('{const quickly=draw;draw=(...a)=>{quickly(...a);const t=performance.now();while(performance.now()-t<25);};newPoint();draw=quickly}'), 1.5);
  say('a step that looked fine turns out to be too much', await phone.play('turns(20,3)'), 1.25);
  say('it gets one more try', await phone.play('newPoint()'), 1.5);
  say('and after that, no more', await phone.play('turns(20,3);newPoint();newPoint()'), 1.25);
  const low = await open(...PHONE, 30);
  say('opened in Low Power Mode', await low.play(`turns(30,13)`), 2);
  await tablet.load(); await desk.load();
  say('an iPad starts at', await tablet.play(''), 1.5);
  say('a computer in Low Power Mode', await desk.play(`setPause(true);turns(30,1);setPause(false);turns(30,8)`), 1.5);
  say('a computer that can only do 30', await desk.play(`setPause(true);turns(60,1);setPause(false);turns(30,8)`), 1);
  await browser.close();
  console.log(bad ? bad + ' BAD' : 'all good');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
