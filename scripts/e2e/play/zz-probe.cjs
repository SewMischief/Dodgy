// spots: [bunker index finder, crouched]
const spots={tall:['brick',38,102,0],low:['miniwall',40,70,1]};
const S1=[];const only=process.env.K;
S1.push(['_set',`(()=>{globalThis.SC0=setCam;globalThis.side=null;setCam=(dt,al)=>{SC0(dt,al);if(side){const[x,y,z,tx,ty,tz,f]=side;const yaw=Math.atan2(ty-y,tx-x),pi=Math.atan2(tz-z,hyp(tx-x,ty-y));cam.clearViewOffset&&cam.clearViewOffset();cam.fov=f;cam.position.set(x,z,y);cam.rotation.set(pi,-yaw-HP,0);cam.updateProjectionMatrix();cam.updateMatrixWorld();cam.f=[Math.cos(yaw),Math.sin(yaw)];tpK=1}};
globalThis.goRough=(type,bx,by,cr,mode,view_)=>{side=null;opt.view3=view_===1?0:1;opt.mode='practice';opt.size=1;opt.recap=false;loadLayout(0);startMatch();while(phase!=='live')tick(1/60);HOLD=mode;const p=P[0];for(const e of P)if(e.side)e.out=e.gone=true;const b=B.filter(b=>b.type===type).sort((a,c)=>hyp(a.x-bx,a.y-by)-hyp(c.x-bx,c.y-by))[0];p.x=b.x-b.r-1;p.y=b.y;for(let i=0;i<60&&near(b.p,p.x,p.y)[0]>1.01;i++)p.x+=.05;p.vx=p.vy=0;view.yaw=0;view.pitch=0;p.a=0;p.low=!!cr;p.stay=!cr;p.auto=false;p.box=false;S.hd=1;
 const R=gl.render;gl.render=()=>{};for(let i=0;i<70;i++){p.safe=9;tick(1/60);if(i>25)draw(1/60,1)}
 if(view_===2)side=[p.x+.6,p.y+9.5,cr?3.6:4.6,p.x+.9,p.y,cr?2.3:3.2,38];if(view_===3)side=[p.x+1,p.y-9.5,cr?3.6:4.6,p.x+.9,p.y,cr?2.3:3.2,48];if(view_===4)side=[p.x+b.r*2+11,p.y+6,cr?4:5.5,p.x+.5,p.y,cr?2.6:3.6,40];
 $('hud').hidden=true;draw(1/60,1);gl.render=R;draw(1/60,1);const f=figs[0];return{b:[b.x,b.y,b.h],p:[p.x,p.y,p.st,p.ez],near:near(b.p,p.x,p.y)[0],tk:f.tk,own:hand.tk,gun:f.who.mesh.skeleton.bones[15].matrix.elements.slice(12,15)}}})()`]);
for(const[k,a]of Object.entries(spots).filter(e=>e[0]===only))for(const m of[0,1,2,3])for(const v of[1,2])S1.push([`${k}-${m}-${v}`,`goRough(${JSON.stringify(a[0])},${a[1]},${a[2]},${a[3]},${m},${v})`]);
module.exports=S1;
