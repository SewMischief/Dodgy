# Stream of paint vs a sprinter (Goldy, Dec 12, 2:50 PM PT): 10 vs 10.5 vs 15.4 balls per second,
# gaps between balls in time and distance, and the chance a sprinter crosses the stream unhit.
# Assumptions (all changeable): 3 g .685 at 290 fps aimed at a 3.5 ft target 150 ft away, 70F sea level.
# Stream = every ball on one line (no spread), steady rate. Runner crosses at a right angle.
# Body: 15 in deep along the run (chest to back with gear), 18 in wide along the shot (shoulders). Ball 0.685 in.
# Sprinters: fast 30 ft/s (20.5 mph), medium 25 ft/s (17 mph), slow 20 ft/s (13.6 mph).
import json,math,random,sys
from model3 import *
from data5 import path
k3=kball(3.0,0.685); V=290; RATES=[10,10.5,15.4]; X=[50,100,150]
RUN={'fast':30.0,'medium':25.0,'slow':20.0}; DEPTH=15/12; WIDTH=18/12; BALL=0.685/12; SD_FPS=3.0
def along(v):
    a=aim(V,k3,150); P=path(v,k3,a,dt=1e-4,xmax=150)
    def at(x): return next((p[2],p[3]) for p in P if p[0]>=x)
    return a,P,at
if __name__=='__main__':
    O=sys.argv[1]; a,P,at=along(V); out=dict(assume=dict(ball='3 g .685',fps=V,aim_deg=a,body_depth_in=15,body_width_in=18,ball_in=0.685,runners_fps=RUN,chrono_sd_fps=SD_FPS))
    T={x:at(x)[0] for x in X}; S={x:at(x)[1] for x in X}
    # flight-time change per fps (chrono swing) at each crossing point
    _,_,lo=along(V-5); _,_,hi=along(V+5); dTdv={x:(hi(x)[0]-lo(x)[0])/10 for x in X}
    out['ball']={x:dict(t=T[x],fps=S[x],dt_per_fps=dTdv[x]) for x in X}
    gaps=[]
    for r in RATES:
        g=dict(rate=r,gap_s=1/r,muzzle_ft=V/r)
        for x in X: g[f'at{x}_ft']=S[x]/r; g[f'inair{x}']=T[x]*r
        gaps.append(g)
    out['gaps']=gaps
    # one instant: positions of every ball in the air on the 150 ft shot
    def xt(t): return next(p[0] for p in P if p[2]>=t)
    out['snap']={str(r):[xt(i/r) for i in range(int(T[150]*r)+1) if i/r<=T[150]] for r in RATES}
    # runner crossing: exact window and Monte Carlo with chrono swing
    rnd=random.Random(7); cross={}
    for x in X:
        for nm,u in RUN.items():
            te=(DEPTH+BALL)/u+WIDTH/S[x]
            row=dict(window_s=te,never_through_bps=1/te,p={})
            for r in list(RATES)+[5,7.5,12.5,20,25]:
                exact=max(0.0,1-r*te)
                # Monte Carlo: 4,000 crossings, ball speeds 290 +- SD_FPS (normal), arrival time shifts by dT/dv each
                ok=0; N=4000
                for _ in range(N):
                    tc=rnd.uniform(5,6); hit=False
                    for i in range(int(4*r),int(8*r)):
                        ta=i/r+T[x]+dTdv[x]*rnd.gauss(0,SD_FPS)
                        if abs(ta-tc)<te/2: hit=True; break
                    ok+=not hit
                row['p'][str(r)]=dict(exact=exact,sim=ok/N)
            cross[f'{x}_{nm}']=row
    out['cross']=cross
    json.dump(out,open(O+'/stream6.json','w'),indent=1)
    for x in X:
        print(x,'ft: t',round(T[x],3),'fps',round(S[x]),'dT/dv',round(dTdv[x],5))
        for nm in RUN: c=cross[f'{x}_{nm}']; print('  ',nm,'window',round(c['window_s'],4),'never',round(c['never_through_bps'],1),{k:(round(v['exact']*100),round(v['sim']*100)) for k,v in c['p'].items()})
    for g in gaps: print({k:round(v,2) for k,v in g.items()})
