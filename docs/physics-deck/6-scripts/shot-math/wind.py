import math,sys,json
from precise import solve,k,S,en
G=32.174; W=5*5280/3600
def hit(v0,kk,a,d,wind,h0=5.0,dt=5e-5):
    # x downrange, y up, z right. wind = (wx,wz) air velocity
    s=[0.0,h0,0.0,v0*math.cos(a),v0*math.sin(a),0.0]; t=0.0
    def f(s):
        rx=s[3]-wind[0]; ry=s[4]; rz=s[5]-wind[1]; r=math.sqrt(rx*rx+ry*ry+rz*rz)
        return [s[3],s[4],s[5],-kk*r*rx,-kk*r*ry-G,-kk*r*rz]
    while True:
        k1=f(s); k2=f([s[i]+k1[i]*dt/2 for i in range(6)]); k3=f([s[i]+k2[i]*dt/2 for i in range(6)]); k4=f([s[i]+k3[i]*dt for i in range(6)])
        n=[s[i]+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6 for i in range(6)]
        if n[0]>=d:
            q=(d-s[0])/(n[0]-s[0]); p=[s[i]+q*(n[i]-s[i]) for i in range(6)]
            return p[1],p[2],t+q*dt,math.sqrt(p[3]**2+p[4]**2+p[5]**2)
        s=n;t+=dt
WINDS={'none':(0,0),'tail':(W,0),'head':(-W,0),'left':(0,-W),'right':(0,W)}  # 'left' = wind blowing toward shooter's left
out=[]
for d in [int(x) for x in sys.argv[1:]]:
    for m in (3.0,3.5):
        for v in (260,270,280,290,300):
            a,_,_=solve(v,k(m)*S,3.5,float(d)); ar=math.radians(a)
            for wn,w in WINDS.items():
                y,z,t,sp=hit(v,k(m)*S,ar,d,w); e,F=en(m,sp)
                out.append(dict(d=d,m=m,v=v,wind=wn,up_in=(y-3.5)*12,right_in=z*12,t=t,fps=sp,ftlb=e,lbf=F,aim=a))
json.dump(out,open(f'wind_{"_".join(sys.argv[1:])}.json','w'))
