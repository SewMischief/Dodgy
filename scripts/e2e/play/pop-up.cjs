// Goldy, Jan 1: "players of all height should be able to hide under the height of all bunkers naturally, as players do. then if they're tall enough, they can shoot over bunkers.
// some players are too short to shoot over bunkers like the brick." Everyone, 5 ft to 6 ft 8, down behind every bunker that's low enough to kneel at, and then up as far as the line above Run goes.
module.exports = [
  ['_hide and shoot over', `(()=>{const bad=[],over={},kinds=new Set(),v=new THREE.Vector3();toMenu();Object.assign(opt,{mode:'practice',size:2,recap:false,view3:0,stain:0});
   const top=q=>{let f;for(let i=0;i<40;i++)f=pose(q,q.x,q.y,q.a,1/20,{up:1});const m=f.who.mesh,g=m.geometry.attributes.position,j=m.geometry.attributes.skinIndex;f.g.updateMatrixWorld(true);m.skeleton.update();let t=0;for(let i=0;i<g.count;i+=3)if(j.getX(i)!==JT.gun){v.fromBufferAttribute(g,i);m.applyBoneTransform(i,v);t=Math.max(t,v.applyMatrix4(m.matrixWorld).y)}return t};
   for(let L=0;L<LAYOUTS.length;L++){loadLayout(L);for(const b of B){if(kinds.has(b.type)||b.h>=5.7||b.h<3.4||b.type==='start'||b.x>75)continue;kinds.add(b.type);startMatch();while(phase!=='live')tick(1/60);pointT=9;
    for(const[who,q]of[['you',P[0]],['teammate',P.find(p=>!p.side&&p.ai)],['opp',P.find(p=>p.side)]])for(const ft of[5,5.5,6,6.33,6.67]){const d=q.side?1:-1;let x=b.x+d*(b.r+3);while(!solid(x-d*1.05,b.y,.6)&&(x-b.x)*d>0)x-=d*.05;
     const ai=q.ai,go=(pop,n=60)=>{q.ai=null;for(let i=0;i<n;i++)step(q,{mx:0,my:0,aim:q.a,fire:false,pop},1/60);q.ai=ai};Object.assign(q,{tall:ft/6,x,y:b.y,x0:x,y0:b.y,vx:0,vy:0,a:q.side?Math.PI:0,low:true,stay:false,prone:false,st:1,rest:1,pop:-1,lx:0,ly:0,tx:0,ty:0,lift:0,popZ:null,box:false,rl:0,lastFire:-9});
     const n=who+' '+ft+' ft at '+b.type;go(null);for(const tk of[0,1]){q.tk=tk;if(top(q)>b.h||topOf(q)>b.h)bad.push(n+' shows over the top')}q.tk=0;
     if(ai)continue;go(.7);if(top(q)>b.h)bad.push(n+' shows before the line');
     go(CLEAR);const ok=gunClear(q.x,q.y,q.ez-OVER,0),z1=q.ez;if(ok)(over[b.type]??=[]).push(ft);
     go(2);if(q.ez>CE[0]*ft/6+.01)bad.push(n+' got taller than they are');if(!ok&&gunClear(q.x,q.y,q.ez-OVER-.05,0))bad.push(n+' could shoot over, but not at the line');if(ok&&z1>q.ez+.01)bad.push(n+' sinks past the line');
     go(null);if(q.lift||topOf(q)>b.h)bad.push(n+" doesn't go back down")}}}
   if(over.giantbrick?.includes(5.5)||!over.giantbrick?.includes(6.33))bad.push('the big brick');
   return bad.length?'STUCK '+bad.length+': '+bad.slice(0,8).join('; '):over})()`],
];
