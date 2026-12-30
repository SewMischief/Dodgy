// [AC] The joint-limit lean Goldy picked (MV-E, Dec 29). A trial, not part of the app: film.cjs runs this inside Play's own page.
// live(lat) draws the game's own pose(), and limited(lat, dt) draws the solver's. lat is how far the lean goes, in ft: + is the player's right.
(()=>{opt.view3=0;opt.size=1;opt.mode='practice';loadLayout(0);startMatch();while(phase!=='live')tick(1/60);pointT=9;requestAnimationFrame=()=>0;B.length=0;occ.fill(0);layoutG.visible=false;const q=P[0];for(const e of P)if(e!==q)e.gone=1;
globalThis.live=(lat,st)=>{Object.assign(q,{x:60,y:60,a:0,lx:0,ly:lat,vx:0,vy:0,out:false,st,low:st===1,prone:false,dive:0,slide:0,glide:0,hd:lat<0?-1:1,rl:0,step:0});for(const g of figs)if(g)g.g.visible=false;return pose(q,60,60+lat,0,1/60,{pi:0})};
globalThis.shot=(W,H,at,look,fov)=>{gl.setPixelRatio(1);gl.setSize(W,H,false);cam.clearViewOffset();cam.fov=fov;cam.aspect=W/H;cam.position.set(...at);cam.lookAt(...look);cam.updateProjectionMatrix();cam.updateMatrixWorld();gl.clear();gl.render(scene,cam);return $('c').toDataURL('image/jpeg',.92)};
return [L1,L2,L3,L4,FOOT,HIPS.map(v=>v.toArray()),SHO.map(v=>v.toArray())]})();
(()=>{const q=P[0],V=(...a)=>new THREE.Vector3(...a),HZ=.38,HY=HIPS[1].y;
// ankle, knee, hip, waist, and neck, for the foot that carries you. Each joint has the bend a real one has, in degrees: [side], [ahead/back]
const D=Math.PI/180,LIM=[[[-22,22],[-35,5]],[[0,0],[0,130]],[[-22,22],[-80,15]],[[-22,22],[-30,8]]];
globalThis.LIMITS=LIM;
const b=Array.from({length:7},()=>new THREE.Bone()),root=new THREE.Group();root.add(b[0]);b[0].add(b[1]);b[1].add(b[2]);b[2].add(b[3]);b[3].add(b[4]);root.add(b[5]);
b[1].position.y=L4;b[2].position.y=L3;b[4].position.y=2;
const lim=i=>({index:i,rotationMin:V(LIM[i][0][0]*D,0,LIM[i][1][0]*D),rotationMax:V(LIM[i][0][1]*D,0,LIM[i][1][1]*D)});
const ik=[{target:5,effector:4,links:[lim(3),lim(2),lim(1),lim(0)],iteration:12,maxAngle:.2}],solver=new CCDIKSolver({skeleton:{bones:b}},ik);
const S={feet:[[-.18,-.5],[.3,.5]],lift:[0,0]};let last=null;globalThis.cost=[0,0];
globalThis.limited=(lat,dt)=>{Object.assign(q,{x:60,y:60,a:0,lx:0,ly:0,hd:lat<-.05?-1:lat>.05?1:q.hd,st:0,out:false});for(const g of figs)if(g)g.g.visible=false;const F=fig(q),w=F.who;F.g.visible=true;F.g.position.set(60,0,60);F.g.rotation.set(0,0,0);w.far(0);w.out(false);F.hd2=(F.hd2??1)+(q.hd-(F.hd2??1))*(1-Math.exp(-dt*10));
 const s=lat>=0?1:0,g=s?1:-1,need=Math.max(0,Math.abs(lat)-1.35);// farther than the joints allow: the foot steps out
 for(const k of[0,1]){const z=(k?1:-1)*(.5+(k===s?need:0)),f=S.feet[k],d=z-f[1];f[1]+=d*(1-Math.exp(-dt*11));S.lift[k]=Math.min(.35,Math.abs(d)*.45)}
 const f=S.feet[s];const t0=performance.now();b[0].position.set(f[0],FOOT,f[1]);b[0].rotation.set(0,0,-.2);b[1].rotation.set(0,0,.42);b[2].rotation.set(0,0,-.38);b[3].rotation.set(0,0,0);b[3].position.set(0,0,-g*HZ);b[5].position.set(.28,4.95-.1*lat*lat*.5,lat);root.updateMatrixWorld(true);solver.update();cost[0]+=performance.now()-t0;cost[1]++;root.updateMatrixWorld(true);
 const hip=V().setFromMatrixPosition(b[3].matrixWorld),nk=V().setFromMatrixPosition(b[4].matrixWorld),pu=V(0,1,0).transformDirection(b[2].matrixWorld);const bl=Math.min(1,Math.abs(lat)/.9),kk=1-bl*bl*(3-2*bl);hip.lerp(V(0,2.98,0),kk);nk.lerp(V(.26,4.95,0),kk);pu.lerp(V(.13,1,0),kk);const now=[hip,nk,pu];if(last)for(let i=0;i<3;i++)now[i].lerpVectors(last[i],now[i],1-Math.exp(-dt*18));last=now.map(v=>v.clone());const [h,n,u]=now;
 w.set(JT.pelvis,h.toArray(),u.toArray(),[1,0,.0]);const up=n.clone().sub(h).normalize();const nn=h.clone().addScaledVector(up,2);w.set(JT.chest,h.toArray(),up.toArray(),[1,0,.12*F.hd2]);
 const roll=clamp(Math.atan2(up.z,up.y)*.45,-.35,.35);mH.makeRotationFromEuler(eu.set(roll,0,0,'XYZ')).setPosition(nn.x+.24,nn.y+.19,nn.z+roll*.2);w.place(JT.head,mH);
 mG.makeRotationFromEuler(eu.set(roll*.5,0,0,'XYZ')).setPosition(nn.x+1.02,nn.y-.1,nn.z+.2*F.hd2);w.place(JT.gun,mG);
 const R1=F.hd2>0?1:0;for(const k of[0,1]){const e=k?1:-1,hnd=hold(w,!!k,k===R1?'grip':'fore',mG);limb(w,k?JT.armR:JT.armL,k?JT.foreR:JT.foreL,w.carry(JT.chest,SHO[k]),hnd,L1,L2,-.12,-1,e*.62);const ft=[S.feet[k][0],FOOT+S.lift[k],S.feet[k][1]];limb(w,k?JT.thighR:JT.thighL,k?JT.shinR:JT.shinL,w.carry(JT.pelvis,HIPS[k]),ft,L3,L4,1,.25,e*.2,.22);mH.makeRotationFromEuler(eu.set(0,-e*.2,0)).setPosition(...ft);w.place(k?JT.footR:JT.footL,mH)}
 F.sh.scale.set(1.7,.8,1);F.sh.position.x=0;F.sh.position.z=h.z*.6;F.sh.rotation.z=0;return[h.toArray(),n.toArray(),b.slice(0,4).map(x=>[x.rotation.x,x.rotation.z].map(v=>Math.round(v/D)))]}})()
