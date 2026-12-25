// paint must leave along the crosshair, the barrel must point there, and the dot must show the true landing spot
const F=s=>`(()=>{${s}})()`;
module.exports=[['_aim',F(`Math.random=()=>1e-12;const out={};let worst=0,dot=0;
for(const stance of['stand','crouch','peek','strafe','forward'])for(const D of[25,60,110]){opt.help=0;opt.size=1;opt.mode='practice';startMatch();while(phase!=='live')tick(1/60);B.length=0;occ.fill(0);
 const p=P[0],e=P[1];p.safe=e.safe=1e9;p.x=20;p.y=40;e.x=149;e.y=118;e.ai.state='x';e.ai.passive=true;if(stance==='peek'){B.push(place('can',24,40,0,false));occ.fill(1)}if(stance==='crouch'){p.low=true;p.auto=false}
 S.keys=stance==='strafe'?{d:1}:stance==='forward'?{w:1}:{};S.peek=stance==='peek';view.yaw=.02;view.pitch=Math.atan2(-p.ez+1,D);for(let i=0;i<50;i++)tick(1/60);S.keys.f=1;let b=null,n=0,L=null;p.cd=0;balls=[];while(!b&&n++<60){tick(1/60);b=balls.find(q=>q.o===0)}
 if(!b){out[stance+D]='no shot';continue}S.keys={};const L0=landing(p);/* leaving angle, before the shooter's own speed is added */
 balls=[];launch(p,view.yaw,view.pitch,p.ez);b=balls[0];const vx=b.vx-p.vx,vy=b.vy-p.vy,off=Math.max(Math.abs(adiff(Math.atan2(vy,vx),view.yaw)),Math.abs(Math.atan2(b.vz,hyp(vx,vy))-view.pitch))/DEG;let last;for(let i=0;i<900&&balls.length;i++){last=[b.x,b.y,b.z];stepBalls(1/180)}
 const miss=hyp(b.x-L0.x,b.y-L0.y);worst=Math.max(worst,off);dot=Math.max(dot,miss);out[stance+' '+D]='leaves '+off.toFixed(2)+' deg off, lands '+hyp(b.x-b.ox,b.y-b.oy).toFixed(0)+' ft out, dot off by '+miss.toFixed(2)+' ft'}
out.worst=[worst.toFixed(3),dot.toFixed(2)];return out`)],
['_barrel',F(`const r={};for(const[w,h]of[[844,390],[390,763],[1180,820],[820,1180]]){innerWidth=w;innerHeight=h;resize();for(const z of[0,1]){zoomK=z;P[0].vx=P[0].vy=0;P[0].rl=0;kick=0;drawHand(P[0],.0001);hand.updateMatrixWorld();const t=[.6,1.7].map(x=>new THREE.Vector3(x,.16,0).applyMatrix4(hand.matrixWorld)),d=t[1].clone().sub(t[0]).normalize();r[w+'x'+h+(z?' zoom':'')]=[(Math.atan2(d.x,-d.z)/DEG).toFixed(1),(Math.asin(d.y)/DEG).toFixed(1)].join()+' deg'}}return r`)]];
