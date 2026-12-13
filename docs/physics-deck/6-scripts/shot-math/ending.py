# Numbers for the paint section and the ending: max-ball cause and effect at 150 ft,
# and "bad paint, bad day" (2.5 g .685 at 280 fps in a 5 mph crosswind) vs max ball (4 g .690, 300 fps, no wind).
import math,json
from precise import solve,k,S,en,shoot
from redball import hit,KR,W
out={}
def ce(m,v,kk,label):
    a,t,vi=solve(v,kk,3.5,150.0); ar=math.radians(a); base=shoot(v,kk,ar,150.0)[0]
    r={}
    r['crosswind_in']=abs(hit(v,kk,ar,150,(0,W))[1])*12
    r['tilt_in']=(shoot(v,kk,ar+math.radians(0.5),150.0)[0]-base)*12
    r['heavier_in']=(shoot(v,kk*m/(m+0.5),ar,150.0)[0]-base)*12
    r['drag10_in']=(shoot(v,kk*1.1,ar,150.0)[0]-base)*12
    r['headwind_in']=(hit(v,kk,ar,150,(-W,0))[0]-3.5)*12
    r['slower_in']=(shoot(v-10,kk,ar,150.0)[0]-base)*12
    out[label]=r; print(label,{x:round(y,1) for x,y in r.items()})
ce(3.0,300,k(3.0)*S,'3g_300')
ce(4.0,300,KR,'max_4g_690_300')
# best vs bad
KB=k(2.5)*S
res={}
for name,m,v,kk,wind in (('best',4.0,300.0,KR,(0,0)),('bad',2.5,280.0,KB,(0,W))):
    rows={}
    for d in (50,75,100,125,150):
        a,t,vi=solve(v,kk,3.5,float(d)); y,z,tt,sp=hit(v,kk,math.radians(a),d,wind); e,F=en(m,sp)
        rows[d]=dict(aim=a,t=tt,fps=sp,ftlb=e,lbf=F,drift_in=abs(z)*12)
    lo,hi=50.0,400.0
    for _ in range(16):
        mid=(lo+hi)/2
        try: ok=solve(v,kk,3.5,mid)[2]>80
        except Exception: ok=False
        if ok: lo=mid
        else: hi=mid
    res[name]=dict(m=m,v=v,k=kk,rows=rows,x80=(lo+hi)/2)
    print(name,round(res[name]['x80']),{d:(round(r['t'],2),round(r['fps']),round(r['ftlb'],2),round(r['drift_in'],1)) for d,r in rows.items()})
out['best_bad']=res
json.dump(out,open('/tmp/red/ending.json','w'))
