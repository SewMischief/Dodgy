# Trial: a bot finishes at the spot by their bunker the fewest opps can hit, then works out to where the line ends to shoot, and goes back. Scratch copies only, after smooth-trial.py and levels-trial.py: python3 home-trial.py <repo>
import sys
p=sys.argv[1]+'/src/play/game.js';s=open(p).read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:70]);s=s.replace(a,b)
r("const FIRST=12,","""/* every place an opp could shoot from: each side of each bunker on their half, standing, or leaned out 2.5 ft either way */
globalThis.threats=side=>{const S=[];B.forEach((b,i)=>{if(b.type==='start'||(side?b.x>75:b.x<75))return;for(const e of[-1,1]){const c=coverPos(b,{x:side?90:60,y:60},e);if(!c)continue;const a=Math.atan2(60-c.y,(side?90:60)-c.x);for(const l of[-2.5,0,2.5]){const x=c.x-Math.sin(a)*l,y=c.y+Math.cos(a)*l;if(!B.some(q=>pip(q.p,x,y)))S.push([i,x,y])}}});return S};
/* how many opp bunkers can hit you there, lying (2) or crouched (1) */
globalThis.hitBy=(S,x,y,st)=>{const hit=new Set();for(const[i,a,b]of S){if(hit.has(i))continue;const D=hyp(a-x,b-y)||1,u=-(b-y)/D,v=(a-x)/D;for(const k of[-.9,0,.9])for(const z of st===2?[.5,1.1]:[1,2.2,3.3])if(!hit.has(i)&&sees(a,b,4.8,x+u*k,y+v*k,z))hit.add(i)}return hit};
/* the safest spot to crouch within a short step of n: fewest opp bunkers, and on a tie the one farther from the middle of the field */
globalThis.homeFor=(side,n,far=8)=>{const S=threats(side),m=hitBy(S,n.x,n.y,1).size;let best=null,bs=m*1;for(let y=n.y-far;y<=n.y+far;y+=1)for(let x=n.x-far;x<=n.x+far;x+=1){const d=hyp(x-n.x,y-n.y);if(d>far||x<2||x>148||y<2||y>118||grid[cell(x,y)])continue;const hit=hitBy(S,x,y,1).size,h=hit+d*.1-.25*(Math.abs(y-60)-Math.abs(n.y-60));if(h<bs-.01&&wayLeft({x:n.x,y:n.y},findPath(n.x,n.y,x,y))<far*1.5){bs=h;best={x,y,hit,was:m}}}
 if(!best)return null;const b=B.filter(b=>b.type!=='start').sort((a,c)=>near(a.p,best.x,best.y)[0]-near(c.p,best.x,best.y)[0])[0];return{...best,b,e:1}};
const FIRST=12,""")
r("A.path=wayAlong(p,d.path,d.n);d.near","if(A.slip&&A.slip.home&&!A.home&&d.n){const H=globalThis.homes1??={},K=[layoutKey,p.side,d.n.x.toFixed(1),d.n.y.toFixed(1)].join();H[K]??=homeFor(p.side,d.n)||0;const h=H[K]&&{...H[K]};if(h){A.work={x:d.n.x,y:d.n.y};A.home=h;d.n=h;d.path=d.path.slice(0,-1).concat([[h.x,h.y]])}}A.path=wayAlong(p,d.path,d.n);d.near")
r("if(A.state==='cover'&&p.todo&&p.todo.length){","if(A.state==='cover'&&A.home&&!p.todo.length)homeStep(p,dt);if(A.state==='cover'&&p.todo&&p.todo.length){")
r("else if(A.state==='cover'&&A.mem){c.peek=last","else if(A.state==='cover'&&A.home&&A.home.k===2){c.aim=Math.atan2(50-p.y,112-p.x);c.fire=A.home.t<A.home.up}\n else if(A.state==='cover'&&A.mem){c.peek=last")
r(" return c}\n\n// Hit players"," if(A.state==='cover'&&A.home&&!p.todo.length){const h=A.home,to=h.k===1||h.k===2?A.work:h,dx=to.x-p.x,dy=to.y-p.y,d=hyp(dx,dy);p.low=true;p.auto=false;if(d>.4){const k=clamp(d/2,.25,1);c.mx=dx/d*k;c.my=dy/d*k}else c.mx=c.my=0;if(h.k!==2)c.fire=false}\n return c}\n\n// Hit players")
r("function think(p,dt){","""/* 0 tucked in, 1 going out to shoot, 2 up and shooting, 3 going back */
function homeStep(p,dt){const A=p.ai,h=A.home,n=hyp(p.x-A.work.x,p.y-A.work.y);h.k??=3;h.t=(h.t||0)+dt;A.hold=9;A.ex=0;A.slide=null;const go=(k,t)=>{h.k=k;h.t=0;if(t)slip(p,t)};
 if(h.k!==2){A.peek=0;A.hide=9}
 if(h.k===3&&(hyp(p.x-h.x,p.y-h.y)<.8||h.t>3)){go(0,h.been?'Back behind the mini wall':'Tucks in near L7');if(h.been)h.trips=(h.trips||0)+1;if(h.trips>=3){A.home=null;A.hold=0;A.hide=.3;return}h.been=true;h.wait=A.slip.rest*rnd(.7,1.5)}
 else if(h.k===0&&h.t>h.wait)go(1,'Moves inside to shoot');
 else if(h.k===1&&(n<.8||h.t>3)){go(2,'Up to shoot, '+A.slip.pop.toFixed(1)+' s');h.up=A.slip.pop+.35;A.peek=h.up;A.hide=0}
 else if(h.k===2&&h.t>h.up)go(3,'Goes back')}
function think(p,dt){""")
s=s.replace("low:true,step:5}","low:true,step:5,home:1,rest:1.6}").replace("low:true,step:3}]","low:true,step:3,home:1,rest:1.2}]")
open(p,'w').write(s);print('home ok')
