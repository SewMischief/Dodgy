// node scripts/e2e/play/lane-pad.cjs: shooting a lane with a pretend controller. It runs, aims, leans, zooms, and shoots as in the game, but never does what
// that screen has no button for: change view, dive, reload, or change spots.
const { launch } = require('./open.cjs');

(async () => {
  const browser = await launch();
  let bad = 0;
  const ok = (v, m, x) => (v || bad++, console.log(v ? 'ok' : 'FAIL', m, x === undefined ? '' : JSON.stringify(x)));
  for (const [width, height] of [[844, 390], [390, 763], [1180, 820]]) {
    const page = await browser.page({ viewport: { width, height }, hasTouch: true });
    page.on('pageerror', (e) => ok(false, e.message));
    await page.addInitScript(() => {
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[k] = () => {};
      if (window.top === window) return;
      const raf = requestAnimationFrame;
      let k = 0;
      window.requestAnimationFrame = (f) => (k++ < 1 ? raf(f) : 0);
    });
    const { frame, ev } = await page.openInApp((s) => ({ ...s, lane: { x: 12, y: 60, look: 0, here: true, name: 'T', opps: [], save: true } }));
    await frame.waitForFunction(() => globalThis.__ev('typeof laneOn!=="undefined"&&laneOn'), null, { timeout: 60000 });
    console.log(width + 'x' + height);
    const r = await ev(`(()=>{const G={id:'Xbox',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};navigator.getGamepads=()=>[G];
let t=pad.t+16;const o=[],p=P[0],st=(n=1)=>{for(let i=0;i<n;i++){t+=1000/60;padStep(t);if(!paused)tick(1/60);draw(1/60,1)}},b=(i,v)=>G.buttons[i]={pressed:!!v,value:+v},press=(i,n=4)=>{b(i,1);st(n);b(i,0);st(4)},ok=(m,v,x)=>o.push([!!v,m,x]);
st(60);const y0=p.y,hop=p.hop;
for(const[i]of PADS)for(const k of['view','dive','rel','spotL','spotR']){opt.pm={r:{4:'none',5:'none','4t':'none','5t':'none',[i]:k},l:{}};press(parseInt(i));if(opt.view3||p.dive>0||p.rl>0||p.y!==y0)ok(i+' '+k,false,[opt.view3,p.dive,p.rl,p.y-y0])}
ok('no button changes the view, dives, reloads, or changes spots: '+PADS.length+' buttons',!opt.view3&&p.hop===hop&&hop>1e8);opt.pm={r:{},l:{}};
for(const i of[3,1,2,14,15,9])press(i);ok('as it starts, Y, B, X, D-pad, and Menu do nothing here',!opt.view3&&!p.dive&&!p.rl&&!paused&&p.y===y0&&$('card').hidden);
b(6,1);st(2);const z=S.zoom;b(6,0);st(2);ok('LT zooms',z&&!S.zoom);
press(0);st(20);const low=p.low;press(0);st(20);ok('A crouches, and stands',low&&!p.low);
const a=view.yaw;G.axes=[0,0,1,0];st(10);G.axes=[0,0,0,0];st(1);ok('the right stick aims',view.yaw>a);view.yaw=a;
const hd=S.hd;b(4,1);G.axes=[hd,0,0,0];st(50);const l=Math.abs(p.ty*Math.cos(p.a)-p.tx*Math.sin(p.a));G.axes=[0,0,0,0];b(4,0);st(40);ok('LB leans, ft',l>1,+l.toFixed(2));press(4);ok('an LB tap switches hands',S.hd===-hd);S.hd=hd;st(40);
const h=p.hop;b(7,1);st(120);b(7,0);st(150);ok('RT held 2 s: one ball, and its numbers show',h-p.hop===1&&!LANEUI.nums.hidden,h-p.hop);
const x=p.x;G.axes=[0,1,0,0];st(30);G.axes=[0,0,0,0];st(10);ok('the left stick runs, ft',Math.abs(p.x-x)>2,+(p.x-x).toFixed(1));
navigator.getGamepads=()=>[null];st(2);ok('unplugged, touch goes on',!paused&&playing());return o})()`);
    for (const [v, m, x] of r) ok(v, m, x);
    await page.context().close();
  }
  console.log(bad ? bad + ' FAILED' : 'all good');
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => {
  console.log('FAILED', e.message.slice(0, 900));
  process.exit(1);
});
