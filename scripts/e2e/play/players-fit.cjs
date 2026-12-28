// the players themselves: nobody sinks into the ground in any stance, and your paint leaves the end of the barrel
const F=s=>`(()=>{${s}})()`;
module.exports=[
// Every point of the full shape, posed the way the game poses it. The hems of the pants may brush the ground, so 0.15 ft is allowed.
['_nobody sinks into the ground',F(`opt.view3=0;loadLayout(0);startMatch();const lowest={},bad=[];let looked=0;
const low=w=>{w.far(0);const g=w.mesh.geometry,at=g.attributes.position,ji=g.attributes.skinIndex,jw=g.attributes.skinWeight,M=w.mesh.skeleton.bones.map((b,k)=>new THREE.Matrix4().multiplyMatrices(b.matrix,w.mesh.skeleton.boneInverses[k]).elements);let y=9;
 for(const v of new Set(g.index.array)){let h=0;for(let k=0;k<4;k++){const q=jw.getComponent(v,k);if(!q)continue;const m=M[ji.getComponent(v,k)];h+=q*(m[1]*at.getX(v)+m[5]*at.getY(v)+m[9]*at.getZ(v)+m[13])}y=Math.min(y,h)}return y};
const poses={standing:{},crouched:{st:1},flat:{st:2},'reloading, crouched':{st:1,rl:1},'reloading, flat':{st:2,rl:1},sliding:{slide:1},diving:{st:2,dive:1}};
for(const[n,q]of Object.entries(poses))for(const hd of[1,-1])for(const[vx,vy]of[[0,0],[5,0],[-5,0],[0,5],[0,-5]]){if(figs[1]){scene.remove(figs[1].g);figs[1]=null}
 const e={...P[1],x:30,y:60,a:0,lx:0,ly:0,vx,vy,step:0,st:0,rl:0,dive:0,slide:0,out:0,up:1,hd,...q};for(let i=0;i<60;i++)pose(e,30,60,0,1/30);
 for(let k=0;k<(vx||vy?8:1);k++){e.step=k*1.27;pose(e,30,60,0,1/30);const y=+low(figs[1].who).toFixed(2);looked++;lowest[n]=Math.min(lowest[n]??9,y);if(y<-.15)bad.push(n+', hand '+hd+', going '+vx+','+vy+': '+y)}}
return{looked,lowest,bad}`)],
// Where the barrel ends comes from the model, so this still checks a new marker.
['_paint leaves the barrel',F(`opt.view3=0;opt.size=1;opt.mode='practice';loadLayout(0);startMatch();while(phase!=='live')tick(1/60);const p=P[0],r={},bad=[];view.yaw=view.pitch=0;
for(const hd of[1,-1]){p.hd=hd;for(let i=0;i<30;i++)draw(1/30,1);let s;hand.traverse(o=>{if(o.isSkinnedMesh)s=o});hand.updateMatrixWorld();const at=s.geometry.attributes.position,ji=s.geometry.attributes.skinIndex,gun=s.skeleton.bones.length-1,q=[]; // the marker is the last joint
 for(let i=0;i<at.count;i++)if(ji.getX(i)===gun)q.push(new THREE.Vector3().fromBufferAttribute(at,i).applyMatrix4(s.skeleton.boneInverses[gun]));
 const far=Math.max(...q.map(v=>v.x)),end=q.filter(v=>v.x>far-.01),tip=new THREE.Vector3();for(const v of end)tip.addScaledVector(v,1/end.length);
 tip.applyMatrix4(hand.matrixWorld).project(handC);const m=muzzle(),paint=new THREE.Vector3(p.x+3+m[0],p.ez+m[2],p.y+m[1]).project(cam),off=+hyp((paint.x-tip.x)*innerWidth/2,(paint.y-tip.y)*innerHeight/2).toFixed(1);
 r[hd>0?'right hand':'left hand']=off+' px from the end';if(off>3)bad.push([hd,off])}
return{...r,bad}`)]];
