# v3 paint-section numbers for the three reference balls: speed along a 150 ft shot, energy, crosswind drift,
# and cause and effect at 150 ft (each ball in its own air, calm baseline). Writes argv[1]/paint3.json + CSV.
import json,csv,sys
from multiprocessing import Pool
from model3 import *
MPH=5280/3600
B={'green':dict(m=4.0,cal=0.690,v=300,TF=95,elev=1000,head=0,cross=5),
   'white':dict(m=3.0,cal=0.685,v=285,TF=70,elev=0,head=0,cross=5),
   'red':dict(m=2.5,cal=0.680,v=270,TF=35,elev=0,head=10,cross=10)}
def job(name):
    b=B[name]; k=kball(b['m'],b['cal'],b['TF'],b['elev']); hw=(-b['head']*MPH,0.0)
    a=aim(b['v'],k,150.0,wind=hw); along=[(0,b['v'])]+[(x,fly(b['v'],k,a,float(x),wind=hw)['v']) for x in range(10,151,10)]
    dist={}
    for d in (50,75,100,125,150):
        ad=aim(b['v'],k,float(d),wind=hw); r=fly(b['v'],k,ad,float(d),wind=hw); a0=aim(b['v'],k,float(d))
        dist[d]=dict(fps=r['v'],ftlb=energy(b['m'],r['v']),lbf=force_lbf(b['m'],r['v']),t=r['t'],cross_in=abs(fly(b['v'],k,a0,float(d),wind=(0,b['cross']*MPH))['z'])*12)
    a0=aim(b['v'],k,150.0); y=lambda **q:(fly(q.get('v',b['v']),q.get('k',k),q.get('a',a0),150.0,wind=q.get('w',(0,0)))['y']-3.5)*12
    m2=b['m']+0.5; k2=kball(m2,b['cal'],b['TF'],b['elev'])
    ce=dict(cross5=abs(fly(b['v'],k,a0,150.0,wind=(0,5*MPH))['z'])*12,tilt=y(a=a0+0.5),heavier=y(k=k2),drag10=y(k=k*1.1),head5=y(w=(-5*MPH,0)),slower10=y(v=b['v']-10))
    return name,dict(k=k,aim150=a,along=along,dist=dist,ce=ce,barrel_ftlb=energy(b['m'],b['v']),**b)
if __name__=='__main__':
    with Pool(3) as p: R=dict(p.map(job,list(B)))
    json.dump(R,open(sys.argv[1]+'/paint3.json','w'),indent=1)
    with open(sys.argv[1]+'/8-three-balls-cause-effect-150ft.csv','w',newline='') as f:
        w=csv.writer(f); w.writerow(['ball','cause','miss_in','note'])
        L=dict(cross5='5 mph crosswind (sideways)',tilt='Barrel tilted 0.5 deg high',heavier='Paint 0.5 g heavier, same aim',drag10='10% more drag',head5='5 mph headwind',slower10='10 fps slower')
        for n,r in R.items():
            for kk,v in r['ce'].items(): w.writerow([n,L[kk],f'{v:.3f}','each ball in its own air, calm-air aim, one change at a time; + = high, - = low'])
    for n,r in R.items(): print(n,round(r['k'],6),{d:(round(x['fps']),round(x['ftlb'],2),round(x['cross_in'],1)) for d,x in r['dist'].items()},{k_:round(v,1) for k_,v in r['ce'].items()})
