# "Max performance" red-line ball: 4 g, .690 cal, 300 fps (Goldy changed 310 to 300). Same setup as the deck:
# sea level 70F, 5 ft shooting height, 3.5 ft target, aimed shots, 5 mph wind.
# Drag k scales with area/mass: k = k(3 g .685) * (4/3)^-1 * (0.690/0.685)^2 = 0.005441 per ft.
import math,json,sys
from precise import solve,k,S,en,deriv
M=4.0; V=300.0; KR=k(M)*S*(0.690/0.685)**2
G=32.174; W=5*5280/3600
def path(v0,kk,a,dist,h0=5.0,dt=2e-5,step=1.0):
    s=(0.0,h0,v0*math.cos(a),v0*math.sin(a)); t=0.0; out=[(0,h0,0.0,v0)]; nxt=step
    while nxt<=dist+1e-9:
        k1=deriv(s,kk); s2=tuple(s[i]+k1[i]*dt/2 for i in range(4)); k2=deriv(s2,kk)
        s3=tuple(s[i]+k2[i]*dt/2 for i in range(4)); k3=deriv(s3,kk); s4=tuple(s[i]+k3[i]*dt for i in range(4)); k4=deriv(s4,kk)
        n=tuple(s[i]+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6 for i in range(4))
        while n[0]>=nxt and nxt<=dist+1e-9:
            f=(nxt-s[0])/(n[0]-s[0]); out.append((nxt,s[1]+f*(n[1]-s[1]),t+f*dt,math.hypot(s[2]+f*(n[2]-s[2]),s[3]+f*(n[3]-s[3])))); nxt+=step
        s=n;t+=dt
    return out
def hit(v0,kk,a,d,wind,h0=5.0,dt=5e-5):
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
WINDS={'none':(0,0),'tail':(W,0),'head':(-W,0),'left':(0,-W),'right':(0,W)}
if __name__=='__main__':
    O=sys.argv[1] if len(sys.argv)>1 else '/tmp/red'
    res={"V":V,"m":M,"cal":0.690,"k":KR,'shots':{},'arcs':{},'wind':[],'bounce':[]}
    for d in (50,75,100,125,150):
        a,t,vi=solve(V,KR,3.5,float(d)); e,F=en(M,vi); pe,pf=en(M,V)
        p=path(V,KR,math.radians(a),d)
        res['shots'][d]=dict(aim=a,t=t,fps=vi,ftlb=e,lbf=F,muzzle_ftlb=pe,muzzle_lbf=pf,peak=max(q[1] for q in p))
        res['arcs'][d]=p
        for wn,w in WINDS.items():
            y,z,tt,sp=hit(V,KR,math.radians(a),d,w); e2,F2=en(M,sp)
            res['wind'].append(dict(d=d,wind=wn,up_in=(y-3.5)*12,right_in=z*12,t=tt,fps=sp,ftlb=e2,lbf=F2,aim=a))
    for d in range(10,301,10):
        a,t,vi=solve(V,KR,3.5,float(d))
        if a>14.99: break
        res['bounce'].append((d,vi))
    json.dump(res,open(f'{O}/red.json','w'))
    for d,s in res['shots'].items(): print(d,{k2:round(v2,3) for k2,v2 in s.items()})
    print([w for w in res['wind'] if w['wind']=='left'])
    print(res['bounce'])
