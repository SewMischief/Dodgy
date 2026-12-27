// real fingers: Pause, Settings, scroll the list, switch something at the bottom, Done, keep playing
const {launch}=require('./open.cjs');
(async()=>{const b=await launch();const p=await b.page({viewport:{width:667,height:375},hasTouch:true,isMobile:true});
await p.open();await p.waitForTimeout(1500);await p.evaluate("opt.mode='match';opt.size=1;startMatch();while(phase!=='live')tick(1/60);0");
await p.tap('#pause');await p.tap('#nav [data-a=settings]');await p.waitForTimeout(400);const cdp=await p.context().newCDPSession(p),top=()=>p.evaluate("$('card').firstElementChild.scrollTop|0"),a=await top();
for(const [t,y] of [['touchStart',260],...Array.from({length:12},(_,i)=>['touchMove',250-i*15]),['touchEnd',0]]){await cdp.send('Input.dispatchTouchEvent',{type:t,touchPoints:t==='touchEnd'?[]:[{id:1,x:150,y}]});await p.waitForTimeout(30)}await p.waitForTimeout(400);console.log('scrolled',a,'to',await top());
await p.tap('#card [data-t=swap]');console.log('swap thumbs:',await p.evaluate("opt.swap"));await p.tap('#card [data-a=viewok]');await p.tap('#card [data-a=resume]');console.log('playing again:',await p.evaluate("!paused&&$('card').hidden"));await b.close()})()
