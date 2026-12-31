// real finger touches: hold beside the stick, slide out, let go
const {launch}=require('./open.cjs');
(async()=>{const b=await launch();const p=await b.page({viewport:{width:500,height:300},hasTouch:true,isMobile:true});
await p.open();await p.waitForTimeout(1500);await p.evaluate("opt.mode='practice';opt.size=1;startMatch();while(phase!=='live')tick(1/60);{const b=B.find(b=>b.type.includes('can')&&b.x<74&&(coverPos(b,{x:148,y:b.y},1)||coverPos(b,{x:148,y:b.y},-1))),q=coverPos(b,{x:148,y:b.y},1)||coverPos(b,{x:148,y:b.y},-1);P[0].x=q.x;P[0].y=q.y;P[0].safe=1e9}");
const q=await p.evaluate("leanSpot(-1,4)"),cdp=await p.context().newCDPSession(p),T=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y}]}),L=()=>p.evaluate("+hyp(P[0].lx,P[0].ly).toFixed(1)");
await T('touchStart',...q);await p.waitForTimeout(1500);const a=await L();await T('touchMove',Math.max(3,q[0]-36),q[1]);await p.waitForTimeout(1500);const f=await L();await T('touchEnd');await p.waitForTimeout(1500);console.log('held:',a,'slid out:',f,'let go:',await L());await b.close()})()
