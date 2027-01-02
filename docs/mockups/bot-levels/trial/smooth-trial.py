# Trial of smoother bots. Scratch copies only: python3 smooth-trial.py <repo> (before levels-trial.py)
import sys
p=sys.argv[1]+'/src/play/game.js';s=open(p).read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:80]);s=s.replace(a,b)
# 1. facing: on the move, a turn builds up and eases off, 400 deg/s at most, instead of a full-speed snap. Standing at a bunker it stays as it is
r("p.a+=p.ai?clamp(d,-16*dt,16*dt):","p.a+=p.ai?ease2(p,d,dt,sp>4):")
r("p.a+=clamp(d,-9*dt,9*dt)}","p.a+=p.ai?ease2(p,d,dt,true):clamp(d,-9*dt,9*dt)}")
r("function shoot(p,c){const M=p.m;","function ease2(p,d,dt,go){if(!go){p.av=0;return clamp(d,-16*dt,16*dt)}const want=clamp(d*9,-7,7);p.av=(p.av||0)+clamp(want-(p.av||0),-60*dt,60*dt);return Math.abs(p.av*dt)>Math.abs(d)&&p.av*d>0?d:p.av*dt}\nfunction shoot(p,c){const M=p.m;")
# 2. on the run with nothing to shoot at for a moment, they keep facing that way for .4 s, instead of whipping to their feet and back
r("else if(sp>4&&p.dive<=0){const d","else if(p.ai&&sp>4&&(p.hang=(p.hang??0)-dt)>0){}\n else if(sp>4&&p.dive<=0){const d")
r("if(c.aim!=null){const d=adiff(c.aim,p.a);","if(c.aim!=null){if(p.ai)p.hang=.4;const d=adiff(c.aim,p.a);")
# 3. the way they run: toward a spot a few feet ahead on the line, not at each of its points in turn
r("const FIRST=12,","const steer=(p,L)=>{if(L.length<2||p.prone)return L[0];const n=clamp(hyp(p.vx,p.vy)*.3,2,7),q=aheadOn(p,L,n);return clearTo(p,...q)?q:L[0]},passed=(p,L)=>L.length>1&&(p.x-L[0][0])*(L[1][0]-L[0][0])+(p.y-L[0][1])*(L[1][1]-L[0][1])>0&&hyp(p.x-L[0][0],p.y-L[0][1])<7&&clearTo(p,...L[1]);\nconst FIRST=12,")
r("(x-L[0][0])*(L[1][0]-L[0][0])+(y-L[0][1])*(L[1][1]-L[0][1])>0)&&(L.length<2","(x-L[0][0])*(L[1][0]-L[0][0])+(y-L[0][1])*(L[1][1]-L[0][1])>0||!p.prone&&passed(p,L))&&(L.length<2")
r("if(w){const k=to(w),v=","if(w){const g=steer(p,L),k=to(g),v=")
r("c.mx=(w[0]-x)/k*v;c.my=(w[1]-y)/k*v;","c.mx=(g[0]-x)/k*v;c.my=(g[1]-y)/k*v;")
r("if(A.state==='move'){const w=A.path[0];","if(A.state==='move'){while(passed(p,A.path))A.path.shift();const w=A.path[0]&&steer(p,A.path);")
r("d=hyp(dx,dy);if(d<(A.path.length>1?1.7:.6)){A.path.shift()}","d=hyp(dx,dy);if(hyp(A.path[0][0]-p.x,A.path[0][1]-p.y)<(A.path.length>1?1.7:.6)){A.path.shift()}")
open(p,'w').write(s);print('smooth ok')
