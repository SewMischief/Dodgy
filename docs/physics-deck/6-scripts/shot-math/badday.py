# Bad paint, bad day build-up vs good paint on a perfect day. Each step makes it worse.
# Air density scales drag k (k is proportional to air density). Baseline k: 70F, sea level, dry = 1.1996 kg/m3.
import math,json
from precise import solve,k,S,en
from redball import hit,KR
def rho(TF,elev_ft,rh):
    T=(TF-32)*5/9+273.15; P=101325*(1-2.25577e-5*elev_ft*0.3048)**5.25588
    es=610.94*math.exp(17.625*(T-273.15)/(T-273.15+243.04)); e=rh*es
    return (P-e)/(287.05*T)+e/(461.5*T)
R0=rho(70,0,0.0)
AIR={'best':(95,5280,0.5),'normal':(70,0,0.0),'worst':(20,0,0.0)}
MPH=5280/3600
def k3(m,cal): return k(m)*S*(cal/0.685)**2
STEPS=[('perfect','Good paint, perfect day',4.0,0.690,300,'best',0),
('light','Light paint: 2.5 g',2.5,0.685,300,'best',0),
('slow','Slower: 270 fps',2.5,0.685,270,'best',0),
('air','Cold, dense air: 20°F at sea level',2.5,0.685,270,'worst',0),
('wind','10 mph side wind',2.5,0.685,270,'worst',10)]
out={'rho':{a:rho(*v) for a,v in AIR.items()},'steps':[]}
print({a:round(v/R0,3) for a,v in out['rho'].items()})
for key,lab,m,cal,v,air,wmph in STEPS:
    kk=k3(m,cal)*out['rho'][air]/R0; row=dict(key=key,label=lab,m=m,cal=cal,v=v,air=air,wind_mph=wmph,k=kk,d={})
    for d in (100,150):
        a,t,vi=solve(v,kk,3.5,float(d)); y,z,tt,sp=hit(v,kk,math.radians(a),d,(0,wmph*MPH)); e,F=en(m,sp)
        row['d'][d]=dict(aim=a,t=tt,fps=sp,ftlb=e,lbf=F,drift_in=abs(z)*12,up_in=(y-3.5)*12)
    lo,hi=50.0,400.0
    for _ in range(14):
        mid=(lo+hi)/2
        if solve(v,kk,3.5,mid)[2]>80: lo=mid
        else: hi=mid
    row['x80']=(lo+hi)/2
    out['steps'].append(row)
    r=row['d'][150]; print(key,round(row['x80']),round(r['t'],2),round(r['fps']),round(r['ftlb'],2),round(r['drift_in'],1),round(r['aim'],2))
# twist: same bad paint (2.5 g, 270) in humid high air vs cold sea level
tw={}
for air in ('worst','best'):
    kk=k3(2.5,0.685)*out['rho'][air]/R0; a,t,vi=solve(270,kk,3.5,150.0); tw[air]=dict(t=t,fps=vi,ftlb=en(2.5,vi)[0])
out['twist']=tw; print('twist',tw)
json.dump(out,open('/tmp/red/badday.json','w'))
