# v3 key numbers: the three reference balls (Goldy's audit summary) + the deck's standard 3 g at 290 fps.
import json,csv,sys
from model3 import *
MPH=5280/3600
BALLS={
'green':dict(m=3.5,cal=0.690,v=300,TF=95,elev=1000,wind_mph=0,wind_dir='none',desc='Best: 3.5 g .690, 300 fps, 95F, 1,000 ft, dry air, no wind'),
'white':dict(m=3.0,cal=0.685,v=285,TF=70,elev=0,wind_mph=0,wind_dir='none',desc='Middle: 3 g .685, 285 fps, 70F, sea level, dry air, no wind'),
'red':dict(m=2.5,cal=0.680,v=270,TF=35,elev=0,wind_mph=10,wind_dir='head',desc='Worst: 2.5 g .680, 270 fps, 35F, sea level, dry air, 10 mph headwind (crosswind on wind charts)'),
'standard':dict(m=3.0,cal=0.685,v=290,TF=70,elev=0,wind_mph=0,wind_dir='none',desc='Deck standard: 3 g .685, 290 fps, 70F, sea level, dry air, no wind')}
D=(50,75,100,125,150)
rows=[]; curves={}
for name,b in BALLS.items():
    k=kball(b['m'],b['cal'],b['TF'],b['elev']); W=b['wind_mph']*MPH; head=(-W,0.0) if b['wind_dir']=='head' else (0.0,0.0)
    for d in D:
        a=aim(b['v'],k,d,wind=head)
        if a is None: rows.append(dict(ball=name,target_ft=d,note='needs more than 15 deg')); continue
        r=fly(b['v'],k,a,d,wind=head)
        a0=aim(b['v'],k,d); c5=fly(b['v'],k,a0,d,wind=(0,5*MPH)); c10=fly(b['v'],k,a0,d,wind=(0,10*MPH))
        rows.append(dict(ball=name,target_ft=d,aim_deg=round(a,3),flight_s=round(r['t'],4),arrives_fps=round(r['v'],2),energy_ftlb=round(energy(b['m'],r['v']),3),force_lbf=round(force_lbf(b['m'],r['v']),1),peak_ft=round(r['peak'],2),drift_5mph_cross_in=round(abs(c5['z'])*12,2),drift_10mph_cross_in=round(abs(c10['z'])*12,2)))
    cur=[(0,b['v'])]; x80=None
    for d in range(10,401,10):
        a=aim(b['v'],k,d,wind=head)
        if a is None: break
        v=fly(b['v'],k,a,d,wind=head)['v']; cur.append((d,v))
        if x80 is None and v<80:
            p=cur[-2]; x80=p[0]+(p[1]-80)/(p[1]-v)*(d-p[0])
    curves[name]=dict(curve=cur,x80=x80,k=k,**b)
    print(name,round(k,6),'x80',x80 and round(x80),[ (r['target_ft'],r.get('flight_s'),r.get('arrives_fps'),r.get('drift_5mph_cross_in')) for r in rows if r['ball']==name])
O=sys.argv[1] if len(sys.argv)>1 else '/tmp/red'
json.dump(dict(Cd=CD,balls=curves,rows=rows),open(O+'/three3.json','w'))
with open(O+'/key-numbers-v3.csv','w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=['ball','target_ft','aim_deg','flight_s','arrives_fps','energy_ftlb','force_lbf','peak_ft','drift_5mph_cross_in','drift_10mph_cross_in','note']); w.writeheader(); [w.writerow(r) for r in rows]
