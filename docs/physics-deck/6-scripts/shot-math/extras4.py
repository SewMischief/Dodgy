# v4 extras (Goldy's go, Dec 12 1:37 PM PT): high lobs, leading a runner, chrono swing, weather table, balls in the air.
import json,math,sys
from multiprocessing import Pool
from model3 import *
O=sys.argv[1]; k3=kball(3.0,0.685); V=290
def path(a,dt=1e-3,k=k3,v=V):
    r=math.radians(a); x,y,vx,vy,t=0.0,5.0,v*math.cos(r),v*math.sin(r),0.0; P=[(0,5.0,0.0,v)]
    while True:
        def f(vx,vy):
            s=math.hypot(vx,vy); return (vx,vy,-k*s*vx,-k*s*vy-G)
        S=(x,y,vx,vy); k1=f(vx,vy); s2=[S[i]+k1[i]*dt/2 for i in range(4)]; k2=f(s2[2],s2[3]); s3=[S[i]+k2[i]*dt/2 for i in range(4)]; k3_=f(s3[2],s3[3]); s4=[S[i]+k3_[i]*dt for i in range(4)]; k4=f(s4[2],s4[3])
        n=[S[i]+dt*(k1[i]+2*k2[i]+2*k3_[i]+k4[i])/6 for i in range(4)]
        if n[1]<0:
            q=y/(y-n[1]); P.append((x+q*(n[0]-x),0.0,t+q*dt,math.hypot(vx,vy))); return P
        x,y,vx,vy=n; t+=dt; P.append((x,y,t,math.hypot(vx,vy)))
def lob(a):
    P=path(a); pk=max(P,key=lambda p:p[1]); L=P[-1]
    # where it passes 3.5 ft on the way down
    dn=next(((p[0],p[2]) for p,q in zip(P,P[1:]) if p[1]>=3.5>q[1] and q[0]>1 and p[1]>q[1]),None)
    fall=None
    for p,q in zip(P[-3:],P[-2:]): fall=math.degrees(math.atan2(p[1]-q[1],q[0]-p[0]))
    return dict(a=a,peak=pk[1],peak_x=pk[0],land_x=L[0],hang=L[2],land_fps=L[3],fall_deg=fall,down35=dn,pts=[(p[0],p[1],p[2]) for p in P[::20]]+[(L[0],0,L[2])])
def land6():
    lo,hi=80.0,89.99
    for _ in range(40):
        m=(lo+hi)/2
        if path(m)[-1][0]>6: lo=m
        else: hi=m
    return (lo+hi)/2
if __name__=='__main__':
    with Pool(4) as p:
        A=[0,15,30,45,60,75]; L=p.map(lob,A)
    a6=land6(); L.append(lob(a6))
    # leading a runner: aimed shots 50-150 ft, runner 30 ft/s crossing
    lead=[]
    for d in (50,75,100,125,150):
        a=aim(V,k3,float(d)); t=fly(V,k3,a,float(d))['t']; lead.append(dict(d=d,t=t,lead_ft_30fps=t*30,lead_ft_20fps=t*20,lead_ft_10fps=t*10))
    # chrono swing: aim for 290 at each distance, fire at 280..300
    sw=[]
    for d in (50,75,100,125,150):
        a=aim(V,k3,float(d)); row=dict(d=d)
        for dv in (-10,-5,5,10): row[f'{dv:+d}']=(fly(V+dv,k3,a,float(d))['y']-3.5)*12
        sw.append(row)
    # weather table, 3 g .685 at 290, aimed, 150 ft and 80 fps reach
    W=[('Cold, sea level',40,0),('Mild, sea level',70,0),('Hot, sea level',90,0),('Mild, 5,000 ft',70,5000),('Hot, 5,000 ft',90,5000)]
    wt=[]
    for n,T,e in W:
        k=kball(3.0,0.685,T,e); a=aim(V,k,150.0); r=fly(V,k,a,150.0)
        # same aim as mild sea level: how far off
        a0=aim(V,k3,150.0); off=(fly(V,k,a0,150.0)['y']-3.5)*12
        cur=None; x80=None; prev=(0,V)
        for d in range(10,401,10):
            aa=aim(V,k,float(d))
            if aa is None: break
            u=fly(V,k,aa,float(d))['v']
            if u<80: x80=prev[0]+(prev[1]-80)/(prev[1]-u)*(d-prev[0]); break
            prev=(d,u)
        wt.append(dict(name=n,TF=T,elev=e,rho=rho(T,e),k=k,drag_vs_mild=k/k3-1,t150=r['t'],fps150=r['v'],aim150=a,off_in_mild_aim=off,x80=x80))
    # balls in the air: flight times
    air=[]
    for d in (50,100,150):
        t=lead[[50,75,100,125,150].index(d)]['t']
        for bps in (10,12.5,15): air.append(dict(d=d,t=t,bps=bps,balls=t*bps,gap_ft=None))
    # spacing between balls along the path near the muzzle and at the target
    json.dump(dict(lobs=L,land6_deg=a6,lead=lead,swing=sw,weather=wt,air=air),open(O+'/extras4.json','w'),indent=1)
    for l in L: print(round(l['a'],2),'peak',round(l['peak'],1),'land',round(l['land_x'],1),'hang',round(l['hang'],2),'fall',round(l['fall_deg']),'fps',round(l['land_fps']),'3.5 down at',l['down35'] and round(l['down35'][0],1))
    print('lead',[(x['d'],round(x['t'],3),round(x['lead_ft_30fps'],1)) for x in lead])
    print('swing',[(x['d'],{k_:round(v,1) for k_,v in x.items() if k_!='d'}) for x in sw])
    for w in wt: print(w['name'],round(w['rho'],4),f"{w['drag_vs_mild']*100:+.1f}%",round(w['t150'],3),round(w['fps150'],1),round(w['off_in_mild_aim'],1),w['x80'] and round(w['x80']))
    print('air',[(a_['d'],a_['bps'],round(a_['balls'],1)) for a_ in air])
