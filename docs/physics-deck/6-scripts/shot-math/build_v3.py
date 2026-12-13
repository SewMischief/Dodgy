# v3 data package builder: every shot table on the v3 model (model3.py). Writes CSVs to argv[1].
import csv,json,math,sys,os
from multiprocessing import Pool
from model3 import *
O=sys.argv[1]; os.makedirs(O,exist_ok=True)
MPH=5280/3600; D=[50,75,100,125,150]; J=1.355818; N=4.448222; KG=0.4535924
def ext(m,v): e=energy(m,v); f=force_lbf(m,v); return [e,e*J,f,f*N,f*KG]
def job_shot(a):
    d,m,v=a; k=kball(m,0.685); ang=aim(v,k,d)
    if ang is None: return None
    r=fly(v,k,ang,d); arc=[]
    for x in list(range(0,d,10))+[d]:
        if x==0: arc.append((0,5.0,0.0,float(v))); continue
        q=fly(v,k,ang,x); arc.append((x,q['y'],q['t'],q['v']))
    return dict(d=d,m=m,v=v,aim=ang,t=r['t'],fps=r['v'],peak=r['peak'],arc=arc)
WN={'no wind':(0,0),'headwind':(-5*MPH,0),'tailwind':(5*MPH,0),'from left (pushes right)':(0,5*MPH),'from right (pushes left)':(0,-5*MPH)}
def job_wind(a):
    d,m,v=a; k=kball(m,0.685); ang=aim(v,k,d); out=[]
    for n,w in WN.items():
        r=fly(v,k,ang,d,wind=w); out.append([d,m,v,n,ang,(r['y']-3.5)*12,r['z']*12,r['t'],r['v']]+ext(m,r['v']))
    return out
def job_bounce(a):
    m,v=a; k=kball(m,0.685); out=[]
    for d in range(50,401,10):
        ang=aim(v,k,d)
        if ang is None: break
        r=fly(v,k,ang,d); out.append([d,m,v,ang,r['v'],energy(m,r['v'])])
    return out
if __name__=='__main__':
    grid=[(d,m,v) for d in D for m in (2.5,3.0,3.5,4.0) for v in (260,270,280,290,300)]
    with Pool(4) as p:
        S=p.map(job_shot,grid); Wd=p.map(job_wind,[(d,m,v) for d in D for m in (3.0,3.5) for v in (260,270,280,290,300)])
        B=p.map(job_bounce,[(m,v) for m in (2.5,3.0,3.5) for v in (270,280,290,300)])
    f5=lambda x:f'{x:.5f}'
    with open(O+'/1-shot-numbers.csv','w',newline='') as f:
        w=csv.writer(f); w.writerow('target_ft,ball_g,muzzle_fps,aim_up_deg,flight_s,arrives_fps,peak_ft,energy_ftlb,energy_J,force_lbf,force_N,force_kgf,energy_point_blank_ftlb,energy_point_blank_J,force_point_blank_lbf,force_point_blank_N,force_point_blank_kgf'.split(','))
        for s in S:
            if s: w.writerow([s['d'],s['m'],s['v']]+[f5(x) for x in [s['aim'],s['t'],s['fps'],s['peak']]+ext(s['m'],s['fps'])+ext(s['m'],s['v'])])
    with open(O+'/2-shot-arcs.csv','w',newline='') as f:
        w=csv.writer(f); w.writerow('target_ft,ball_g,muzzle_fps,at_ft,height_ft,time_s,speed_fps,energy_ftlb,energy_J,force_lbf,force_N,force_kgf'.split(','))
        for s in S:
            if s:
                for x,y,t,v in s['arc']: w.writerow([s['d'],s['m'],s['v'],x]+[f5(q) for q in [y,t,v]+ext(s['m'],v)])
    with open(O+'/3-wind-5mph.csv','w',newline='') as f:
        w=csv.writer(f); w.writerow('target_ft,ball_g,muzzle_fps,wind_5mph,aim_up_deg,up_in,right_in,flight_s,arrives_fps,energy_ftlb,energy_J,force_lbf,force_N,force_kgf'.split(','))
        for blk in Wd:
            for r in blk: w.writerow(r[:4]+[f5(x) for x in r[4:]])
    with open(O+'/7-break-or-bounce.csv','w',newline='') as f:
        w=csv.writer(f); w.writerow('target_ft,ball_g,muzzle_fps,aim_up_deg,arrives_fps,energy_ftlb'.split(','))
        for blk in B:
            for r in blk: w.writerow(r[:3]+[f'{r[3]:.3f}',f'{r[4]:.2f}',f'{r[5]:.4f}'])
    print('done',sum(1 for s in S if s),'shots')
