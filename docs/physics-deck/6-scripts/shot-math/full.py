import math,sys
from precise import solve, k, S, en, deriv
def path(v0,kk,a,dist,h0=5.0,dt=2e-5):
    s=(0.0,h0,v0*math.cos(a),v0*math.sin(a)); t=0.0; out=[(0,h0,0.0,v0)]; nxt=10.0
    while nxt<=dist+1e-9:
        k1=deriv(s,kk); s2=tuple(s[i]+k1[i]*dt/2 for i in range(4)); k2=deriv(s2,kk)
        s3=tuple(s[i]+k2[i]*dt/2 for i in range(4)); k3=deriv(s3,kk); s4=tuple(s[i]+k3[i]*dt for i in range(4)); k4=deriv(s4,kk)
        n=tuple(s[i]+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6 for i in range(4))
        while n[0]>=nxt and nxt<=dist+1e-9:
            f=(nxt-s[0])/(n[0]-s[0]); out.append((nxt,s[1]+f*(n[1]-s[1]),t+f*dt,math.hypot(s[2]+f*(n[2]-s[2]),s[3]+f*(n[3]-s[3])))); nxt+=10
        s=n;t+=dt
    return out
ds=[int(x) for x in sys.argv[1:]]
for d in ds:
    with open(f'/tmp/shotmath2/full{d}.csv','w') as A, open(f'/tmp/shotmath2/arc{d}.csv','w') as B:
        for m in (2.5,3.0,3.5,4.0):
            for v in (260,270,280,290,300):
                a,t,vi=solve(v,k(m)*S,3.5,float(d)); e,f=en(m,vi); pe,pf=en(m,v)
                A.write(','.join([str(d),str(m),str(v)]+[f'{x:.5f}' for x in (a,t,vi,e,f,pe,pf)])+'\n')
                for x,y,tt,sp in path(v,k(m)*S,math.radians(a),d):
                    e2,f2=en(m,sp); B.write(','.join([str(d),str(m),str(v),str(int(x))]+[f'{q:.5f}' for q in (y,tt,sp,e2,f2)])+'\n')
