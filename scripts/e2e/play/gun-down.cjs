// Goldy, Jan 1: "maybe auto-sprint, and slow down to 80% when the gun is up?", "default sprint first, but stay gun up (and 80%) if I start shooting", and it's a sprint again once
// you've let go of the stick. All through the real controls: a thumb, the keys, and a pretend controller. 24 ft/s is 80% of a sprint.
const F=s=>`(()=>{const o={},bad=[],r=v=>+v.toFixed(1),p=()=>P[0],sp=()=>r(hyp(P[0].vx,P[0].vy));
const G={id:'Xbox',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};let way='keys',t=pad.t+16,now=1e4;
const go=(q={})=>{toMenu();Object.assign(opt,{size:1,mode:'practice',prac:'still',view3:1,gunrun:0,recap:false,snap:true,pr:2},q);loadLayout(0);startMatch();while(phase!=='live')tick(1/60);clearInput();pointT=9;B.length=0;occ.fill(0);Object.assign(P[1],{x:148,y:2});Object.assign(P[0],{x:10,y:60,hop:200,box:false,low:false,st:0,stay:true});view.yaw=view.pitch=0;wait(20)};
const wait=(n,f)=>{for(let i=0;i<n;i++){now+=1000/60;t+=1000/60;lt=now;if(way==='pad')padStep(t);for(const q of P)q.safe=9;if(P[0].x>110)P[0].x=10;P[0].hop=200;tick(1/60);f&&f(i)}};
const ev=(k,x,y)=>({pointerId:7,clientX:x,clientY:y,timeStamp:now,type:k,preventDefault(){}}),h=()=>stickHome();
// push: 1 is all the way, .5 half, and 0 lets go. shoot: the trigger, down or up
const push=k=>{if(way==='keys')S.keys={...S.keys,w:k>0,shift:k>0&&k<1};else if(way==='pad')G.axes[1]=-k;else{if(S.m)pup(ev('pointerup',S.m.x,S.m.y));if(k){pdown(ev('pointerdown',...h()));for(let i=1;i<=4;i++)pmove(ev('pointermove',h()[0],h()[1]-stickR*.9*k*i/4))}}};
const shoot=on=>{if(way==='pad')G.buttons[7]={pressed:on,value:+on};else S.keys={...S.keys,f:on}};
const is=(k,got,lo,hi=lo)=>{o[k]=got;if(!(got>=lo&&got<=hi))bad.push(k+': '+got+', not '+(lo===hi?lo:lo+' to '+hi))};
const pumps=()=>figs[P[0].bid].run.pump,show=n=>wait(n,()=>{const q=P[0];pose(q,q.x,q.y,q.a,1/60)});
${s};return{...o,bad}})()`;
const WAYS=`for(way of['thumb','keys','pad']){navigator.getGamepads=way==='pad'?()=>[G]:()=>[];const n=way+', ';`;
module.exports=[
['_sprint, shoot, let go',F(`${WAYS}
go();push(1);wait(330);is(n+'push',sp(),29,30.1);shoot(true);wait(40);is(n+'shooting',sp(),23,24.1);shoot(false);wait(150);is(n+'2.5 s after the last shot',sp(),23,24.1);push(0);wait(6);push(1);wait(300);is(n+'off the stick for .1 s',sp(),23,24.1);
push(0);wait(15);push(1);wait(330);is(n+'let go, then push',sp(),29,30.1);push(0);wait(60);shoot(true);wait(20);shoot(false);wait(3);push(1);wait(330);is(n+'a shot standing still, then push',sp(),29,30.1);push(0);wait(60);shoot(true);wait(20);push(1);wait(300);shoot(false);wait(300);is(n+'shooting as you set off',sp(),23,24.1);push(0);shoot(false);wait(30)}`)],
['_start running with gun up',F(`${WAYS}go({gunrun:1});let top=0;push(1);wait(330,()=>top=Math.max(top,sp()));is(n+'fastest',top,23,24.1);push(0);wait(30);top=0;push(1);wait(330,()=>top=Math.max(top,sp()));is(n+'next push',top,23,24.1);push(0);wait(30)}`)],
['_what stays the same',F(`way='keys';go();P[0].low=true;P[0].st=P[0].rest=1;push(1);wait(300);is('crouched',sp(),8,8.6);push(0);wait(20);go();push(.5);wait(300);is('half push',sp(),14,15.1);push(0);wait(20);go();S.zoom=true;push(1);wait(330);is('zoomed in',sp(),29,30.1);push(0);S.zoom=false;
// the computer's players slow down only while they shoot
go();const q=P[1],C={mx:-1,my:0,aim:Math.PI,lean:0,duck:false,fire:true};Object.assign(q,{x:140,y:60,vx:0,vy:0,low:false,st:0,hop:200});q.ai.sp=1;for(let i=0;i<330;i++){q.x=60;step(q,C,1/60)}is('an opp shooting',r(hyp(q.vx,q.vy)),23,24.1);q.x=140;for(let i=0;i<330;i++){q.x=60;step(q,{...C,fire:false},1/60)}is('an opp after',r(hyp(q.vx,q.vy)),29,30.1)`)],
['_the gun',F(`way='keys';go();show(20);push(1);show(20);is('down .33 s after you push',+pumps().toFixed(2),.6,1);show(40);is('down at a sprint',+pumps().toFixed(2),.95,1);shoot(true);show(12);is('up to shoot',+pumps().toFixed(2),0,.06);shoot(false);show(120);is('still up 2 s later',+pumps().toFixed(2),0,.02);
// the replay shows what you did
const sn=snap().p[0];is('the replay knows',+!!sn.gun,1);push(0);show(30);push(1);show(60);is('down on the next push',+pumps().toFixed(2),.95,1);const f=snap().p[0],was=[P[0].gun,P[0].full];figs[f.bid].run.pump=0;for(let i=0;i<60;i++){f.step+=.5;pose(f,f.x,f.y,f.a,1/60)}is('down in the replay',+pumps().toFixed(2),.95,1);Object.assign(sn,{shot:9});for(let i=0;i<60;i++){sn.step+=.4;pose(sn,sn.x,sn.y,sn.a,1/60)}is('up in the replay',+pumps().toFixed(2),0,.05);
push(0);show(40);push(.5);show(90);is('up at a jog',+pumps().toFixed(2),0,.02);push(0);go({gunrun:1});show(20);push(1);show(90);is('up with Gun up picked',+pumps().toFixed(2),0,.02);push(0)`)],
// Nothing about the gun moves where you aim
['_the crosshair stays put',F(`way='keys';for(const view3 of[0,1]){go({view3});view.yaw=.1;view.pitch=.02;let off=0;const see=()=>off=Math.max(off,Math.abs(view.yaw-.1),Math.abs(view.pitch-.02)),y0=crossY();push(1);wait(40,see);shoot(true);wait(30,see);shoot(false);wait(60,see);push(0);wait(30,see);push(1);wait(40,see);push(0);is((view3?'third':'first')+' person',off+Math.abs(crossY()-y0),0)}`)],
['_the setting',F(`opt.gunrun=0;toMenu();menu();const b=v=>document.querySelector('#segs3 [data-k=gunrun][data-v="'+v+'"]');is('starts on Gun down',+(b(0).getAttribute('aria-pressed')==='true'),1);b(1).click();is('tap Gun up',opt.gunrun,1);is('saved',JSON.parse(localStorage.getItem('dodgy:fps:settings')).gunrun,1);b(0).click();is('back',opt.gunrun,0);go();setPause(true);setCard();document.querySelector('#card [data-k=gunrun][data-v="1"]').click();is('while paused too',opt.gunrun,1);setPause(false);opt.gunrun=0;save()`)]];
