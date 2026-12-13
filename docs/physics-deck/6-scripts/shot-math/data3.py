# v3 extra tables: cause and effect at 150 ft (3 g, 290), aim and spread, bad-day build-up, air twist, snake CSV.
import csv,json,math,sys,os
from multiprocessing import Pool
from model3 import *
MPH=5280/3600; O=sys.argv[1]; os.makedirs(O,exist_ok=True)
k3=kball(3.0,0.685); V=290
def off(v=V,k=k3,a=None,wind=(0,0),d=150.0):
    return fly(v,k,a,d,wind=wind)
def ce_job(i):
    a=aim(V,k3,150.0)
    if i==0: return ('5 mph crosswind',abs(off(a=a,wind=(0,5*MPH))['z'])*12,'sideways')
    if i==1: return ('Barrel tilted 0.5° high',(off(a=a+0.5)['y']-3.5)*12,'high')
    if i==2: return ('3.5 g paint, same aim',(off(a=a,k=kball(3.5,0.685))['y']-3.5)*12,'high')
    if i==3: return ('Ball with 10% more drag',(off(a=a,k=k3*1.1)['y']-3.5)*12,'low')
    if i==4: return ('10 fps slower (280)',(off(a=a,v=280)['y']-3.5)*12,'low')
    if i==5: return ('5 mph headwind',(off(a=a,wind=(-5*MPH,0))['y']-3.5)*12,'low')
    if i==6: return ('1 mm wobble at the tip',150*12*math.tan(math.atan(1/355.6)),'any way')
GREEN=dict(m=4.0,cal=0.690,v=300,TF=95,elev=1000)
STEPS=[('perfect','Good paint, perfect day (green)',4.0,0.690,300,95,1000,0),
('light','Light paint: 2.5 g .680',2.5,0.680,300,95,1000,0),
('slow','Slower: 270 fps',2.5,0.680,270,95,1000,0),
('air','Cold, dense air: 35°F at sea level',2.5,0.680,270,35,0,0),
('wind','10 mph headwind (= red ball)',2.5,0.680,270,35,0,10)]
def step_job(s):
    key,lab,m,cal,v,TF,el,wm=s; k=kball(m,cal,TF,el); head=(-wm*MPH,0.0); out=dict(key=key,label=lab,m=m,cal=cal,v=v,TF=TF,elev=el,head_mph=wm,k=k,d={})
    for d in (100,150):
        a=aim(v,k,d,wind=head); r=fly(v,k,a,d,wind=head); a0=aim(v,k,d)
        c=fly(v,k,a0,d,wind=(0,10*MPH)); c5=fly(v,k,a0,d,wind=(0,5*MPH))
        out['d'][str(d)]=dict(aim=a,t=r['t'],fps=r['v'],ftlb=energy(m,r['v']),lbf=force_lbf(m,r['v']),peak=r['peak'],cross10_in=abs(c['z'])*12,cross5_in=abs(c5['z'])*12)
    cur=[(0,v)]; x80=None
    for d in range(10,401,10):
        a=aim(v,k,d,wind=head)
        if a is None: break
        u=fly(v,k,a,d,wind=head)['v']; cur.append((d,u))
        if x80 is None and u<80: p=cur[-2]; x80=p[0]+(p[1]-80)/(p[1]-u)*(d-p[0])
    out['x80']=x80; out['last_ft']=cur[-1][0]; return out
def twist_job(air):
    TF,el=air; k=kball(2.5,0.680,TF,el); a=aim(270,k,150.0); r=fly(270,k,a,150.0)
    return dict(TF=TF,elev=el,rho=rho(TF,el),k=k,aim=a,t=r['t'],fps=r['v'],ftlb=energy(2.5,r['v']))
if __name__=='__main__':
    with Pool(4) as p:
        CE=p.map(ce_job,range(7)); ST=p.map(step_job,STEPS); TW=p.map(twist_job,[(35,0),(95,1000)])
    CE.sort(key=lambda r:-abs(r[1]))
    with open(O+'/5-cause-and-effect-150ft.csv','w') as f:
        w=csv.writer(f); w.writerow(['cause','miss_in','direction']); [w.writerow([c,f'{abs(m):.5f}',d]) for c,m,d in CE]
    with open(O+'/4-aim-and-spread.csv','w',newline='') as f:
        w=csv.writer(f); w.writerow(['target_ft','tip_moves_mm','swing_deg','miss_in','typical_spread_across_in','notes'])
        for d in (50,75,100,125,150):
            for mm in (1,2,5,10):
                sw=math.atan(mm/355.6); w.writerow([d,mm,f'{math.degrees(sw):.5f}',f'{d*12*math.tan(sw):.5f}',f'{d*12/50:.5f}','Pivot at the back of a 14 in barrel; pure angle, straight line. Spread = typical field estimate, not measured (about 1 ft at 50 ft, 2 ft at 100 ft, straight-line beyond).'])
    json.dump(dict(steps=ST,twist=dict(worst=TW[0],best=TW[1])),open(O+'/bad-day-v3.json','w'),indent=1)
    with open(O+'/9-bad-day-steps.csv','w',newline='') as f:
        w=csv.writer(f); w.writerow(['step','label','ball_g','cal_in','muzzle_fps','air_F','elev_ft','headwind_mph','k_per_ft','target_ft','aim_deg','flight_s','arrives_fps','energy_ftlb','force_lbf','peak_ft','drift_5mph_cross_in','drift_10mph_cross_in','reach_80fps_ft'])
        for s in ST:
            for d,r in s['d'].items(): w.writerow([s['key'],s['label'],s['m'],s['cal'],s['v'],s['TF'],s['elev'],s['head_mph'],f"{s['k']:.6f}",d,f"{r['aim']:.3f}",f"{r['t']:.4f}",f"{r['fps']:.2f}",f"{r['ftlb']:.3f}",f"{r['lbf']:.1f}",f"{r['peak']:.2f}",f"{r['cross5_in']:.2f}",f"{r['cross10_in']:.2f}",f"{s['x80']:.0f}" if s['x80'] else ''])
    print([(c,round(abs(m),1)) for c,m,d in CE])
    for s in ST: print(s['key'],round(s['k'],6),{d:(round(r['t'],3),round(r['fps'],1),round(r['ftlb'],2),round(r['cross10_in'],1)) for d,r in s['d'].items()},'x80',s['x80'] and round(s['x80']))
    print('twist',{k_:(round(v['t'],3),round(v['fps'],1),round(v['rho'],4)) for k_,v in dict(worst=TW[0],best=TW[1]).items()})
