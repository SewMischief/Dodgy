// Goldy, Jan 1: "we should add a third bar, to the top", to "stand up just enough to peek over the top of a bunker, then slide back down again. would work just like the horizontal slide".
// A real finger on the line above Run, behind a small cake: hidden under the line, over the top on it, at full height past it, and back down when it lifts. The look never moves.
const { launch } = require('./open.cjs');
(async () => {
  const b = await launch();
  let bad = 0;
  await Promise.all([[844, 390], [390, 763], [1024, 768]].map(async ([w, h]) => {
    const p = await b.page({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    await p.open();
    const cdp = await p.context().newCDPSession(p);
    const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x, y }] });
    for (const view of [0, 1]) {
      const say = (ok, t) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + `${w}x${h} ${view ? 'third' : 'first'} person, ${t}`); };
      await p.evaluate(`{toMenu();let b;for(let L=0;L<LAYOUTS.length&&!b;L++){loadLayout(L);b=B.find(b=>b.type==='cake'&&b.x<74)}Object.assign(opt,{mode:'practice',size:1,view3:${view},recap:false,sideLean:true});startMatch();while(phase!=='live')tick(1/60);pointT=9;for(const q of P)q.safe=1e9;
        P.find(q=>q.side).ai.passive=true;let x=b.x-b.r-3;while(!solid(x+1.05,b.y,.6)&&x<b.x)x+=.05;Object.assign(P[0],{x,y:b.y,x0:x,y0:b.y,vx:0,vy:0,low:true,stay:false,st:1,rest:1});globalThis.cake=b.h;view.yaw=.1;view.pitch=-.05}`);
      await p.waitForTimeout(900);
      const [X, Y, R] = await p.evaluate('[...stickHome(),topBar()]');
      const look = () => p.evaluate('({top:topOf(P[0]),cake,lift:P[0].lift,clear:gunClear(P[0].x,P[0].y,P[0].ez-OVER,P[0].a),held:held(),tk:P[0].tk||0,aim:view.yaw+","+view.pitch})');
      // until nothing is still moving, however slowly this computer draws
      const still = async () => { let a = '', n = 0; for (let i = 0; i < 60 && n < 3; i++) { await p.waitForTimeout(300); const l = await p.evaluate('[P[0].lift.toFixed(2),(P[0].tk||0).toFixed(2),P[0].ez.toFixed(2)].join()'); n = l === a ? n + 1 : 0; a = l; } return look(); };
      const before = await look();
      await T('touchStart', X, Y - R + 6);
      const set = await still();
      await T('touchMove', X, Y - R - 4);
      const on = await still();
      await T('touchMove', X, Y - R - 60);
      const full = await still();
      await T('touchEnd');
      const off = await still();
      say(before.top < before.cake, 'hidden to start');
      say(set.held && set.top < set.cake && !set.clear, 'under the line: marker held, still hidden');
      say(on.clear && on.lift < 0.9 && on.tk < 0.1, 'on the line: just over the top, marker on it');
      say(full.lift > 0.98, 'past it: full height');
      say(!off.held && off.lift < 0.02 && off.top < off.cake, 'lifted: back down');
      say([set, on, full, off].every((l) => l.aim === before.aim), 'the crosshair never moved');
    }
    await p.context().close();
  }));
  await b.close();
  if (bad) process.exit(1);
  console.log('all good');
})();
