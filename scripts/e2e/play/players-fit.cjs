// the players themselves: nobody sinks into the ground in any stance, and your paint leaves the end of the barrel
const F=s=>`(()=>{${s}})()`;
const LOW=`const low=w=>{w.far(0);const g=w.mesh.geometry,at=g.attributes.position,ji=g.attributes.skinIndex,jw=g.attributes.skinWeight,M=w.mesh.skeleton.bones.map((b,k)=>new THREE.Matrix4().multiplyMatrices(b.matrix,w.mesh.skeleton.boneInverses[k]).elements);let y=9;
 for(const v of new Set(g.index.array)){let h=0;for(let k=0;k<4;k++){const q=jw.getComponent(v,k);if(!q)continue;const m=M[ji.getComponent(v,k)];h+=q*(m[1]*at.getX(v)+m[5]*at.getY(v)+m[9]*at.getZ(v)+m[13])}y=Math.min(y,h)}return y};`;
module.exports=[
// Every point of the full shape, posed the way the game poses it. The hems of the pants may brush the ground, so 0.15 ft is allowed.
['_nobody sinks into the ground',F(`opt.view3=0;loadLayout(0);startMatch();const lowest={},bad=[];let looked=0;
${LOW}
const poses={standing:{},crouched:{st:1},flat:{st:2},'reloading, crouched':{st:1,rl:1},'reloading, flat':{st:2,rl:1},};
for(const[n,q]of Object.entries(poses))for(const hd of[1,-1])for(const[vx,vy]of[[0,0],[5,0],[-5,0],[0,5],[0,-5]]){if(figs[1]){scene.remove(figs[1].g);figs[1]=null}
 const e={...P[1],x:30,y:60,a:0,lx:0,ly:0,vx,vy,step:0,st:0,rl:0,dive:0,slide:0,out:0,up:1,hd,...q};for(let i=0;i<60;i++)pose(e,30,60,0,1/30);
 for(let k=0;k<(vx||vy?8:1);k++){e.step=k*1.27;pose(e,30,60,0,1/30);const y=+low(figs[1].who).toFixed(2);looked++;lowest[n]=Math.min(lowest[n]??9,y);if(y<-.15)bad.push(n+', hand '+hd+', going '+vx+','+vy+': '+y)}}
return{looked,lowest,bad}`)],
// Every dive, slide, flick down, and getting up, played through a picture at a time: nobody sinks in, and no foot, hip, or hand jumps.
// A dive's legs kick at up to 0.72 ft a picture, coming out of a real sprinting stride, and 0.74 out of a slide cancel.
['_moves flow',F(`opt.view3=0;opt.size=1;opt.mode='practice';loadLayout(0);startMatch();while(phase!=='live')tick(1/60);pointT=5;B.length=0;occ.fill(0);${LOW}
const r={},bad=[];const go={dive:{dive:true},slide:{slide:0},'slide cancel':{slide:0},'slide cancel, two taps':{slide:0},'cancel, slide again':{slide:0},'cancel, dive':{slide:0},'flick down':{prone:true},'crouched slide':{slide:0}};
for(const[n,q]of Object.entries(go))for(const sp of n==='flick down'?[0,10]:n==='crouched slide'?[0]:n==='dive'||n==='slide'?[0,3,8,16,28]:[16,28])for(const aim of[0,1.2,-1.2])for(const hd of[1,-1]){const p=P[0];Object.assign(p,{x:40,y:60,vx:sp,vy:0,a:aim,low:n==='crouched slide',prone:false,auto:false,stay:false,lead:null,dive:0,slide:0,glide:0,st:+(n==='crouched slide'),rest:0,lx:0,ly:0,rl:0,out:false,hd,step:sp*.7});
 if(figs[p.bid]){scene.remove(figs[p.bid].g);figs[p.bid]=null}let was=null;const c={mx:sp?1:0,my:0,aim,fire:false,lean:0,duck:false,go:0,slide:null};
 for(let i=0;i<150;i++){const now=i===20?{...c,mx:0,...q}:i<20?c:{...c,mx:0};if(i===100)p.prone=false;if(i===125||n==='slide cancel, two taps'&&i===32)p.low=false;if(n.includes('cancel')&&i===28)p.can=true;const again=i===42&&{'cancel, slide again':{slide:.8},'cancel, dive':{dive:true}}[n];step(p,again?{...c,mx:0,...again}:now,1/60);const w=pose(p,p.x,p.y,p.a,1/60).who,m=w.mesh.skeleton.bones;
  const g=figs[p.bid].g;g.updateMatrixWorld();const at=[0,1,5,8,11,14].map(b=>new THREE.Vector3().setFromMatrixPosition(m[b].matrix).applyMatrix4(g.matrixWorld).sub(new THREE.Vector3(p.x,0,p.y)));
  const k=n+(i<20?', running':'');if(was&&i>2){const d=Math.max(...at.map((v,j)=>v.distanceTo(was[j])));if(!(d<=(r[k]?.jump??0)))(r[k]??={jump:0,lowest:9}).jump=+d.toFixed(2);if(!(d<.76))bad.push(n+' at '+sp+', aim '+aim+', hand '+hd+', picture '+(i-20)+': jumps '+d.toFixed(2))}was=at;
  if(i>=20&&i%4===0){const y=low(w);r[k].lowest=Math.min(r[k].lowest,+y.toFixed(2));if(!(y>-.2))bad.push(n+' at '+sp+', aim '+aim+', hand '+hd+', picture '+(i-20)+': sinks '+y.toFixed(2))}}}
return{...r,problems:bad.length,bad:bad.slice(0,14)}`)],
// Where the barrel ends comes from the model, so this still checks a new marker.
['_paint leaves the barrel',F(`opt.view3=0;opt.size=1;opt.mode='practice';loadLayout(0);startMatch();while(phase!=='live')tick(1/60);const p=P[0],r={},bad=[];view.yaw=view.pitch=0;
for(const hd of[1,-1]){p.hd=hd;for(let i=0;i<30;i++)draw(1/30,1);const s=hand.who.mesh;hand.updateMatrixWorld();const at=s.geometry.attributes.position,ji=s.geometry.attributes.skinIndex,gun=s.skeleton.bones.length-1,q=[]; // the marker is the last joint
 for(let i=0;i<at.count;i++)if(ji.getX(i)===gun)q.push(new THREE.Vector3().fromBufferAttribute(at,i).applyMatrix4(s.skeleton.boneInverses[gun]));
 const far=Math.max(...q.map(v=>v.x)),end=q.filter(v=>v.x>far-.01),tip=new THREE.Vector3();for(const v of end)tip.addScaledVector(v,1/end.length);
 tip.applyMatrix4(OWNG).applyMatrix4(hand.matrixWorld).project(handC);const m=muzzle(),paint=new THREE.Vector3(p.x+3+m[0],p.ez+m[2],p.y+m[1]).project(cam),off=+hyp((paint.x-tip.x)*innerWidth/2,(paint.y-tip.y)*innerHeight/2).toFixed(1);
 r[hd>0?'right hand':'left hand']=off+' px from the end';if(off>3)bad.push([hd,off])}
return{...r,bad}`)]];
