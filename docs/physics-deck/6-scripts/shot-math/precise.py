import math
from sim import k
S=0.00715/k(3.0); G=32.174; D=0.0087  # sea level 70F; was 0.0069, fit to a chrono test reportedly shot at 1000 ft
def deriv(s,kk):
    x,y,vx,vy=s; v=math.hypot(vx,vy); return (vx,vy,-kk*v*vx,-kk*v*vy-G)
def shoot(v0,kk,a,dist=150.0,h0=5.0,dt=2e-5):
    s=(0.0,h0,v0*math.cos(a),v0*math.sin(a)); t=0.0
    while True:
        k1=deriv(s,kk); s2=tuple(s[i]+k1[i]*dt/2 for i in range(4)); k2=deriv(s2,kk)
        s3=tuple(s[i]+k2[i]*dt/2 for i in range(4)); k3=deriv(s3,kk); s4=tuple(s[i]+k3[i]*dt for i in range(4)); k4=deriv(s4,kk)
        n=tuple(s[i]+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6 for i in range(4))
        if n[0]>=dist:
            f=(dist-s[0])/(n[0]-s[0]); y=s[1]+f*(n[1]-s[1]); vx=s[2]+f*(n[2]-s[2]); vy=s[3]+f*(n[3]-s[3])
            return y,t+f*dt,math.hypot(vx,vy)
        s=n;t+=dt
def solve(v0,kk,target=3.5,dist=150.0):
    lo,hi=math.radians(-20),math.radians(15)
    for _ in range(45):
        m=(lo+hi)/2
        if shoot(v0,kk,m,dist,dt=1e-4)[0]<target: lo=m
        else: hi=m
    a=(lo+hi)/2
    # refine with finer dt
    lo,hi=a-2e-4,a+2e-4
    for _ in range(30):
        m=(lo+hi)/2
        if shoot(v0,kk,m,dist)[0]<target: lo=m
        else: hi=m
    a=(lo+hi)/2; y,t,vi=shoot(v0,kk,a,dist); return math.degrees(a),t,vi
def en(m,v): ms=v*0.3048; E=0.5*m/1000*ms**2; return E*0.737562, E/D*0.224809
import sys
if __name__=='__main__':
    dist=float(sys.argv[1]); rows=[]
    for m in (2.5,3.0,3.5,4.0):
        for v in (260,270,280,290,300):
            a,t,vi=solve(v,k(m)*S,3.5,dist); e,f=en(m,vi); pe,pf=en(m,v)
            rows.append((int(dist),m,v,a,t,vi,e,f,pe,pf))
    with open(f'/tmp/shotmath/out{int(dist)}.csv','w') as fh:
        for r in rows: fh.write(','.join([str(r[0]),str(r[1]),str(r[2])]+[f'{x:.5f}' for x in r[3:]])+'\n')
