// Flicks of the Run stick, against ordinary steering, taps, letting go, and standing still.
// Goldy, Dec 31: flick up and let go to dive, to the side or a bit down to slide, the way you were already pushing, and never back against it. Everything has to come off the stick, so a full push always runs.
const F=s=>`(()=>{const R=stickR,X=stickHome()[0]-22,Y=H-R-40;let now=1e4;const ev=(t,x,y)=>({pointerId:7,clientX:x,clientY:y,timeStamp:now,type:t,preventDefault(){}});
let mx,my;const down=()=>{mx=X;my=Y;pdown(ev('pointerdown',X,Y))},step1=()=>{now+=1000/60;lt=now;tick(1/60)},
move=(dx,dy,ms)=>{const n=Math.max(1,Math.round(ms/16.67)),a=mx,b=my;for(let i=1;i<=n;i++){now+=1000/60;lt=now-8;mx=a+dx*i/n;my=b+dy*i/n;pmove(ev('pointermove',mx,my));tick(1/60)}},wait=n=>{for(let i=0;i<n;i++)step1()},up=()=>pup(ev('pointerup',mx,my));
const go=()=>{S.m=S.move=null;opt.size=1;opt.mode='practice';startMatch();while(phase!=='live')tick(1/60);B.length=0;occ.fill(0);const p=P[0];p.x=40;p.y=60;P[1].x=148;P[1].y=118;P[1].safe=1e9;p.safe=1e9;view.yaw=0};
const state=()=>{const p=P[0];return p.lead?p.lead.k:p.dive>0?'dive':p.slide>0?'slide':p.prone?'prone':'none'};const o={},bad=[],ok=(n,v,why)=>{o[n]=why??v;if(!v)bad.push(n)},deg=()=>Math.round(Math.atan2(P[0].vy,P[0].vx)/DEG),is=(n,got,want)=>ok(n,got===want,got),seen=k=>{let r='none';for(let i=0;i<k;i++){step1();if(state()!=='none')r=state()}return r};${s};return{...o,bad}})()`;
module.exports=[['_flick at a sprint, and let go',F(`const hold={right:[1,0,90],left:[-1,0,-90],forward:[0,-1,0],back:[0,1,180],'ahead right':[.7,-.7,45]};
const ways={up:[0,-1,'dive'],'up right':[.7,-.7,'dive'],'up left':[-.7,-.7,'dive'],right:[1,0,'slide'],left:[-1,0,'slide'],'a bit down right':[.95,.3,'slide'],'a bit down left':[-.95,.3,'slide'],down:[0,1,'slide']};
for(const[h,[hx,hy,to]]of Object.entries(hold))for(const[n,[x,y,want]]of Object.entries(ways))for(const ms of[50,80])for(const fire of[false,true])for(const yaw of[0,2]){const dot=(hx*x+hy*y)/hyp(hx,hy)/hyp(x,y);go();view.yaw=yaw;P[0].x=75;if(fire)S.fire.add(1);down();move(hx*R,hy*R,120);wait(80);move(x*R,y*R,ms);up();const got=seen(2),off=Math.abs(adiff(Math.atan2(P[0].vy,P[0].vx),yaw+to*DEG))/DEG;S.fire.clear();const w=dot<-.36?'none':want,k='running '+h+', flick '+n;
ok(k+' '+[ms,fire?'shooting':'',yaw].join(' '),got===w&&(w==='none'||off<3),got+', off by '+off.toFixed(0));if(!bad.length){delete o[k+' '+[ms,fire?'shooting':'',yaw].join(' ')];o[k]=got}}
// a short flick farther out counts too, because there isn't much room left there
for(const[n,x,y,want]of[['up right',.35,-.35,'dive'],['right',.5,0,'slide']]){go();down();move(R,0,120);wait(80);move(x*R,y*R,34);up();is('a short one farther '+n,seen(2),want)}`)],
['_must not set it off',F(`const w=(k,n)=>{for(let i=0;i<n;i++){step1();k.add(state())}k.delete('none')},run=(n,f)=>{go();down();let k=new Set();f(k);up();w(k,20);is(n,[...k].join()||'none','none')};
run('start running fast',k=>{move(0,-R,40);w(k,40)});
for(const ms of[160,250,400])run('steer to the side in '+ms+' ms',k=>{move(0,-R,120);wait(70);move(R,R,ms);w(k,20)});
run('ease back to stop, 200 ms',k=>{move(0,-R,120);wait(70);move(0,R,200);w(k,20)});
run('thumb wobble',k=>{move(0,-R,120);wait(70);for(let i=0;i<10;i++){move((i%2?1:-1)*R*.4,0,50);w(k,1)}});
for(const f of[1,2,3])run('one '+f*50+' ms hang while steering',k=>{move(0,-R,120);wait(70);now+=f*50;mx+=R;my+=R*.9;pmove(ev('pointermove',mx,my));w(k,20)});
for(const[n,x,y]of[['up',0,-1],['left',-1,0],['right',1,0]])run('flick '+n+' while standing',k=>{wait(30);move(x*R,y*R,50);w(k,20)});
for(const ms of[160,250])run('back up from standing in '+ms+' ms',k=>{wait(30);move(0,R,ms);w(k,20)});
for(const ms of[90,130])run('let go of forward in '+ms+' ms, walking',k=>{move(0,-R*.5,120);wait(40);move(0,R*.5,ms);w(k,20)});

for(const ms of[110,150,200])run('strafe juke across in '+ms+' ms',k=>{move(-R,0,120);wait(40);move(R*2,0,ms);w(k,20)});run('strafe juke while shooting',k=>{S.fire.add(1);for(let i=0;i<6;i++){move((i%2?-2:i?2:1)*R,0,130);w(k,6)}S.fire.clear()});run('push from sneak to run',k=>{move(0,-R*.3,120);wait(40);move(0,-R*.65,50);w(k,20)});
// A thumb that comes off while it turns, eases, or snaps back was only letting go
for(const[n,x,y]of[['forward',0,-1],['right',1,0],['left',-1,0],['back',0,1]]){for(const ms of[50,80,130]){run('sprint '+n+', let go of the stick in '+ms+' ms',k=>{move(x*R,y*R,120);wait(80);move(-x*R,-y*R,ms)});run('sprint '+n+', snap back the other way in '+ms+' ms',k=>{move(x*R,y*R,120);wait(80);move(-x*R*2,-y*R*2,ms)})}
run('sprint '+n+', hard turn, and off',k=>{move(x*R,y*R,120);wait(80);move(-x*R+Math.abs(y)*R,-y*R-Math.abs(x)*R,60)});run('sprint '+n+', then push farther and hold',k=>{move(x*R,y*R,120);wait(80);move(x*R,y*R,50);w(k,20)});run('sprint '+n+', and just lift',k=>{move(x*R,y*R,120);wait(80);move(x*3,y*3,16)})}
go();down();now+=90;up();ok('tap crouches',P[0].low);down();now+=90;up();ok('tap stands',!P[0].low)`)],
['_from a slow walk, the way you flick',F(`for(const[w,wx,wy]of[['walk forward',0,-.4],['walk back',0,.45],['strafe left',-.45,0]])for(const dg of[0,45,90,135,180,225,270,315]){go();down();move(wx*R,wy*R,120);wait(25);const p=P[0],sp=hyp(p.vx,p.vy),c=Math.sin(dg*DEG),s=-Math.cos(dg*DEG),dot=(c*wx+s*wy)/hyp(wx,wy);move(c*R*1.3,s*R*1.3,60);up();step1();const k=state(),off=Math.abs(adiff(Math.atan2(p.vy,p.vx),dg*DEG))/DEG;ok(w+' '+sp.toFixed(0)+' ft/s, flick '+dg,dot<-.36?k==='none'||k==='prone'&&dg===180:dot>.3?k===([0,45,315].includes(dg)?'dive':'slide')&&off<30:true,k+' off by '+off.toFixed(0))}`)],
// A new touch can flick again right away, and a full push after a slide sprints
['_right after a slide',F(`const slid=()=>{go();down();move(0,-R,120);wait(80);move(R*1.3,0,50);up();step1();let n=0;while(P[0].slide>0&&n++<90)step1()};
for(const late of[0,6,12]){slid();wait(late);down();move(0,R*1.2,50);up();is('flick down, '+late+' after',seen(8),'prone');slid();wait(late);down();move(R*1.2,0,50);up();is('flick right, '+late+' after',seen(8),'slide');slid();wait(late);down();move(0,-R,80);wait(60);ok('full push, '+late+' after',!P[0].low&&P[0].vx>20,P[0].vx.toFixed(0)+' ft/s');up()}`)]];
