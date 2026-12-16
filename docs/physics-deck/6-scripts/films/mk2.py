import sys,json,math
sys.path.insert(0,'/mnt/project-files/physics-deck/source/shot-math')
from model3 import *
from data5 import path
MPH=5280/3600; k=kball(3.0,.685)
# energy at 150 ft (break shot), 3 g 290
a=aim(290,k,150); r=fly(290,k,a,150); E=energy(3.0,r['v']); print('150ft v',r['v'],'ftlb',E,'J',E*1.35582)
E0=energy(3.0,290); print('muzzle ftlb',E0,'J',E0*1.35582)
for nm,m in (('baseball',0.145),('1 lb',0.4536)):
    for e in (E0,E): print(nm,'drop ft',e*1.35582/(m*9.81)/0.3048)
print('fastball 90mph J',0.5*0.145*(90*0.44704)**2)
for g in (2.5,3.0,3.5,4.0): print(g,'g energy ftlb',energy(g,290))
# flight-time film: one aimed 150 ft shot, (t,x,y) every 2 ms
P=path(290,k,a,dt=1e-4,xmax=150.0001); o=[];last=-1
for p in P:
    if p[2]-last>=0.002-1e-9: o.append([round(p[2],4),round(p[0],3),round(p[1],3)]); last=p[2]
o.append([round(P[-1][2],4),150.0,round(P[-1][1],3)])
T={d:fly(290,k,a,d)['t'] for d in (50,100,150)}; print('T',T, 'peak',max(p[1] for p in P))
json.dump(dict(pts=o,T50=T[50],T100=T[100],T150=T[150]),open('/tmp/films/ftime/data.json','w'))
# cone: lobs with 1 mph wind from 24 directions. 3D RK4: x downrange, y up, z right.
def fly3(v0,tilt,wx,wz,h0=5.0,dt=2e-3):
    A=math.radians(tilt); s=[0,h0,0,v0*math.cos(A),v0*math.sin(A),0]; t=0; out=[[0,0,h0,0]]
    def f(s):
        rx=s[3]-wx; ry=s[4]; rz=s[5]-wz; q=math.sqrt(rx*rx+ry*ry+rz*rz); return [s[3],s[4],s[5],-k*q*rx,-k*q*ry-G,-k*q*rz]
    while True:
        k1=f(s);k2=f([s[i]+k1[i]*dt/2 for i in range(6)]);k3=f([s[i]+k2[i]*dt/2 for i in range(6)]);k4=f([s[i]+k3[i]*dt for i in range(6)])
        n=[s[i]+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6 for i in range(6)]; t+=dt
        if n[1]<0:
            q=s[1]/(s[1]-n[1]); p=[s[i]+q*(n[i]-s[i]) for i in range(6)]; out.append([round(t-dt+q*dt,4),round(p[0],3),0.0,round(p[2],3)]); return out
        s=n
        if round(t/dt)%25==0: out.append([round(t,4),round(s[0],3),round(s[1],3),round(s[2],3)])
cone={'tilts':[]}
for tl in (0,15,30,45,60,75,89.3):
    c=fly3(290,tl,0,0); rays=[]
    for j in range(24):
        th=2*math.pi*j/24; rays.append(fly3(290,tl,math.cos(th)*MPH,math.sin(th)*MPH))
    land=[r[-1] for r in rays]; xs=[p[1] for p in land]; zs=[p[3] for p in land]
    cone['tilts'].append(dict(a=tl,center=c,rays=rays,dx=round(max(xs)-min(xs),2),dz=round(max(zs)-min(zs),2)))
    print('tilt',tl,'T',c[-1][0],'land',c[-1][1],'spread long',round(max(xs)-min(xs),2),'side',round(max(zs)-min(zs),2))
json.dump(cone,open('/tmp/films/cone/data.json','w'))
