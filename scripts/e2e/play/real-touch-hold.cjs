// Goldy, Jan 1: "When i touch the slide buttons, the character should raise the marker to shoot it. Only drop the marker when we let go.", and "when I just held my finger on it, it didn't do anything."
// A real finger, put down on each lean button and kept still: the marker comes up in both views, out in the open and right behind a bunker, and drops when it lifts. A tap changes hands.
const { launch } = require('./open.cjs');
(async () => {
  const b = await launch();
  let bad = 0;
  for (const [w, h] of [[844, 390], [390, 763]]) {
    const p = await b.page({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    await p.open();
    const cdp = await p.context().newCDPSession(p);
    const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x, y }] });
    const say = (ok, t) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + w + 'x' + h + ' ' + t); };
    for (const view of [0, 1]) for (const where of ['in the open', 'behind a bunker']) for (const side of [1, -1]) for (const inside of [4, -7]) {
      await p.evaluate(`{toMenu();loadLayout(1);Object.assign(opt,{mode:'practice',size:1,view3:${view},recap:false,sideLean:true});startMatch();while(phase!=='live')tick(1/60);pointT=9;for(const q of P)q.safe=1e9;const e=P.find(q=>q.side);e.ai.passive=true;
        const b=B.filter(b=>b.h>=6&&b.type!=='start'&&b.x<74).sort((a,c)=>c.r-a.r)[0],c=${where === 'in the open'}?{x:35,y:20}:{x:near(b.p,b.x-20,b.y)[1]??b.x-b.r,y:b.y};if(${where !== 'in the open'}){c.x=b.x-b.r-3;while(!solid(c.x+.75,c.y,3)&&c.x<b.x)c.x+=.05}
        Object.assign(P[0],{x:c.x,y:c.y,vx:0,vy:0,low:false,stay:true,st:0,rest:0,auto:false,stayAt:[c.x,c.y]});S.hd=P[0].hd=${-side};view.yaw=view.pitch=0}`);
      await p.waitForTimeout(700);
      const look = () => p.evaluate(`({bare,tk:P[0].tk||0,hk:P[0].hk,hd:S.hd,far:hyp(P[0].lx,P[0].ly)})`);
      const q = await p.evaluate(`leanSpot(${side},${inside})`);
      const before = await look();
      await T('touchStart', ...q);
      await p.waitForTimeout(1200);
      const on = await look();
      await p.waitForTimeout(900);
      const still = await look();
      await T('touchEnd');
      await p.waitForTimeout(2600);
      const off = await look();
      const up = (s) => (view ? s.tk < 0.05 || s.hk === 4 : s.bare > 0.95);
      const n = `${view ? 'third' : 'first'} person, ${where}, ${side > 0 ? 'right' : 'left'} button, ${inside > 0 ? 'on' : 'just inside'} the line`;
      say(up(on) && up(still) && on.hd === side, `${n}: up, in that hand, leaned ${still.far.toFixed(1)} ft`);
      say(view ? off.tk < 0.05 || off.hk !== 4 : off.bare < 0.05 && before.bare < 0.05, `${n}: down when it lifts`);
      if (inside > 0 && where === 'in the open') {
        await p.evaluate(`S.hd=P[0].hd=${-side}`);
        await T('touchStart', ...q);
        await p.waitForTimeout(60);
        await T('touchEnd');
        await p.waitForTimeout(400);
        say((await look()).hd === side, `${n}: a tap changes hands`);
      }
    }
    await p.context().close();
  }
  await b.close();
  if (bad) process.exit(1);
  console.log('all good');
})();
