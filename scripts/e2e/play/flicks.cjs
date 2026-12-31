// flicks of the Run stick while sprinting, against ordinary steering, taps, and standing still
const F=s=>`(()=>{const R=stickR,X=R+40,Y=H-R-40;let now=1e4;const ev=(t,x,y)=>({pointerId:7,clientX:x,clientY:y,timeStamp:now,type:t,preventDefault(){}});
let mx,my;const down=()=>{mx=X;my=Y;pdown(ev('pointerdown',X,Y))},step1=()=>{now+=1000/60;lt=now;tick(1/60)},
move=(dx,dy,ms)=>{const n=Math.max(1,Math.round(ms/16.67)),a=mx,b=my;for(let i=1;i<=n;i++){now+=1000/60;lt=now-8;mx=a+dx*i/n;my=b+dy*i/n;pmove(ev('pointermove',mx,my));tick(1/60)}},wait=n=>{for(let i=0;i<n;i++)step1()},up=()=>pup(ev('pointerup',mx,my));
const go=()=>{S.m=S.move=null;opt.size=1;opt.mode='practice';startMatch();while(phase!=='live')tick(1/60);B.length=0;occ.fill(0);const p=P[0];p.x=40;p.y=60;P[1].x=148;P[1].y=118;P[1].safe=1e9;p.safe=1e9;view.yaw=0};
const state=()=>{const p=P[0];return p.lead?p.lead.k:p.dive>0?'dive':p.slide>0?'slide':p.prone?'prone':'none'};${s}})()`;
module.exports=[['_flicks while sprinting',F(`const o={};for(const[n,dx,dy]of[['down',0,1],['up',0,-1],['left',-1,0],['right',1,0]])for(const ms of[50,80]){go();down();move(0,-R,120);wait(80);const p=P[0],x=p.x,y=p.y;move(dx*R*1.3,dy*R*1.3,ms);step1();const k=state(),a=Math.round(Math.atan2(p.vy,p.vx)/DEG);S.fire.add(1);const s=p.stats.shots;wait(50);S.fire.clear();o[n+' '+ms]=k+', heading '+a+', went '+hyp(p.x-x,p.y-y).toFixed(0)+' ft, stance '+p.st+', shots '+(p.stats.shots-s);wait(30);const x2=p.x;wait(30);o[n+' '+ms]+=', then drifts '+Math.abs(p.x-x2).toFixed(1);up()}return o`)],
['_must not set it off',F(`const o={};const run=(n,f)=>{go();down();let k=new Set();const T=tick;f(k);o[n]=[...k].join()||'none';up()};const w=(k,n)=>{for(let i=0;i<n;i++){step1();k.add(state())}k.delete('none')};
run('start running fast',k=>{move(0,-R,40);w(k,40)});
for(const ms of[160,250,400])run('steer to the side in '+ms+' ms',k=>{move(0,-R,120);wait(70);move(R,R,ms);w(k,20)});
run('ease back to stop, 200 ms',k=>{move(0,-R,120);wait(70);move(0,R,200);w(k,20)});
run('thumb wobble',k=>{move(0,-R,120);wait(70);for(let i=0;i<10;i++){move((i%2?1:-1)*R*.4,0,50);w(k,1)}});
for(const f of[1,2,3])run('one '+f*50+' ms hang while steering',k=>{move(0,-R,120);wait(70);now+=f*50;mx+=R;my+=R*.9;pmove(ev('pointermove',mx,my));w(k,20)});
for(const[n,x,y]of[['up',0,-1],['left',-1,0],['right',1,0]])run('flick '+n+' while standing',k=>{wait(30);move(x*R,y*R,50);w(k,20)});
for(const ms of[160,250])run('back up from standing in '+ms+' ms',k=>{wait(30);move(0,R,ms);w(k,20)});
for(const ms of[90,130])run('let go of forward in '+ms+' ms, walking',k=>{move(0,-R*.5,120);wait(40);move(0,R*.5,ms);w(k,20)});

for(const ms of[110,150,200])run('strafe juke across in '+ms+' ms',k=>{move(-R,0,120);wait(40);move(R*2,0,ms);w(k,20)});run('strafe juke while shooting',k=>{S.fire.add(1);for(let i=0;i<6;i++){move((i%2?-2:i?2:1)*R,0,130);w(k,6)}S.fire.clear()});run('push from sneak to run',k=>{move(0,-R*.3,120);wait(40);move(0,-R*.65,50);w(k,20)});
go();down();now+=90;up();o.tapCrouches=P[0].low;down();now+=90;up();o.tapStands=!P[0].low;return o`)],
['_slide while just moving, any direction',F(`const o={};for(const[w,wx,wy]of[['walk forward',0,-.4],['walk back',0,.45],['strafe left',-.45,0]])for(const dg of[0,45,90,135,180,225,270,315]){go();down();move(wx*R,wy*R,120);wait(25);const p=P[0],x=p.x,y=p.y,sp=hyp(p.vx,p.vy),c=Math.sin(dg*DEG),s=-Math.cos(dg*DEG);move(c*R*1.3,s*R*1.3,60);step1();const k=state(),off=Math.abs(adiff(Math.atan2(p.vy,p.vx),dg*DEG))/DEG;wait(50);const went=hyp(p.x-x,p.y-y);step1();wait(40);const low=p.low&&p.st===1;up();now+=120;down();now+=90;up();const st=!p.low;o[w+' '+sp.toFixed(0)+' ft/s, flick '+dg]=k+' off '+off.toFixed(0)+' deg, '+went.toFixed(1)+' ft, stays low '+low+', tap stands '+st}return o`)],
['_across the stick at a sprint',F(`go();down();move(R,0,120);wait(80);move(-R*2,0,70);step1();const a=state();up();go();down();move(R,0,120);wait(80);move(0,R*1.2,60);step1();const b=state();up();return{strafingThenSnapBack:a,strafingThenDown:b}`)],
// The thumb that made a slide can spring back without starting another. A new touch can flick right away, and so can the same one once it has settled.
['_right after a slide',F(`const o={},bad=[],is=(n,got,want)=>{o[n]=got;if(got!==want)bad.push(n)};const slid=(dx,dy)=>{go();down();move(0,-R,120);wait(80);move(dx*R*1.3,dy*R*1.3,50);step1();let n=0;while(P[0].slide>0&&n++<90)step1()};const seen=n=>{let k='none';for(let i=0;i<n;i++){step1();const s=state();if(s!=='none')k=s}return k};
for(const[w,x,y]of[['right',1,0],['left',-1,0],['up',0,-1]])for(const late of[0,6,12]){slid(x,y);wait(late);const bx=X-mx,by=Y-my;move(bx*1.3,by*1.3,50);is(w+', springs back '+late+' pictures after',seen(20),'none');up()}
for(const late of[0,6,12]){slid(1,0);up();wait(late);down();move(0,R*1.2,50);is('new touch, down, '+late+' after',seen(8),'prone');up()}
for(const[w,x]of[['right',1],['left',-1]]){slid(1,0);up();step1();down();move(0,-R*.5,50);wait(14);const soon=S.slid>0;move(x*R*1.2,0,50);is('new touch, crouch walking, '+w,seen(4)+(soon?'':', too late to count'),'slide');up()}
slid(1,0);move(X-mx,Y-my,150);wait(6);move(0,-R,150);wait(90);move(R*1.3,0,50);is('same thumb, sprinting again',seen(4),'slide');up();return{...o,bad}`)]];
