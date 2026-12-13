# Off-the-break lane crossing (Goldy, Dec 12, 2:56 PM PT). Uses stream6 assumptions plus Goldy's break rules:
# runner splits 10 yd 2.0 s, 20 yd 3.0 s, 40 yd 5.0 s (= steady 15 ft/s^2 to 30 ft/s at 2.0 s, then 30 ft/s);
# medium runner 90%, slow runner 80% of that speed ("movers at 80%"); shooter's first shot leaves at 0.5 s.
import json,math,sys
from stream6 import along,DEPTH,WIDTH,BALL,V
_,_,at=along(V)
D=[50,100,150]; RUNS=[('fast',1.0),('medium',0.9),('slow',0.8)]; SD=[15,30,60,120]; RATES=[10,10.5,15.4]; FIRST=0.5
def runner(s,f):  # time to reach s ft from the start box, speed there
    # F35 (checker, Dec 13): "f as fast" = f times as fast AT EVERY MOMENT (position x f at the same time), the same meaning as the
    # dead-zone step model. Acceleration and top speed both scale by f. (Before: time stretched by 1/f, so acceleration scaled by f^2.)
    s0=s/f
    if s0<=30: t=math.sqrt(2*s0/15.0); v=15.0*t
    else: t=2.0+(s0-30)/30.0; v=30.0
    return t,v*f
out=[]
for d in D:
    T,vb=at(d)
    for s in SD:
        for nm,f in RUNS:
            t,v=runner(s,f); win=(DEPTH+BALL)/v+WIDTH/vb; first=FIRST+T
            row=dict(lane_ft=d,ran_ft=s,runner=nm,t_cross=t,speed=v,window=win,first_ball=first,beat_by=first-(t+win/2))
            for r in RATES: row[str(r)]=1.0 if row['beat_by']>0 else max(0.0,1-r*win)
            out.append(row)
json.dump(out,open(sys.argv[1],'w'),indent=1)
for r in out:
    if r['runner']=='fast' or r['ran_ft']==15: print(r['lane_ft'],r['ran_ft'],r['runner'],round(r['t_cross'],2),round(r['speed'],1),'first',round(r['first_ball'],2),'beat',round(r['beat_by'],2),[round(r[str(x)]*100) for x in RATES])
