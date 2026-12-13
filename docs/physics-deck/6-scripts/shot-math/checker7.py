# Compare the checker's Dec 12 bundle summary with our model3 numbers (same baseline as v4: 3 g .685, 290 fps, 70F sea level, aimed at 150 ft).
import math,json,sys
from model3 import *
MPH=5280/3600
def at150(m=3.0,cal=0.685,v=290,TF=70,el=0,rh=0.0,wind=(0.0,0.0)):
    k=kball(m,cal,TF,el,rh); a=aim(v,k,150,wind=wind); r=fly(v,k,a,150,wind=wind); return r
O={}
r=at150(); O['std150']=dict(t=r['t'],fps=r['v'])
O['tip_deg']=math.degrees(math.atan(1/355.6))
O['wt690']=dict(ratio=(0.690/0.680)**3,g=3*(0.690/0.680)**3,face=(0.690/0.680)**2)
b=r['v']
O['sens']=dict(heavier1=at150(m=3.03)['v']-b, wider1_same_m=at150(cal=0.685*1.01)['v']-b, wider1_same_fill=at150(m=3*1.01**3,cal=0.685*1.01)['v']-b)
def d(a,b_): return abs(a['v']-b_['v'])
R={}
R['weight 2.5 vs 4 g']=d(at150(m=2.5),at150(m=4.0))
R['head vs tail 10 mph']=d(at150(wind=(-10*MPH,0)),at150(wind=(10*MPH,0)))
R['sea level vs 5,000 ft']=d(at150(),at150(el=5000))
R['diagonal 10 mph (45 deg head)']=d(at150(wind=(-10*MPH/math.sqrt(2),10*MPH/math.sqrt(2))),at150())
R['40 vs 100F']=d(at150(TF=40),at150(TF=100))
R['270 vs 300 fps']=d(at150(v=270),at150(v=300))
R['.680 vs .690 same weight']=d(at150(cal=0.680),at150(cal=0.690))
R['humidity 10 vs 90% at 70F']=d(at150(rh=0.1),at150(rh=0.9))
cw=at150(wind=(0,10*MPH)); R['crosswind 10 mph']=abs(cw['v']-b); O['cross10_in']=abs(cw['z'])*12
O['rank']=R
json.dump(O,open(sys.argv[1],'w'),indent=1)
print(json.dumps(O,indent=1))
