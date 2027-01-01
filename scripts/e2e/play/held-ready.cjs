// Goldy, Jan 1: "if you hold the line, it should make him point the gun downfield, so he can be ready to slide out and shoot", and "it should show that in 3rd person".
// Every bunker on every layout, both sides, standing and crouched: held behind it, the marker points where you're aiming, level, and stays out of the bunker. Then you slide out and shoot at once.
module.exports = [['_held ready behind every bunker', `(()=>{const o={},bad=[],r0=gauss;gauss=()=>0;const v=new THREE.Vector3(),w=new THREE.Vector3();
for(const v3 of[1,0])for(const low0 of[0,1]){const k0=(v3?'third':'first')+(low0?' crouched':' standing');let n=0,tucked=0,notReady=0,inside=0,worst=0,tilt=0,shots=0,none=0,far=0,late=0,own=0;const by={};
for(const k of LAYOUTS.keys()){toMenu();loadLayout(k);Object.assign(opt,{size:1,mode:'practice',recap:false,help:0,view3:v3,vw1:0,race:0});startMatch();clearInput();while(phase!=='live')tick(1/60);pointT=9;const p=P[0],e=P.find(q=>q.side);e.ai.passive=true;
for(const b of B.filter(b=>b.type!=='start'))for(const s of[1,-1]){const c=coverPos(b,{x:148,y:b.y},s);if(!c)continue;const low=low0||b.h<5;
 clearInput();Object.assign(p,{x:c.x,y:c.y,x0:c.x,y0:c.y,vx:0,vy:0,lx:0,ly:0,low,st:+low,rest:+low,prone:false,stay:!low,auto:false,stayAt:[c.x,c.y],hop:200,tw:0,cr:0,sw:0,cx:false,rl:0,pst:null,pop:-1,tk:0,tin:0,lastFire:-9});S.hd=p.hd=s;view.yaw=view.pitch=0;lined=0;
 const ev=(t,d)=>{const a=leanSpot(s,d);return{pointerId:7,clientX:a[0],clientY:a[1],timeStamp:1,type:t,preventDefault(){}}},step=()=>{Object.assign(e,{x:148,y:2,vx:0,vy:0});p.safe=9;tick(1/60);draw(1/60,1)};
 pdown(ev('pointerdown',-7));for(let i=0;i<60;i++)step();n++;
 const f=figs[p.bid];if(v3&&p.tk>.5){tucked++;if(!(f.rd>.95)){notReady++;by[b.type]=(by[b.type]||0)+1}else{f.g.updateMatrixWorld();const A=barrel(px(p),py(p),p.ez),g=f.who.mesh.skeleton.bones[JT.gun].matrix,at=x=>v.set(x,.0625,0).applyMatrix4(g).applyMatrix4(f.g.matrixWorld);
  const t=at(1.87).clone(),h=at(-.3).clone(),d=t.clone().sub(h).normalize(),L=Math.cos(A.pitch);worst=Math.max(worst,Math.acos(clamp(d.dot(w.set(Math.cos(A.yaw)*L,Math.sin(A.pitch),Math.sin(A.yaw)*L)),-1,1))/DEG);tilt=Math.max(tilt,Math.abs(Math.asin(d.y)/DEG));
  for(let x=-.3;x<1.88;x+=.1){at(x);if(solid(v.x,v.z,v.y)){inside++;by['in '+b.type]=(by['in '+b.type]||0)+1;break}}}}
 // slide out, and shoot as soon as the marker has room
 if(p.tk>.5&&!low0===!low){pmove(ev('pointermove',60));let i=0;const before=balls.length;S.fire.add(8);let B0=null;for(;i<90&&!B0;i++){step();B0=balls.slice().find(q=>q.by===p.bid&&q.b<1/30)}S.fire.clear();if(B0){shots++;/* in the same picture, how far its barrel's line passes from the spot the crosshair is on: the first thing past you, looking past a bunker right by you */
  const q=hyp(B0.vx-p.vx,B0.vy-p.vy,B0.vz),u=[(B0.vx-p.vx)/q,(B0.vy-p.vy)/q,B0.vz/q],O=[B0.ox+p.vx/60,B0.oy+p.vy/60,B0.oz],C=cam.position,R=v.set(0,1-2*crossY(),.5).unproject(cam).sub(C).normalize();let t=(px(p)-C.x)*R.x+(py(p)-C.z)*R.z+1,S=null;
  for(;t<160;t+=.05){const a=[C.x+R.x*t,C.z+R.z*t,C.y+R.y*t],w=solid(...a);if(w&&near(w.p,px(p),py(p))[0]>3.2||a[2]<.9||a[0]>150||a[1]<0||a[1]>120){S=a;break}}
  if(S&&v3){const m=[0,1,2].reduce((n,i)=>n+(S[i]-O[i])*u[i],0),d=hyp(...[0,1,2].map(i=>O[i]+u[i]*m-S[i]))*12;far=Math.max(far,d);if(d>12)(o.miss=o.miss||[]).push([b.type,k,s,low?'crouched':'standing',+d.toFixed(0),S.map(a=>+a.toFixed(1))].join(' '))}late=Math.max(late,i)}else{none++;by['no shot '+b.type]=(by['no shot '+b.type]||0)+1}}
 pup(ev('pointerup',0));clearInput();balls.length=0}}
 o[k0]={tried:n,tucked,notReady,inside,offAim:+worst.toFixed(2),tilt:+tilt.toFixed(1),shots,none,firstBallInches:+far.toFixed(1),ticksToFirstBall:late,by};if(inside||worst>3||far>12||notReady||!shots)bad.push(k0)}
gauss=r0;toMenu();if(bad.length)throw Error(bad.join('; ')+JSON.stringify(o));return o})()`],
// Running, crouched, and changing direction past bunkers with Shoot down, in third person: every ball's line passes the spot under the crosshair, in the picture it shows up in
// Goldy's limit, Jan 1: 2 bad balls a match, from everyone. Only yours can go bad this way (the others don't aim by a crosshair), and a match is about 600 of yours: 11 points of 5 on 5, at 50 to 60 balls.
['_every ball on the run', `(()=>{const o={balls:0,over12:0,edge:0,worst:0,miss:[]},r0=gauss,l0=launch;gauss=()=>0;let B0=null,sd=5;const rnd=()=>{sd=sd+0x6D2B79F5|0;let t=Math.imul(sd^sd>>>15,1|sd);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};launch=(p,a,b,...r)=>{const n=balls.length;l0(p,a,b,...r);if(p===P[0]){B0=balls[n];const h=Math.cos(b);B0.at=[Math.cos(a)*h,Math.sin(a)*h,Math.sin(b)]}};const v=new THREE.Vector3();
for(let g=0;g<240;g++){toMenu();loadLayout(g%LAYOUTS.length);Object.assign(opt,{size:1,mode:'practice',recap:false,help:0,view3:1,race:0});startMatch();clearInput();while(phase!=='live')tick(1/60);pointT=9;const p=P[0],e=P.find(q=>q.side);e.ai.passive=true;let x,y,n=0;do{x=12+rnd()*110;y=8+rnd()*104}while(B.some(b=>pip(b.p,x,y)||near(b.p,x,y)[0]<1.1)&&n++<200);
 Object.assign(p,{x,y,x0:x,y0:y,vx:0,vy:0,lx:0,ly:0,low:g%3===0,stay:g%3!==0,auto:false});view.yaw=(rnd()-.5)*1.2;view.pitch=(rnd()-.5)*.08;
 for(let i=0;i<150;i++){if(i%30===0){for(const k of'wasd')S.keys[k]=false;S.keys['wad'[rnd()*3|0]]=true;if(rnd()<.5)S.keys['ad'[rnd()*2|0]]=true}S.keys.f=true;p.safe=9;p.hop=200;Object.assign(e,{x:148,y:2,vx:0,vy:0});B0=null;tick(1/60);draw(1/60,1);if(!B0)continue;const A=B0;
  // its barrel's line, without what your run carries it: from the ball in this picture back to where you are
  const d0=[A.ox+p.vx/60,A.oy+p.vy/60,A.oz],C=cam.position,sp=A.at;
  // inches from that line to the first thing past you on the line of sight px pixels beside the crosshair
  const off=dx=>{const R=v.set(2*dx/W,1-2*crossY(),.5).unproject(cam).sub(C).normalize();let t=(px(p)-C.x)*R.x+(py(p)-C.z)*R.z+1,Q=null;for(;t<160;t+=.05){const a=[C.x+R.x*t,C.z+R.z*t,C.y+R.y*t],b=solid(...a);if(b&&near(b.p,px(p),py(p))[0]>4.2||a[2]<.9||a[0]>150||a[0]<0||a[1]<0||a[1]>120){Q=a;break}if(b)break}
   if(!Q)return -1;const m=[0,1,2].reduce((n,i)=>n+(Q[i]-d0[i])*sp[i],0);return m<5?-1:hyp(...[0,1,2].map(i=>d0[i]+sp[i]*m-Q[i]))*12};
  let d=off(0);if(d<0)continue;if(d>12){ // right at a bunker's edge, either side of the edge is a fair spot
   o.edge++;for(const a of[-2,2]){const e=off(a);if(e>=0)d=Math.min(d,e)}}
  o.balls++;o.worst=Math.max(o.worst,d);if(d>12){o.over12++;if(o.miss.length<8)o.miss.push([g,i,+d.toFixed(0),[px(p),py(p)].map(a=>+a.toFixed(1))].join(' '))}}}
launch=l0;gauss=r0;clearInput();toMenu();o.worst=+o.worst.toFixed(1);o.badAMatch=+(o.over12/o.balls*600).toFixed(2);if(o.over12||o.balls<2000)throw Error(JSON.stringify(o));return o})()`]];
