// real fingers: flick down, then up twice, goes flat, crouch, stand. Then a tap from flat crouches, and
// a full push from that crouch, held, stays crouched.
const {launch}=require('./open.cjs');
(async()=>{const b=await launch();for(const[w,h]of[[500,300],[375,667],[844,390],[1180,820],[820,1180]]){const p=await b.page({viewport:{width:w,height:h},hasTouch:true,isMobile:true});
await p.open();await p.waitForTimeout(1500);await p.evaluate("opt.mode='practice';opt.size=1;startMatch();while(phase!=='live')tick(1/60);B.length=0;occ.fill(0);P[0].x=30;P[0].y=60;P[0].safe=1e9;0");
// iPad-size frames are very slow to draw here, which stretches a tap into a hold, so this one skips the drawing
await p.evaluate("gl.render=()=>{};0");
const cdp=await p.context().newCDPSession(p),at=await p.evaluate("stickHome()"),T=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y}]}),is=()=>p.evaluate("P[0].prone?'flat':P[0].low?'crouch':'stand'"),wait=n=>new Promise(r=>setTimeout(r,n));
const fl=async d=>{await T('touchStart',...at);await wait(60);for(let i=1;i<=4;i++){T('touchMove',at[0],at[1]+d*i*16);await wait(14)}await wait(60);await T('touchEnd');await wait(900);return is()};
const o=[await is()];for(const d of[1,-1,-1])o.push(await fl(d));o.push(await fl(1));await T('touchStart',...at);await wait(50);await T('touchEnd');await wait(700);o.push(await is());await T('touchStart',...at);await wait(60);for(let i=1;i<=4;i++){T('touchMove',at[0],at[1]-i*18);await wait(16)}await wait(1200);const held=await is();await T('touchEnd');await wait(200);o.push('pushed '+held,await is());console.log(w+'x'+h+' down, up, up, down, tap, push and hold, let go:',o.join(' > '));await p.context().close()}await b.close()})()
