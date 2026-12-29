// How sharp the picture is, on a screen with 2 dots for each dot of the page. In Low Power Mode, Safari holds every page to 30 pictures a second, and
// that alone must not make the picture softer. A device that can't keep up still gets a softer one, which is remembered, and each point tries a step sharper.
const { launch } = require('./open.cjs');
const LOW = 1000 / 30, FULL = 1000 / 60;
let bad = 0;
const say = (what, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', what, JSON.stringify(got), ok ? '' : 'want ' + JSON.stringify(want)); };
(async () => {
  const browser = await launch();
  const open = async (width, height, ms) => {
    const page = await browser.page({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true });
    // nothing is really drawn, and the clock only moves when pictures() says so
    await page.addInitScript(() => { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {}; const raf = requestAnimationFrame; let k = 0; window.requestAnimationFrame = (f) => (k++ < 1 ? raf(f) : 0); });
    const load = async () => { await page.open(); await page.evaluate(`globalThis.pfAt=1e6;globalThis.pictures=(ms,n)=>{for(let i=0;i<n;i++)frame(pfAt+=ms)};pictures(${ms},20)`); };
    const play = (code) => page.evaluate(`(()=>{if(phase==='demo'){startMatch();for(const q of P)q.safe=1e9}${code};return ptScale})()`);
    await load();
    return { page, load, play };
  };
  const phone = await open(844, 390, FULL);
  say('an iPhone starts at', await phone.play(''), 2);
  say('and keeps up', await phone.play(`pictures(${FULL},400)`), 2);
  say('Low Power Mode goes on while paused', await phone.play(`setPause(true);pictures(${LOW},20);setPause(false);pictures(${LOW},400)`), 2);
  say('it goes off while paused, but this device can only do 30', await phone.play(`setPause(true);pictures(${FULL},20);setPause(false);pictures(${LOW},400)`), 1);
  await phone.load();
  say('that is remembered', await phone.page.evaluate('ptScale'), 1);
  say('a new point tries a step sharper', await phone.play(''), 1.25);
  say('and another', await phone.play('newPoint()'), 1.5);
  say('but not when drawing takes too long', await phone.play('{const quickly=draw;draw=(...a)=>{quickly(...a);const t=performance.now();while(performance.now()-t<25);};newPoint();draw=quickly}'), 1.5);
  const low = await open(844, 390, LOW);
  say('opened in Low Power Mode', await low.play(`pictures(${LOW},400)`), 2);
  const tablet = await open(1180, 820, FULL);
  say('an iPad starts at', await tablet.play(''), 1.5);
  await browser.close();
  console.log(bad ? bad + ' BAD' : 'all good');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
