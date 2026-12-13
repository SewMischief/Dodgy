# v3 ball model (Dec 12, after Goldy's audit). Point mass, quadratic drag, RK4, 3D with wind.
# Drag basis (audit F5, F16): Cd fit to the chrono test (DXS Silver .683, 3 g, 290.52 -> 205.71 fps over 50 ft,
# 1,000 ft, 70F; mcarterbrown First Strike thread). k = rho*Cd*A/(2m). Dry air, ideal gas, standard-atmosphere pressure.
import math
G=32.174; FT=0.3048
def rho(TF,elev_ft,rh=0.0):
    T=(TF-32)*5/9+273.15; P=101325*(1-2.25577e-5*elev_ft*FT)**5.25588
    es=610.94*math.exp(17.625*(T-273.15)/(T-273.15+243.04)); e=rh*es
    return (P-e)/(287.05*T)+e/(461.5*T)
def area(cal): return math.pi*(cal*0.0254/2)**2
def kfrom(cd,m,cal,r): return r*cd*area(cal)/(2*m/1000)*FT
# fit Cd: level shot from 5 ft, ends EXACTLY at 50 ft (fly() interpolates the last step).
# C37 fix: the old fit stopped on the first step past 50 ft, so it saw a slightly slower ball and fit Cd 0.497466 (0.007% low).
def fit_cd():
    lo,hi=0.3,0.7; r=rho(70,1000)
    for _ in range(40):
        cd=(lo+hi)/2
        if fly(290.52,kfrom(cd,3.0,0.683,r),0.0,50.0,ground=False)['v']>205.71: lo=cd
        else: hi=cd
    return (lo+hi)/2
CD=0.4970  # filled by fit_cd() at the end of this file
def kball(m,cal,TF=70,elev=0,rh=0.0): return kfrom(CD,m,cal,rho(TF,elev,rh))
def fly(v0,k,a_deg,d,wind=(0.0,0.0),h0=5.0,dt=1e-4,ground=True):
    """Fly to downrange distance d. wind=(wx tail+, wz right+) ft/s. Returns dict or None if it hits ground first."""
    a=math.radians(a_deg); s=[0.0,h0,0.0,v0*math.cos(a),v0*math.sin(a),0.0]; t=0.0
    def f(s):
        rx=s[3]-wind[0]; rz=s[5]-wind[1]; ry=s[4]; r=math.sqrt(rx*rx+ry*ry+rz*rz)
        return [s[3],s[4],s[5],-k*r*rx,-k*r*ry-G,-k*r*rz]
    peak=h0
    while True:
        k1=f(s); k2=f([s[i]+k1[i]*dt/2 for i in range(6)]); k3=f([s[i]+k2[i]*dt/2 for i in range(6)]); k4=f([s[i]+k3[i]*dt for i in range(6)])
        n=[s[i]+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6 for i in range(6)]
        if n[0]>=d:
            q=(d-s[0])/(n[0]-s[0]); p=[s[i]+q*(n[i]-s[i]) for i in range(6)]
            return dict(y=p[1],z=p[2],t=t+q*dt,v=math.sqrt(p[3]**2+p[4]**2+p[5]**2),peak=peak,fall=math.degrees(math.atan2(-p[4],p[3])))
        if ground and n[1]<0: return None
        if t>30: return dict(y=-1e9,z=0.0,t=t,v=0.0,peak=peak,fall=90.0)  # stalled short of d (e.g. strong headwind): never arrives
        s=n;t+=dt;peak=max(peak,s[1])
def aim(v0,k,d,target=3.5,h0=5.0,cap=15.0,wind=(0.0,0.0)):
    """Low-arc aim angle to hit target height at d. Returns None if it needs more than cap degrees (audit F30)."""
    def h(a):
        r=fly(v0,k,a,d,wind=wind,h0=h0,ground=False); return r['y']
    if h(cap)<target: return None
    lo,hi=-20.0,cap
    for _ in range(40):
        m=(lo+hi)/2
        if h(m)<target: lo=m
        else: hi=m
    return (lo+hi)/2
def energy(m,v):  # ft*lb
    ms=v*FT; return 0.5*m/1000*ms**2*0.737562
CRUSH_M=(1/3)*0.0254  # 1/3 in (audit F18). A guess, no source.
def force_lbf(m,v): return energy(m,v)/0.737562/CRUSH_M*0.224809
CD=fit_cd()
if __name__=='__main__':
    print('Cd',CD,'k 3g .685 70F sea',kball(3.0,0.685),'k chrono',kball(3.0,0.683,70,1000))
