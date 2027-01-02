// Goldy, Jan 1: "players of all height should be able to hide under the height of all bunkers naturally, as players do. then if they're tall enough, they can shoot over bunkers.
// some players are too short to shoot over bunkers like the brick." Everyone, at the three heights you can set, down behind every bunker that's low enough to kneel at, and then up as far as the line above Run goes.
module.exports = [
  // Held under the line, the marker is up, level, out of the bunker, and under the top of it, and so is your head (Goldy, Jan 1: "it should make him point the gun downfield")
  ['_level, and nothing shows', `(()=>{const bad=[],kinds=new Set(),v=new THREE.Vector3(),o={};toMenu();Object.assign(opt,{mode:'practice',size:1,recap:false,view3:1,sideLean:true});
   for(let L=0;L<LAYOUTS.length;L++){loadLayout(L);for(const b of B){if(kinds.has(b.type)||b.h>=5.7||b.h<3.4||b.type==='start'||b.x>75)continue;kinds.add(b.type);
    for(const ft of[5,5.5,6,6.33])for(const hd of[1,-1]){loadLayout(L);startMatch();while(phase!=='live')tick(1/60);pointT=9;const p=P[0];P.find(q=>q.side).ai.passive=true;let x=b.x-b.r-3;while(!solid(x+1.05,b.y,.6)&&x<b.x)x+=.05;
     Object.assign(p,{x,y:b.y,x0:x,y0:b.y,low:true,st:1,rest:1,hd,tall:ft/6});S.hd=hd;view.yaw=view.pitch=0;const[X,Y]=stickHome(),e={pointerId:7,clientX:X,clientY:Y-topBar()+6,timeStamp:1,type:'pointerdown',preventDefault(){}},run=n=>{for(let i=0;i<n;i++){Object.assign(P.find(q=>q.side),{x:148,y:2});p.safe=9;tick(1/60);draw(1/60,1)}};
     run(40);pdown(e);run(70);const f=figs[p.bid],m=f.who.mesh,g=m.geometry.attributes.position,j=m.geometry.attributes.skinIndex,n=b.type+' '+ft+(hd<0?' left':'');f.g.updateMatrixWorld(true);m.skeleton.update();let top=0,gun=0,inside=0;const back=new THREE.Matrix4().multiplyMatrices(f.g.matrixWorld,m.skeleton.bones[JT.gun].matrix).invert(),w=new THREE.Vector3(); // only the barrel, past .9 ft, may be in the bunker a little
     for(let i=0;i<g.count;i+=2){v.fromBufferAttribute(g,i);m.applyBoneTransform(i,v);v.applyMatrix4(m.matrixWorld);if(j.getX(i)===JT.gun){gun=Math.max(gun,v.y);if(solid(v.x,v.z,v.y)&&w.copy(v).applyMatrix4(back).x<.9)inside++}else top=Math.max(top,v.y)}
     const G=m.skeleton.bones[JT.gun].matrix,at=x=>new THREE.Vector3(x,.0625,0).applyMatrix4(G).applyMatrix4(f.g.matrixWorld),d=at(1.87).sub(at(-.3)).normalize(),A=barrel(px(p),py(p),p.ez),tip=Math.asin(d.y)/DEG,aim=A.pitch/DEG;
     if(!S.lt||!S.lt.up)bad.push(n+' not held');if(Math.abs(tip-aim)>3||d.x<.9)bad.push(n+' points '+tip.toFixed(0)+' up, aim '+aim.toFixed(0));if(gun>b.h)bad.push(n+' marker shows '+(gun-b.h).toFixed(2));if(top>b.h)bad.push(n+' head shows '+(top-b.h).toFixed(2));if(inside)bad.push(n+' in the bunker '+inside);o[b.type]=Math.min(o[b.type]??9,+(b.h-Math.max(gun,top)).toFixed(2));pup({...e,type:'pointerup'})}}}
   return bad.length?'STUCK '+bad.length+': '+bad.join('; '):o})()`],
  ['_hide and shoot over', `(()=>{const bad=[],over={},kinds=new Set(),v=new THREE.Vector3();toMenu();Object.assign(opt,{mode:'practice',size:2,recap:false,view3:0,stain:0});
   const top=q=>{let f;for(let i=0;i<40;i++)f=pose(q,q.x,q.y,q.a,1/20,{up:1});const m=f.who.mesh,g=m.geometry.attributes.position,j=m.geometry.attributes.skinIndex;f.g.updateMatrixWorld(true);m.skeleton.update();let t=0;for(let i=0;i<g.count;i+=3)if(j.getX(i)!==JT.gun){v.fromBufferAttribute(g,i);m.applyBoneTransform(i,v);t=Math.max(t,v.applyMatrix4(m.matrixWorld).y)}return t};
   for(let L=0;L<LAYOUTS.length;L++){loadLayout(L);for(const b of B){if(kinds.has(b.type)||b.h>=5.7||b.h<3.4||b.type==='start'||b.x>75)continue;kinds.add(b.type);startMatch();while(phase!=='live')tick(1/60);pointT=9;
    for(const[who,q]of[['you',P[0]],['teammate',P.find(p=>!p.side&&p.ai)],['opp',P.find(p=>p.side)]])for(const ft of[5,5.5,6,6.33]){const d=q.side?1:-1;let x=b.x+d*(b.r+3);while(!solid(x-d*1.05,b.y,.6)&&(x-b.x)*d>0)x-=d*.05;
     const ai=q.ai,go=(pop,n=60)=>{q.ai=null;for(let i=0;i<n;i++)step(q,{mx:0,my:0,aim:q.a,fire:false,pop},1/60);q.ai=ai};Object.assign(q,{tall:ft/6,x,y:b.y,x0:x,y0:b.y,vx:0,vy:0,a:q.side?Math.PI:0,low:true,stay:false,prone:false,st:1,rest:1,pop:-1,lx:0,ly:0,tx:0,ty:0,lift:0,popZ:null,box:false,rl:0,lastFire:-9});
     const n=who+' '+ft+' ft at '+b.type;go(null);for(const tk of[0,1]){q.tk=tk;if(top(q)>b.h||topOf(q)>b.h)bad.push(n+' shows over the top')}q.tk=0;
     if(ai)continue;go(.7);if(top(q)>b.h)bad.push(n+' shows before the line');
     go(CLEAR);const ok=gunClear(q.x,q.y,q.ez-OVER,0),z1=q.ez;if(ok)(over[b.type]??=[]).push(ft);
     go(2);if(q.ez>CE[0]*ft/6+.01)bad.push(n+' got taller than they are');if(!ok&&gunClear(q.x,q.y,q.ez-OVER-.05,0))bad.push(n+' could shoot over, but not at the line');if(ok&&z1>q.ez+.01)bad.push(n+' sinks past the line');
     go(null);if(q.lift||topOf(q)>b.h)bad.push(n+" doesn't go back down")}}}
   if(over.giantbrick+''!=='6.33')bad.push('the big brick');
   return bad.length?'STUCK '+bad.length+': '+bad.slice(0,8).join('; '):over})()`],
];
