# Trial of what each level gets wrong in a drawn breakout. Applies to a scratch copy of game.js only: python3 levels-trial.py <repo>
import sys
p=sys.argv[1]+'/src/play/game.js';s=open(p).read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:70]);s=s.replace(a,b)
# what goes wrong, by level. In the game each one would happen only some of the time (odds)
r("const FIRST=12,","""/* late: seconds after the buzzer. wait: how much of their own delay they stand for. sway: feet off the line. gun: what shooting on the run does to them. dive, crawl, slide: how those go wrong */
globalThis.SLIPS=[
 {late:.9,wait:1.5,sway:2.2,gun:'none',dive:'halt',slide:'stand'},
 {late:.45,wait:2.5,sway:1.6,gun:'slow',dive:'duck',slide:'past'},
 {late:.15,wait:.9,sway:.8,dive:'early',pop:1.1,slide:'short',short:4,step:6},
 {late:.07,wait:1,sway:.3,dive:'early',pop:.8,slide:'short',short:3.5,low:true,step:5},
 {late:0,wait:1,sway:0,dive:'early',pop:.5,slide:'short',short:3,low:true,step:3}];
const slip=(p,t)=>(globalThis.tsEv=globalThis.tsEv||[]).push([p.k,t]);/* each time they stop in the snake is a coin toss, unless the script says *//* Two ways to run it, a coin toss each time. 'stop' is D3's: off early, in early, up to shoot on the way, and a short slide. 'through' is Semi-pro's: as drawn, in a step late, and straight through */
globalThis.pickWay=(S,way)=>{if(!S.step)return S;S.way=way??(Math.random()<.5?'stop':'through');if(S.way==='through'){S.wait=S.wait*1.5;S.dive='late';S.slide='ok'}return S};
const FIRST=12,""")
r("const own=d.t!==STAND_FOR;","const own=d.t!==STAND_FOR;if(own&&A.slip){d.left*=A.slip.wait;if(A.slip.wait>1.2&&!A.slip.way)d.told=d.t;if(A.slip.wait<.9)d.early=true}")
r("if(!d.on){d.on=true;","if(!d.on&&A.slip&&A.late>0){A.late-=dt;if(A.slip.late>.3&&!A.saidLate){A.saidLate=true;slip(p,'Late off the break')}return null}\n if(!d.on){d.on=true;")
r("A.path=wayAlong(p,d.path,d.n);d.near","const S=A.slip,sw=S?S.sway:0,N=d.path.length;if(sw)d.path=d.path.map((q,i)=>{const a=d.path[Math.max(0,i-1)],b=d.path[Math.min(N-1,i+1)],u=b[0]-a[0],v=b[1]-a[1],l=hyp(u,v)||1,k=i<N-1?Math.sin(i/N*Math.PI)*Math.sin(i/N*9+p.i)*sw:0;return[q[0]-v/l*k,q[1]+u/l*k]});A.path=wayAlong(p,d.path,d.n);d.near")
r("(A.moves&&d.marks||[])","((A.moves||S)&&d.marks||[])")
r("most=leftAt(p,A.path,aheadOn(p,d.path,m.at*long),most)}))}","most=leftAt(p,A.path,aheadOn(p,d.path,m.at*long),most)}));if(S)d.moves=d.moves.flatMap(m=>m.k==='dive'?S.dive==='early'?[{k:'dive',left:m.left+9,say:'Dives in early'},...(S.pop?[{k:'pop',left:m.left-20}]:[])]:S.dive==='late'?[{k:'dive',left:m.left-S.step,say:'Dives in late'}]:S.dive==='duck'?[{k:'duck',left:m.left-6}]:S.dive==='halt'?[{k:'halt',left:m.left-8}]:[m]:m.k==='slide'?S.slide==='short'?[{...m,short:S.short}]:S.slide==='past'||S.slide==='stand'?[{k:S.slide,left:S.slide==='past'?7:1.5}]:[m]:[m])}")
r("if(!m)return;\n if(m.k==='slide')","if(!m)return;\n if(m.say&&left<=m.left+1){slip(p,m.say);m.say=null}if(m.k==='pop'||m.k==='duck'||m.k==='halt'||m.k==='past'||m.k==='stand'){if(left>m.left)return;d.moves.shift();d.went=true;if(m.k==='duck'){p.low=true;p.auto=false;slip(p,'No dive, just ducks')}else if(m.k==='pop'){d.pop=A.slip.pop;p.prone=false;p.low=true;p.auto=false;A.flat=false;slip(p,'Up to shoot, '+A.slip.pop.toFixed(1)+' s')}else if(m.k==='halt'){d.halt=1.1;slip(p,'Stops at the first beam')}else if(m.k==='past'){const z=A.path[A.path.length-1],a=to(z);A.path.splice(-1,1,[z[0]+Math.cos(a)*4.5,z[1]+Math.sin(a)*4.5],z);d.near+=12;slip(p,'Runs past it')}else{d.stand=1.3;slip(p,'Stands in the open')}return}\n if(m.k==='slide')")
r("c.span=D;d.slid=true}","c.span=D-(m.short||0);d.slid=!m.short;if(m.short){slip(p,'Slides short, then steps in');d.keepLow=!!A.slip.low}}")
r("clamp((c.span-SLIDE.more)/SLIDE.t0,14,28)","clamp((c.span-SLIDE.more)/SLIDE.t0,8,28)")
r("if(d.k==='run'){const L=A.path,busy=busyNow(p)","""if(d.k==='run'&&(d.pop>0||d.halt>0||d.stand>0)){const q=d.shots[0]||p.ai.lastShot;if(d.pop>0){if((d.pop-=dt)<=0)c.prone=A.flat=true}else if(d.halt>0){if((d.halt-=dt)<=0){p.todo=[];rest(p)}return null}else{if((d.stand-=dt)<=0){A.node=d.n;p.todo.shift();rest(p)}return null}
  if(!q)return null;if(!A.gun||A.gun.s!==q)A.gun={...inFan(p,q),s:q};return A.gun}
 if(d.k==='shoot'){A.lastShot=d;if(d.early&&d.left-dt<=0&&!d.said){d.said=true;slip(p,'Leaves early')}if(d.told&&d.t*A.slip.wait-d.left>d.told&&!d.said){d.said=true;slip(p,'Shoots too long')}}
 if(d.k==='run'){const L=A.path,busy=busyNow(p)""")
r("d.far-left<FIRST&&d.first;","d.far-left<FIRST&&d.first;if(A.slip&&s){if(A.slip.gun==='none'){s=null;if(!A.saidGun&&d.shots.length){A.saidGun=true;slip(p,'Gun down')}}else if(A.slip.gun==='slow'&&!p.low){c.mx*=.6;c.my*=.6;if(!A.saidGun&&d.shots.length){A.saidGun=true;slip(p,'Slows down to shoot')}}}")
r("c.my=(g[1]-y)/k*v;if(!busy)moves(p,c,d,left)}","c.my=(g[1]-y)/k*v;if(d.keepLow&&!busy){p.low=true;p.auto=false}if(!busy)moves(p,c,d,left)}")
open(p,'w').write(s);print('ok')
