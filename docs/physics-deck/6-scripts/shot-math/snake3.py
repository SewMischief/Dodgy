# v3 snake beam dead zone (audit F7): real beam 2.3 ft deep, 2.5 ft tall, front face at B ft from the shooter.
# Lowest arc that clears the whole top, then distance from the BACK face to where it first drops to the target height.
import math
from model3 import kball,G
DEPTH=2.3; TOP=2.5
def traj(v0,k,a_deg,h0,xmax,dt=1e-4):
    a=math.radians(a_deg); x,y,vx,vy=0.0,h0,v0*math.cos(a),v0*math.sin(a); pts=[(x,y)]
    while x<xmax and y>-1:
        def f(vx,vy):
            v=math.hypot(vx,vy); return (vx,vy,-k*v*vx,-k*v*vy-G)
        s=(x,y,vx,vy); k1=f(vx,vy); s2=[s[i]+k1[i]*dt/2 for i in range(4)]; k2=f(s2[2],s2[3]); s3=[s[i]+k2[i]*dt/2 for i in range(4)]; k3=f(s3[2],s3[3]); s4=[s[i]+k3[i]*dt for i in range(4)]; k4=f(s4[2],s4[3])
        x,y,vx,vy=[s[i]+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6 for i in range(4)]; pts.append((x,y))
    return pts
def miny(p,xa,xb): return min((y for x,y in p if xa<=x<=xb),default=-99.0)
def dead(B,h0,m=3.0,cal=0.685,v=290,tgt=16/12):
    k=kball(m,cal); lo,hi=-30.0,20.0
    for _ in range(36):
        a=(lo+hi)/2
        if miny(traj(v,k,a,h0,B+DEPTH+0.05,dt=2e-4),B,B+DEPTH)<TOP: lo=a
        else: hi=a
    a=hi; p=traj(v,k,a,h0,B+DEPTH+150)
    for (x0,y0),(x1,y1) in zip(p,p[1:]):
        if x0>B+DEPTH and y0>=tgt>y1: return x0+(y0-tgt)/(y0-y1)*(x1-x0)-(B+DEPTH),a,p
    return None,a,p
if __name__=='__main__':
    import json
    T={}
    for B in (10,20,30,40,50,75):
        T[B]=(round(dead(B,68/12)[0],1),round(dead(B,5.0)[0],1)); print(B,T[B])
    print('15 ft 5ft0',round(dead(15,5.0)[0],1))
    sens=[(m,v,round(dead(40,68/12,m=m,v=v)[0],1)) for m,v in ((3.0,260),(3.0,300),(3.5,260),(3.5,300))]; print('40ft sens',sens)
    json.dump(dict(table=T,sens40=sens),open('/tmp/v3/snake.json','w'))
