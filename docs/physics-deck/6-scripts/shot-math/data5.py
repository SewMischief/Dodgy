# v5 data (Goldy's full deck review, Dec 12, 2:18-2:22 PM PT). Same model3 as v3/v4.
# cover at 300 fps, flight-time segments, level shot, one-variable air slides, 10% drag equivalents,
# shot tilt, target heights, chrono time in the air, bad-day "race" positions.
import json,math,sys,os
from multiprocessing import Pool
from model3 import *
MPH=5280/3600
k3=kball(3.0,0.685); V=290; D=[50,75,100,125,150]
def path(v,k,a,h0=5.0,wind=(0.0,0.0),dt=1e-3,xmax=400,tmax=None):
    """(x,y,t,speed) samples until the ground, xmax, or tmax. Head/tail wind only."""
    r=math.radians(a); s=[0.0,h0,v*math.cos(r),v*math.sin(r)]; t=0.0; P=[(0.0,h0,0.0,v)]
    def f(s):
        rx=s[2]-wind[0]; ry=s[3]; q=math.hypot(rx,ry); return [s[2],s[3],-k*q*rx,-k*q*ry-G]
    while True:
        k1=f(s);k2=f([s[i]+k1[i]*dt/2 for i in range(4)]);k3_=f([s[i]+k2[i]*dt/2 for i in range(4)]);k4=f([s[i]+k3_[i]*dt for i in range(4)])
        n=[s[i]+dt*(k1[i]+2*k2[i]+2*k3_[i]+k4[i])/6 for i in range(4)]; t+=dt
        if n[1]<0 or n[0]>xmax or (tmax and t>tmax): P.append((n[0],max(n[1],0),t,math.hypot(n[2],n[3]))); return P
        s=n; P.append((s[0],s[1],t,math.hypot(s[2],s[3])))
def x80(v,k,head=0.0):
    w=(-head*MPH,0.0); prev=(0,v)
    for d in range(10,401,5):
        a=aim(v,k,d,wind=w)
        if a is None: return None
        u=fly(v,k,a,d,wind=w)['v']
        if u<80: return prev[0]+(prev[1]-80)/(prev[1]-u)*(d-prev[0])
        prev=(d,u)
def cond(job):
    key,lab,k,head=job; w=(-head*MPH,0.0); out=dict(key=key,label=lab,k=k,d={})
    for d in D:
        a0=aim(V,k3,d); r=fly(V,k,a0,d,wind=w)   # aimed for a mild calm day, shot in this condition
        out['d'][d]=dict(miss_in=(r['y']-3.5)*12,t=r['t'],fps=r['v'])
    out['x80']=x80(V,k,head); return out
def tilt(d):
    a0=aim(V,k3,d); return {dd:(fly(V,k3,a0+dd,d)['y']-3.5)*12 for dd in (-1,-0.5,-0.25,0.25,0.5,1)}
def height(job):
    h,d=job; a=aim(V,k3,d,target=h); r=fly(V,k3,a,d) if a is not None else None
    return h,d,a,(r['t'] if r else None),(r['v'] if r else None),(r['fall'] if r else None)
def chrono(dv):
    out={}
    for d in D:
        a0=aim(V,k3,d); r=fly(V+dv,k3,a0,d); out[d]=dict(t=r['t'],miss_in=(r['y']-3.5)*12,fps=r['v'])
    return dv,out
if __name__=='__main__':
    O=sys.argv[1]; os.makedirs(O,exist_ok=True); R={}
    # cover, ideal: 3 g .685, 300 fps, 70F sea level, no wind, aimed at a 3.5 ft target 150 ft away
    a=aim(300,k3,150); P=path(300,k3,a,dt=1e-4,xmax=150); r=fly(300,k3,a,150)
    R['cover']=dict(aim=a,t=r['t'],fps=r['v'],peak=r['peak'],pts=[(p[0],p[1],p[2]) for p in P[::50]]+[(150.0,3.5,r['t'])])
    # flight time along one aimed 150 ft shot at 290
    a=aim(V,k3,150); P=path(V,k3,a,dt=1e-4,xmax=150)
    tx=lambda X:next(p[2] for p in P if p[0]>=X)
    R['seg']=dict(aim=a,t={x:tx(x) for x in (0.001,50,100)}|{150:fly(V,k3,a,150)['t']},pts=[(p[0],p[1],p[2]) for p in P[::50]]+[(150.0,3.5,fly(V,k3,a,150)['t'])])
    # level shot at 290
    P=path(V,k3,0.0,dt=1e-4); R['level']=dict(land=P[-1][0],t=P[-1][2],pts=[(p[0],p[1]) for p in P[::50]]+[(P[-1][0],0.0)])
    C=[('t20','20°F, sea level',kball(3,0.685,20,0),0),('t40','40°F, sea level',kball(3,0.685,40,0),0),('t70','70°F, sea level',k3,0),('t95','95°F, sea level',kball(3,0.685,95,0),0),
       ('e1','70°F, 1,000 ft',kball(3,0.685,70,1000),0),('e3','70°F, 3,000 ft',kball(3,0.685,70,3000),0),('e5','70°F, 5,000 ft',kball(3,0.685,70,5000),0),('slc','Salt Lake City',kball(3,0.685,70,4226),0),('den','Denver',kball(3,0.685,70,5280),0),
       ('h50','90°F, 50% humid',kball(3,0.685,90,0,0.5),0),('h0','90°F, dry',kball(3,0.685,90,0,0),0),('h100','90°F, 100% humid',kball(3,0.685,90,0,1.0),0),
       ('w10h','10 mph headwind',k3,10),('w5h','5 mph headwind',k3,5),('w5t','5 mph tailwind',k3,-5),('w10t','10 mph tailwind',k3,-10),
       ('d10','10% more drag',k3*1.1,0),('hot5','95°F, 5,000 ft',kball(3,0.685,95,5000),0)]
    with Pool(4) as p:
        R['cond']={c['key']:c for c in p.map(cond,C)}
        R['tilt']=dict(zip(D,p.map(tilt,D)))
        R['heights']=p.map(height,[(h,d) for h in (6,5,3.5,2,1.5) for d in D])
        R['chrono']=dict(p.map(chrono,(-10,-5,0,5,10)))
    # what makes 10% more drag (k = rho Cd A / 2m)
    r70=rho(70,0); T70=(70-32)*5/9+273.15
    R['drag10']=dict(colder_F=((T70/1.1)-273.15)*9/5+32, bigger_cal=0.685*math.sqrt(1.1), lighter_g=3.0/1.1, cd_rise=0.10,
                     elev_lower_ft=None)
    # bad-day race: where each step's aimed 150 ft shot is when the green ball lands
    B=json.load(open(sys.argv[2])); S=B['steps']; tg=S[0]['d']['150']['t']; race=[]
    for s in S:
        k=s['k']; w=(-s['head_mph']*MPH,0.0); a=aim(s['v'],k,150,wind=w); P=path(s['v'],k,a,wind=w,dt=1e-4,xmax=150)
        xg=next((p[0] for p in P if p[2]>=tg),150.0); race.append(dict(key=s['key'],x_at_green=xg,t=s['d']['150']['t'],fps=s['d']['150']['fps'],ftlb=s['d']['150']['ftlb'],x80=s['x80']))
    R['race']=dict(t_green=tg,steps=race)
    json.dump(R,open(O+'/data5.json','w'),indent=1)
    print(json.dumps({k:R[k] for k in ('race','drag10')},indent=0)[:1500])
