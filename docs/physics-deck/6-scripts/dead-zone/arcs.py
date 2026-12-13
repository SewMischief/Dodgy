# ball height along the path for a shot aimed to hit 3.5 ft up at distance D (5 ft barrel, 3 g, 290 fps, low arc only)
import math,numpy as np
G=32.174; KK=0.00715; V0=290.0; H0=5.0; TGT=float(__import__('sys').argv[1]) if len(__import__('sys').argv)>1 else 3.5
def path(a,D,dt=2e-4):
    x,y,vx,vy=0.0,H0,V0*math.cos(a),V0*math.sin(a); xs=[0];ys=[H0]
    while x<D:
        v=math.hypot(vx,vy); ax=-KK*v*vx; ay=-KK*v*vy-G
        # midpoint step
        xm,ym,vxm,vym=x+vx*dt/2,y+vy*dt/2,vx+ax*dt/2,vy+ay*dt/2
        vm=math.hypot(vxm,vym); x+=vxm*dt; y+=vym*dt; vx+=-KK*vm*vxm*dt; vy+=(-KK*vm*vym-G)*dt
        xs.append(x); ys.append(y)
    return np.array(xs),np.array(ys)
Ds=np.arange(1,201,1.0); F=np.linspace(0,1,401); T=np.zeros((len(Ds),len(F)))
# F12: 1 ft steps out to 200 ft (was 2 ft steps to 170 ft)
for i,D in enumerate(Ds):
    lo,hi=math.radians(-25),math.radians(15)
    for _ in range(28):
        m=(lo+hi)/2; xs,ys=path(m,D)
        if np.interp(D,xs,ys)<TGT: lo=m
        else: hi=m
    xs,ys=path((lo+hi)/2,D); T[i]=np.interp(F*D,xs,ys)
np.savez(f'/tmp/dz/arcs{TGT}.npz',D=Ds,F=F,H=T)
i=list(Ds).index(100); print('peak@100',T[i].max(), 'h at 96ft', np.interp(0.96,F,T[i]))
