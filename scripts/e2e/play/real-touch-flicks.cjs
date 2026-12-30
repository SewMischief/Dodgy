const {launch}=require('./open.cjs');
(async()=>{const b=await launch();const p=await b.page({viewport:{width:500,height:300},hasTouch:true,isMobile:true});
// nothing needs drawing here, and on a computer without a GPU drawing makes the touches arrive too late to be a flick
await p.addInitScript(()=>{for(const k of['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])WebGL2RenderingContext.prototype[k]=()=>{}});
await p.open();await p.waitForTimeout(2000);await p.evaluate("opt.mode='practice';opt.size=1;startMatch()");await p.until("phase==='live'");await p.evaluate("B.length=0;occ.fill(0);P[0].safe=1e9;window.K=[];const S0=step;0");
const cdp=await p.context().newCDPSession(p),T=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y}]});
for(const [n,dx,dy] of [['down',0,1],['up',0,-1],['left',-1,0],['right',1,0]]){await p.evaluate("P[0].x=20;P[0].y=60;view.yaw=0;P[0].low=P[0].prone=false");await T('touchStart',80,200);await T('touchMove',80,140);await p.until("P[0].vx>20");
for(let i=1;i<=4;i++){T('touchMove',80+dx*i*16,140+dy*i*16);await new Promise(r=>setTimeout(r,14))}let r='none';for(let i=0;i<20&&r==='none';i++,await p.waitForTimeout(25))r=await p.evaluate("P[0].dive>0?'dive':P[0].slide>0?'slide':'none'");console.log(n,r,r===(n==='down'?'dive':'slide')?'':(process.exitCode=1,'FAILED'));await T('touchEnd');await p.waitForTimeout(1500)}
// Right after a slide: the thumb that made it springs back, and then a new one flicks down
for(const fresh of[false,true]){await p.evaluate("P[0].x=20;P[0].y=60;view.yaw=0;P[0].low=P[0].prone=false;S.slid=0");await T('touchStart',80,200);await T('touchMove',80,140);await p.until("P[0].vx>20");for(let i=1;i<=4;i++){T('touchMove',80+i*16,140);await new Promise(r=>setTimeout(r,14))}
await p.until("P[0].slide>0");await p.until("P[0].slide<=0");if(fresh){await T('touchEnd');await T('touchStart',80,160)}for(let i=1;i<=4;i++){T('touchMove',fresh?80:144-i*20,fresh?160+i*16:140);await new Promise(r=>setTimeout(r,14))}
let r='nothing';for(let i=0;i<20&&r==='nothing';i++,await p.waitForTimeout(25))r=await p.evaluate("P[0].dive>0?'dive':P[0].slide>0?'slide':P[0].prone?'prone':'nothing'");const want=fresh?'prone':'nothing';console.log(fresh?'after a slide, a new flick down:':'after a slide, the thumb springs back:',r,r===want?'':'FAILED');if(r!==want)process.exitCode=1;await T('touchEnd');await p.waitForTimeout(1500)}
// from a standstill
await p.evaluate("P[0].x=20;P[0].vx=P[0].vy=0;P[0].low=P[0].prone=false");await T('touchStart',80,160);await p.waitForTimeout(400);for(let i=1;i<=4;i++){T('touchMove',80,160+i*16);await new Promise(r=>setTimeout(r,14))}await p.waitForTimeout(500);await T('touchEnd');await p.waitForTimeout(2500);{const r=await p.evaluate("P[0].prone&&P[0].st===2?'prone, and still prone 3 s later':'not prone FAILED'");console.log('standing still, down:',r);if(r.includes('FAILED'))process.exitCode=1}
await b.close()})()
