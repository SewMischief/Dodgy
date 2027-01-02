// mockup only: the start line-up, posed on top of the game's own players
const V=(x,y,z)=>new THREE.Vector3(x,y,z),RC=new THREE.Raycaster();layoutG.updateMatrixWorld(true);
let CX=1.2;const CZ=60; // the box's middle; 148.8 for theirs, with th turned half way round
const rest=(()=>{const g=fig(P[0]).who.mesh.geometry,pos=g.getAttribute('position'),si=g.getAttribute('skinIndex'),inv=fig(P[0]).who.mesh.skeleton.boneInverses[15],o=[];for(let i=0;i<pos.count;i++)if(si.getX(i)===15)o.push(V().fromBufferAttribute(pos,i).applyMatrix4(inv));return o})();
// just the start box's own triangles, so the rays are quick
const BOXES={},boxMesh=()=>BOXES[CX]??=(()=>{const o=[],v=[V(),V(),V()];layoutG.traverse(m=>{if(!m.isMesh||m.isInstancedMesh)return;const p=m.geometry.getAttribute('position'),ix=m.geometry.index,n=ix?ix.count:p.count;for(let i=0;i<n;i+=3){v.forEach((q,k)=>q.fromBufferAttribute(p,ix?ix.getX(i+k):i+k).applyMatrix4(m.matrixWorld));if(v.every(q=>Math.abs(q.x-CX)<1.8&&Math.abs(q.z-CZ)<4.6))v.forEach(q=>o.push(q.x,q.y,q.z))}});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(o,3));return new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}))})();
const frameOf=c=>new THREE.Matrix4().makeRotationY(c.th).setPosition(CX,0,CZ);
const faceOf=C=>{const d=V(-1,0,0).transformDirection(C),Ci=C.clone().invert();return(y,z)=>{RC.set(V(7.5,y,z).applyMatrix4(C),d);RC.far=12;const h=RC.intersectObject(boxMesh());return h.length?h[0].point.clone().applyMatrix4(Ci).x:-99}};
globalThis.solveStart=(CFG,theirs)=>CFG.map(c=>{CX=theirs?148.8:1.2;if(theirs)c={...c,th:c.th+Math.PI};const C=frameOf(c),face=faceOf(C),F0=face(c.ty,c.tz),a=c.turn;
 const fm=new THREE.Matrix4().makeRotationY(-a).setPosition(F0+c.out,0,c.z),inv=fm.clone().invert();
 const L=Math.hypot(1.832,.0625),dx=c.gx,dz=c.gz-c.tz,gy=c.ty+Math.sqrt(L*L-dx*dx-dz*dz),tip=V(F0,c.ty,c.tz),grip=V(F0+dx,gy,c.gz);
 const X=tip.clone().sub(grip).normalize(),hx=c.hop??a*.6,Y=V(Math.cos(hx),0,Math.sin(hx));Y.addScaledVector(X,-Y.dot(X)).normalize();const Z=V().crossVectors(X,Y),G=new THREE.Matrix4().makeBasis(X,Y,Z);G.setPosition(tip.clone().sub(V(1.832,.0625,0).applyMatrix4(G)));
 let gap=9;for(let k=0;k<4;k++){let m=9;for(let i=0;i<rest.length;i+=3){const q=rest[i].clone().applyMatrix4(G);if(q.y<0||q.y>4.2)continue;const g=q.x-face(q.y,q.z);if(g<m)m=g}G.elements[12]-=m;gap=m}
 const w=C.clone().multiply(fm),e=w.elements;return{c,a,world:w,mg:inv.clone().multiply(G),at:[e[12],e[14]],yaw:Math.atan2(e[2],e[0]),gap}});
// c.load 0..1 sinks them onto their legs, br is breathing
globalThis.poseStart=(f,S,load,br)=>{const c=S.c,w=f.who,R=c.hand,mg=S.mg,H=c.hip-load*.07+br*.015,ln=c.lean+load*.08+br*.012,cy0=c.cy??.45;
 const q0=R?1:-1,sl=Math.sin(ln),cl=Math.cos(ln),hip=[0,H,0],nk=[sl*2,H+cl*2,c.side||0],pt=ln*.6,hy=c.hy??.25;
 w.set(JT.pelvis,hip,[Math.sin(pt),Math.cos(pt),0],[Math.cos(pt),-Math.sin(pt),q0*hy]);w.set(JT.chest,hip,[nk[0]-hip[0],nk[1]-hip[1],nk[2]-hip[2]],[cl*Math.cos(cy0),-sl*Math.cos(cy0),q0*Math.sin(cy0)]);
 const lk=c.look||0;w.place(JT.head,new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0,-lk,c.nod??-.05,'YZX')).setPosition(nk[0]+.1+.14*Math.cos(lk),nk[1]+.19,nk[2]+.14*Math.sin(lk)));
 w.place(JT.gun,mg);const row=[];
 for(const s of[0,1]){const q=s?1:-1,mine=!!s===R,z=s?.5:-.5;
  const h=mine?hold(w,!!s,'grip',mg):putHand(w,!!s,handAt([nk[0]+c.free[0],nk[1]+c.free[1],nk[2]+q*c.free[2]],c.ff||[.75,-.1,-.35*q],[-.2,-.25,-q]));
  const sh=w.carry(JT.chest,SHO[s]);if(mine)row.push('arm '+(Math.hypot(...[0,1,2].map(i=>h[i]-sh[i]))/(L1+L2)).toFixed(2));
  limb(w,s?JT.armR:JT.armL,s?JT.foreR:JT.foreL,sh,h,L1,L2,...(mine?(c.el||[-1,-.35,.6]).map((v,i)=>i===2?v*q:v):[-.6,-.9,q*.7]));
  const to=mine?c.bf:c.ff2,tp=mine?c.tipb:0,ft=[to[0],FOOT+(tp<0?-Math.sin(tp)*.58:0),q*to[1]],hp=w.carry(JT.pelvis,HIPS[s]);row.push('leg '+(Math.hypot(...[0,1,2].map(i=>ft[i]-hp[i]))/(L3+L4)).toFixed(2));
  limb(w,s?JT.thighR:JT.thighL,s?JT.shinR:JT.shinL,hp,ft,L3,L4,1,.1,q*.3,.22);
  w.place(s?JT.footR:JT.footL,new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0,-q*.15,tp,'YXZ')).setPosition(...ft))}
 return row.join(' ')};
// world verts of a player, for checking overlaps
globalThis.vertsOf=f=>{f.g.updateMatrixWorld(true);const m=f.who.mesh,ps=m.geometry.getAttribute('position'),si=m.geometry.getAttribute('skinIndex'),M=m.skeleton.bones.map((b,j)=>f.g.matrixWorld.clone().multiply(b.matrix).multiply(m.skeleton.boneInverses[j])),o=[];for(let j=0;j<ps.count;j+=2){const v=V().fromBufferAttribute(ps,j).applyMatrix4(M[si.getX(j)]);o.push([v.x,v.y,v.z,si.getX(j)])}return o};
// how many 2 inch cubes two players both have skin in, and the closest they come, in inches
globalThis.clash=(A,B)=>{const K=v=>Math.floor(v[0]*6)+','+Math.floor(v[1]*6)+','+Math.floor(v[2]*6),s=new Set(A.map(K)),t=new Set(B.map(K));let n=0;for(const k of t)if(s.has(k))n++;return n};
0
