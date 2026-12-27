// real touches: Settings' two Invert switches flip looking, each by itself, and share their save with the app's 3D view, not the game's own
const {launch}=require('./open.cjs');
(async()=>{const b=await launch();const p=await b.page({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
await p.open();await p.waitForTimeout(1500);await p.evaluate("opt.mode='practice';opt.size=1;opt.help=0;startMatch();while(phase!=='live')tick(1/60);0");
const cdp=await p.context().newCDPSession(p),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y}]});
const drag=async()=>{await p.evaluate('view.yaw=view.pitch=0;0');await touch('touchStart',480,150);for(let i=1;i<=5;i++){await touch('touchMove',480+i*8,150+i*8);await p.waitForTimeout(30)}await touch('touchEnd');return(await p.evaluate('[view.yaw,view.pitch]')).map(Math.sign).join()};
const flip=async k=>{await p.tap('#pause');await p.tap('#nav [data-a=settings]');await p.locator('#card [data-t='+k+']').scrollIntoViewIfNeeded();await p.tap('#card [data-t='+k+']');const on=await p.getAttribute('#card [data-t='+k+']','aria-pressed');await p.evaluate("setPause(false)");return on};
let bad=0;const want=(m,got,w)=>{if(got!==w)bad++;console.log((got===w?'PASS: ':'FAIL: ')+m+': '+got+(got===w?'':' (want '+w+')'))};
want('off, dragged right and down',await drag(),'1,-1');
want('up and down switched',await flip('lookY'),'true');want('up and down inverted',await drag(),'1,1');
await flip('lookY');await flip('lookX');want('left and right inverted',await drag(),'-1,-1');
want('saved with the app’s',await p.evaluate("localStorage.getItem('dodgy:invert')"),'{"lookY":false,"lookX":true}');
want('not with the game’s',await p.evaluate("save();String(/look[XY]/.test(localStorage.getItem('dodgy:fps:settings')))"),'false');
await b.close();process.exit(bad?1:0)})()
