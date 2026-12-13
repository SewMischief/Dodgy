# Dead zone behind a snake beam: lowest arc that skims the beam top (thin beam), then where it first falls to target height.
import math,sys,json
from precise import deriv,k,S
def traj(v0,kk,a,h0,xmax,dt=5e-5):
    s=(0.0,h0,v0*math.cos(a),v0*math.sin(a)); pts=[(0.0,h0)]
    while s[0]<xmax and s[1]>-1:
        k1=deriv(s,kk); s2=tuple(s[i]+k1[i]*dt/2 for i in range(4)); k2=deriv(s2,kk)
        s3=tuple(s[i]+k2[i]*dt/2 for i in range(4)); k3=deriv(s3,kk); s4=tuple(s[i]+k3[i]*dt for i in range(4)); k4=deriv(s4,kk)
        s=tuple(s[i]+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6 for i in range(4)); pts.append((s[0],s[1]))
    return pts
def yat(p,x):
    for (x0,y0),(x1,y1) in zip(p,p[1:]):
        if x0<=x<=x1: return y0+(y1-y0)*(x-x0)/(x1-x0)
    return -9
def dead(B,h0,m=3.0,v=280,beam=2.5,tgt=1.0):
    kk=k(m)*S; lo,hi=math.radians(-30),math.radians(20)
    for _ in range(40):
        a=(lo+hi)/2
        if yat(traj(v,kk,a,h0,B+0.1,dt=2e-4),B)<beam: lo=a
        else: hi=a
    a=hi; p=traj(v,kk,a,h0,B+120)
    for (x0,y0),(x1,y1) in zip(p,p[1:]):
        if x0>B and y0>=tgt>y1: return x0+(y0-tgt)/(y0-y1)*(x1-x0)-B, math.degrees(a), p
    return None,math.degrees(a),p
if __name__=='__main__':
    for h0 in (68/12,5.0):
        print(h0,[ (B,round(dead(B,h0)[0],1)) for B in (10,20,30,40,50,75)])
    for m,v in ((3.0,260),(3.5,300)): print(m,v,round(dead(75,68/12,m,v)[0],1))
