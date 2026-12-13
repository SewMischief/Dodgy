# flight time to a target height at each distance (3 g, 290 fps, k 0.00715/ft, 5 ft shooting height, low arc)
import math,json,sys
G=32.174; K=0.00715; V0=290.0; H0=5.0; TGT=float(sys.argv[1]) if len(sys.argv)>1 else 5.0
def shoot(a,D,dt=2e-5):
    x,y,vx,vy,t=0.0,H0,V0*math.cos(a),V0*math.sin(a),0.0
    while x<D:
        v=math.hypot(vx,vy); vx+=-K*v*vx*dt; vy+=(-K*v*vy-G)*dt; x+=vx*dt; y+=vy*dt; t+=dt
    return y,t
out=[(0,0)]
for d in range(5,201,5):
    lo,hi=math.radians(-20),math.radians(15)
    for _ in range(30):
        m=(lo+hi)/2
        if shoot(m,d)[0]<TGT: lo=m
        else: hi=m
    out.append((d,shoot((lo+hi)/2,d)[1]))
json.dump(out,open(sys.argv[2],'w')); print([(d,round(t,3)) for d,t in out if d in(50,100,150)])
