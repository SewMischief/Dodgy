// how everyone runs (gait.ts): real steps at every speed and any way at all, with the head, chest, and marker still downfield
const F=s=>`(()=>{${s}})()`;
const SETUP=`opt.view3=0;opt.size=1;opt.mode='practice';loadLayout(0);startMatch();while(phase!=='live')tick(1/60);pointT=9;B.length=0;occ.fill(0);const p=P[0],r={},bad=[];
const fresh=o=>{if(figs[p.bid]){scene.remove(figs[p.bid].g);figs[p.bid]=null}Object.assign(p,{x:75,y:60,vx:0,vy:0,a:0,low:false,prone:false,auto:false,stay:false,dive:0,slide:0,glide:0,rise:0,cut:0,st:0,rest:0,lx:0,ly:0,rl:0,out:false,gun:false,idle:9,hd:1,step:0,lastFire:-9,...o})};
const bone=(f,b)=>new THREE.Vector3().setFromMatrixPosition(f.who.mesh.skeleton.bones[b].matrix).applyMatrix4(f.g.matrixWorld);`;
module.exports=[
// Goldy, Dec 30: "jogging is far too bouncy.  we try to not be bouncy at all." The head stays within an inch, and a planted foot holds still.
['_smooth and no skating',F(`${SETUP}
const all=[];for(const sp of[4,7,10,14,18,23,28])for(const way of[0,45,90,-90,135,180])for(const hd of[1,-1]){const w=way*DEG;fresh({vx:Math.cos(w)*sp,vy:Math.sin(w)*sp,hd});let hi=0,lo=9,was=null,slip=0,down=0,n=0;
 for(let i=0;i<150;i++){p.lastFire=T;p.x+=p.vx/60;p.y+=p.vy/60;p.step+=sp/60;const f=pose(p,p.x,p.y,0,1/60);f.g.updateMatrixWorld();if(i<60)continue;const h=bone(f,JT.head).y;hi=Math.max(hi,h);lo=Math.min(lo,h);
  const ft=[JT.footL,JT.footR].map(b=>new THREE.Vector3(.45,-FOOT,0).applyMatrix4(f.who.mesh.skeleton.bones[b].matrix).applyMatrix4(f.g.matrixWorld));n++;if(ft.some(v=>v.y<.1))down++;
  if(was)ft.forEach((v,j)=>{if(v.y<.05&&was[j].y<.05){const d=Math.hypot(v.x-was[j].x,v.z-was[j].z)*60;all.push(d/sp);slip=Math.max(slip,d)}});was=ft}
 const k=sp+' ft/s',bob=+((hi-lo)*12).toFixed(1);r[k]=Math.max(r[k]??0,bob);if(bob>1.2)bad.push(k+' going '+way+': head bobs '+bob+' in')}
const s=all.sort((a,b)=>a-b);const mid=+s[s.length>>1].toFixed(3),most=+s[Math.floor(s.length*.95)].toFixed(3);if(mid>.05)bad.push('planted feet slip');return{'head bob, inches':r,'planted foot, share of your speed':{usual:mid,'95 in 100 are under':most},bad}`)],
// Goldy, Dec 30: "we gotta be able to run sideways while looking/shooting downfield". The real controls: hold the stick any way, aim downfield, and shoot.
['_any way, shooting downfield',F(`${SETUP}
for(const way of[0,45,90,-90,-45,135,180])for(const fire of[true,false]){const w=way*DEG;fresh({});let f;p.m&&(p.hop=200);for(let i=0;i<240;i++){p.x=75;p.y=60;step(p,{mx:Math.cos(w),my:Math.sin(w),aim:0,fire,lean:0,duck:false,go:null,slide:null},1/60);p.rl=0;p.hop=200;p.step-=0;T+=1/60;f=pose(p,p.x,p.y,p.a,1/60)}
 const m=f.who.mesh.skeleton.bones,ang=b=>{const x=new THREE.Vector3().setFromMatrixColumn(m[b].matrix,0);return Math.round(Math.atan2(x.z,x.x)/DEG)},sp=Math.round(hyp(p.vx,p.vy)),g=ang(JT.gun),h=ang(JT.pelvis);r[way+(fire?', shooting':'')]={'ft/s':sp,marker:g,hips:h};
 if(fire&&Math.abs(g)>3)bad.push(way+': the marker points '+g);if(fire&&Math.abs(way)===90&&h*Math.sign(way)<40)bad.push(way+': the hips only turn '+h);if(sp<(fire?18:28))bad.push(way+': only '+sp+' ft/s')}
return{...r,bad}`)],
// Goldy, Dec 30: "full sprint speed should have the arms pumping like normal running". Not when shooting, slower, or looking somewhere else.
['_arms pump only at a full sprint',F(`${SETUP}
const swing=(sp,way,fire,o)=>{const w=way*DEG;fresh({vx:Math.cos(w)*sp,vy:Math.sin(w)*sp,...o});let a=9,b=-9;for(let i=0;i<150;i++){if(fire)p.lastFire=T;p.step+=sp/60;const f=pose(p,75,60,0,1/60);f.g.updateMatrixWorld();if(i<70)continue;const x=bone(f,JT.gun).x-bone(f,JT.head).x;a=Math.min(a,x);b=Math.max(b,x)}return+(b-a).toFixed(2)};
for(const[n,want,...a]of[['sprint',1,28,0,0],['sprint, left-handed',1,28,0,0,{hd:-1}],['sprint, shooting',0,28,0,1],['sprint, reloading',0,28,0,0,{rl:1}],['run',0,17,0,0],['sprint sideways',0,28,90,0],['jog',0,10,0,0]]){const s=r[n]=swing(...a);if(want?s<.8:s>.2)bad.push(n+': the marker swings '+s+' ft')}
return{'how far the marker swings, ft':r,bad}`)],
// Changing your mind: any turn, stop, or flick, from any run. Nothing jumps farther between two pictures than a sprinting foot moves.
['_turns and flicks flow',F(`${SETUP}
const J=[JT.pelvis,JT.chest,JT.head,JT.gun,JT.footL,JT.footR,JT.foreL,JT.foreR],names=['hips','chest','head','marker','left foot','right foot','left forearm','right forearm'];
for(const from of[0,90,-90,135,180])for(const[n,then]of Object.entries({'turn right':90,'turn left':-90,'turn back':180,ahead:0,stop:null,dive:'dive',slide:'slide'}))for(const to of typeof then==='string'?[0,90,-90,180]:[0])for(const fire of[true,false]){const w=from*DEG;fresh({vx:Math.cos(w)*27,vy:Math.sin(w)*27});let was=null;
 for(let i=0;i<110;i++){p.x=75;p.y=60;const g=typeof then==='number'?then*DEG:null,t=to*DEG,c={mx:i<40?Math.cos(w):g===null?0:Math.cos(g),my:i<40?Math.sin(w):g===null?0:Math.sin(g),aim:0,fire:false,lean:0,duck:false,go:i===40?t:null,dive:i===40&&then==='dive',slide:i===40&&then==='slide'?t:null};step(p,c,1/60);T+=1/60;if(fire)p.lastFire=T;
  const f=pose(p,p.x,p.y,p.a,1/60);f.g.updateMatrixWorld();const at=J.map(b=>bone(f,b).sub(new THREE.Vector3(p.x,0,p.y)));if(was&&i>30)at.forEach((v,j)=>{const d=v.distanceTo(was[j]);r[names[j]]=Math.max(r[names[j]]??0,+d.toFixed(2));if(!(d<(j<3?.62:1.1)))bad.push('from '+from+', '+n+(typeof then==='string'?' '+to:'')+(fire?', shooting':'')+', picture '+(i-40)+': '+names[j]+' jumps '+d.toFixed(2))});was=at}}
return{'most between two pictures, ft':r,problems:bad.length,bad:bad.slice(0,12)}`)],
// Sprinting left puts the marker in the left hand, and right in the right. A wobble near straight ahead changes nothing, and it goes back to the hand you picked when the run ends (Goldy, Dec 30).
['_the marker follows the run',`(()=>{const o={},bad=[];opt.size=1;opt.mode='practice';loadLayout(0);startMatch();while(phase!=='live')tick(1/60);B.length=0;occ.fill(0);pointT=5;
const p=P[0],go=(deg,n,q={})=>{const s=new Set();for(let i=0;i<n;i++){step(p,{mx:Math.cos(deg*DEG),my:Math.sin(deg*DEG),aim:0,fire:false,lean:0,duck:false,slide:null,...q},1/60);s.add(handOf(p))}return[...s].join(' then ')},rest=n=>go(0,n,{mx:0,my:0});
const is=(k,got,want)=>{o[k]=got;if(got!==String(want))bad.push(k+': '+got+', not '+want)};
for(const hd of[1,-1]){const N=hd>0?'right':'left',put=()=>Object.assign(p,{x:75,y:60,vx:0,vy:0,a:0,low:false,prone:false,auto:false,stay:false,dive:0,slide:0,glide:0,rise:0,cut:0,st:0,rest:0,rl:0,rh:0,out:false,hd});
 put();is(N+' picked, straight ahead',go(0,60),hd);put();go(-90,60);is(N+' picked, left',go(-90,30),-1);is(N+' picked, left, shooting',go(-90,30,{fire:true}),-1);is(N+' picked, bent to 20 right of ahead',go(20,60),-1);let w=new Set();for(let i=0;i<12;i++)for(const x of go(i%2?-15:15,8).split(' then '))w.add(x);is(N+' picked, wobbling',[...w].join(' then '),-1);go(90,60);is(N+' picked, right',go(90,30),1);rest(60);is(N+' picked, stopped',rest(5),hd);
 put();go(-90,60);go(-90,1,{slide:-90*DEG,go:-90*DEG});is(N+' picked, sliding left',(()=>{const s=new Set();while(p.slide>0){step(p,{mx:0,my:0,aim:0,lean:0,slide:null},1/60);if(p.slide>0)s.add(handOf(p))}return[...s].join(' then ')})(),-1);put();is(N+' picked, walking left',go(-90,60,{mx:0,my:-.3}),hd)}
if(bad.length)throw Error(JSON.stringify(bad));return{...o,bad}})()`]];
