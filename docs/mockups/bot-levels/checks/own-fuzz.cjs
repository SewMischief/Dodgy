// You, by random touches: the Run stick (pushes, flicks, taps), the lean lines beside it, aiming, shooting, crouching, and the keys. Where you are, how you stand, lean, and aim, and every ball, tick by tick.
// Prints a fingerprint for each run. Live and a new head have to print the same. node scripts/e2e/play/run.cjs own-fuzz on both, then diff.
const F=(seed,third,size)=>`(()=>{const oldR=Math.random;let s=${seed};const roll=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};Math.random=roll;
let g=${seed}*7+1;const R=()=>{g=g+0x6D2B79F5|0;let t=Math.imul(g^g>>>15,1|g);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
let h=2166136261;const f=new Float64Array(1),u=new Uint32Array(f.buffer),add=x=>{f[0]=+x||0;h=Math.imul(h^u[0],16777619);h=Math.imul(h^u[1],16777619)};const n={run:0,sprint:0,slides:0,dives:0,cancels:0,prone:0,leans:0,crouch:0,balls:0};let now=1e4,id=1;
const ev=(t,i,x,y)=>({pointerId:i,clientX:x,clientY:y,timeStamp:now,type:t,preventDefault(){}});
try{Object.assign(opt,{mode:'practice',size:${size},recap:false,div:2,sound:false,race:0,otype:0});loadLayout(${seed}%6);if(typeof opt.view!=='undefined')0;S.m=S.move=null;S.keys={};clearInput();opt.view3=${third};startMatch();while(phase!=='live')tick(1/60);P[0].safe=1e9;
const rr=stickR,hx=()=>stickHome()[0]-22,hy=()=>H-rr-40;let was={},k=0;
const t1=()=>{now+=1000/60;lt=now;tick(1/60);const p=P[0];for(const v of[p.x,p.y,p.vx,p.vy,p.a,p.st,p.low,p.prone,p.slide,p.dive,p.glide,p.lx,p.ly,p.hd,p.hop,p.ez,view.yaw,balls.length])add(v);n.run+=hyp(p.vx,p.vy)>4;n.sprint+=hyp(p.vx,p.vy)>24;n.slides+=p.slide>0&&!was.s;n.dives+=p.dive>0&&!was.d;n.cancels+=p.rise>0&&!was.r;n.prone+=p.prone;n.leans+=hyp(p.lx,p.ly)>.5;n.crouch+=p.st===1;was={s:p.slide>0,d:p.dive>0,r:p.rise>0}};
while(k++<220&&phase==='live'){if(P[0].hop<20)P[0].hop=200;P[0].safe=1e9;const act=R(),L=id++,Rt=id++,a=R()*6.283,X=hx()+(R()-.5)*rr*(act>.7?4:1),Y=hy()+(R()-.5)*rr*(act>.7?4:1);
 pdown(ev('pointerdown',L,X,Y));const aim=R()<.5;let ax=W*(.6+R()*.3),ay=H*(.3+R()*.5);if(aim)pdown(ev('pointerdown',Rt,ax,ay));
 const go=(x,y,m)=>{for(let i=1;i<=m;i++){pmove(ev('pointermove',L,X+x*rr*i/m,Y+y*rr*i/m));if(aim)pmove(ev('pointermove',Rt,ax+=(R()-.5)*14,ay+=(R()-.5)*8));t1()}};
 go(Math.cos(a),act<.5?-Math.abs(Math.sin(a))-.2:Math.sin(a),6);const hold=R()*50|0;for(let i=0;i<hold;i++)t1();
 if(act<.45){const b=R()*6.283;const x0=Math.cos(a),q=2.2;for(let i=1;i<=3;i++){pmove(ev('pointermove',L,X+(x0+Math.cos(b)*q*i/3)*rr,Y+(-.8+Math.sin(b)*q*i/3)*rr));t1()}}
 pup(ev('pointerup',L,X,Y));if(aim)pup(ev('pointerup',Rt,ax,ay));if(act<.25){for(let i=0;i<4+R()*10;i++)t1();pdown(ev('pointerdown',L+9e5,X,Y));t1();pup(ev('pointerup',L+9e5,X,Y))}
 if(R()<.1)crouch();if(R()<.5){S.keys={[['w','a','s','d','q','e'][R()*6|0]]:true};}else S.keys={};if(R()<.4){S.keys.f=true;for(let i=0;i<12;i++)t1();S.keys.f=false}for(let i=0;i<R()*25;i++)t1();n.balls+=balls.length}
return{same:h>>>0,third:third(),...n}}finally{Math.random=oldR;clearInput();S.keys={};opt.view3=false;toMenu()}})()`;
module.exports=[1,2,3,4,5,6].flatMap(s=>[false,true].map(t=>['_'+s+(t?' third':' first'),F(s*131,t,s%2?1:3)]));
