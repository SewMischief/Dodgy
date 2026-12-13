# Row-by-row check of the checker's Dec 12 bundle against our model3 (reads their CSVs as data only; runs none of their code).
# Usage: python3 compare7.py BUNDLE_DIR OUT_DIR
import csv,json,math,random,sys
from multiprocessing import Pool
from model3 import *
B,O=sys.argv[1],sys.argv[2]; MPH=5280/3600
BALLS={'standard':(3.0,0.685,290,70,0,0),'green':(4.0,0.690,300,95,1000,0),'white':(3.0,0.685,285,70,0,0),'red':(2.5,0.680,270,35,0,10)}
def aimx(v,k,d,target,h0,wind=(0.0,0.0),lo=-10.0,cap=15.0):
    # lo stays at -10 deg: a steep downward start into a headwind can stop the ball short of d, and fly(ground=False) would never return
    # coarse bisection with a 1e-3 s step, then secant steps with the full 1e-4 s step (same answer, ~10x faster)
    hc=lambda a:fly(v,k,a,d,wind=wind,h0=h0,ground=False,dt=1e-3)['y']
    h=lambda a:fly(v,k,a,d,wind=wind,h0=h0,ground=False)['y']
    if hc(cap)<target-0.01 and h(cap)<target: return None
    for _ in range(26):
        m=(lo+cap)/2
        if hc(m)<target: lo=m
        else: cap=m
    a0=(lo+cap)/2; a1=a0+1e-3; f0=h(a0)-target
    for _ in range(4):
        f1=h(a1)-target
        if abs(f1)<1e-9 or f1==f0: break
        a0,a1,f0=a1,a1-f1*(a1-a0)/(f1-f0),f1
    return a1
def t_heights(r):
    m,cal,v,TF,el,hw=BALLS[r['ball']]; k=kball(m,cal,TF,el); w=(-hw*MPH,0.0); d=float(r['target_ft']); th=float(r['target_height_ft'])
    a=aimx(v,k,d,th,5.0,w); f=fly(v,k,a,d,wind=w,ground=False) if a is not None else None
    return dict(file='1-target-heights',key=f"{r['ball']} {th} ft @ {d:.0f}",ours=None if a is None else [a,f['t'],f['v']],theirs=None if r['reachable']=='no' else [float(r['aim_up_deg'] or 'nan'),float(r['flight_s'] or 'nan'),float(r['arrives_fps'] or 'nan')])
def t_tip(r):
    m,cal,v,TF,el,hw=BALLS[r['ball']]; k=kball(m,cal,TF,el); w=(-hw*MPH,0.0); d=float(r['target_ft'])
    a=aimx(v,k,d,3.5,5.0,w); tilt=math.degrees(math.atan(1/355.6))
    up=(fly(v,k,a+tilt,d,wind=w,ground=False)['y']-3.5)*12; dn=(fly(v,k,a-tilt,d,wind=w,ground=False)['y']-3.5)*12
    return dict(file='2-barrel-tip-1mm',key=f"{r['ball']} @ {d:.0f}",ours=[d*12*math.tan(math.radians(tilt)),up,dn],theirs=[float(r['side_miss_in']),float(r['up_miss_tip_up_in']),float(r['down_miss_tip_down_in'])])
def t_shoot(r):
    k=kball(3.0,0.685); d=float(r['target_ft']); h0=float(r['shooting_height_ft']); a=aimx(290,k,d,3.5,h0); f=fly(290,k,a,d,h0=h0,ground=False)
    return dict(file='4-shooting-heights',key=f"{h0} ft @ {d:.0f}",ours=[a,f['t'],f['v']],theirs=[float(r['aim_up_deg'] or 'nan'),float(r['flight_s'] or 'nan'),float(r['arrives_fps'] or 'nan')])
CLOCK=lambda c:(int(c.split(':')[0])%12+int(c.split(':')[1])/60)*30
def t_grid(r):
    m=float(r['ball_g']);cal=float(r['cal_in']);v=float(r['muzzle_fps']);TF=float(r['air_temp_f']);rh=float(r['humidity_pct'])/100;d=float(r['target_ft'])
    k=kball(m,cal,TF,0,rh); a=aimx(v,k,d,3.5,5.0,lo=-10.0)
    if r['wind_from_clock']=='calm': w=(0.0,0.0)
    else:
        th=math.radians(CLOCK(r['wind_from_clock'])); W=float(r['wind_mph'])*MPH; w=(-W*math.cos(th),-W*math.sin(th))
    if a is None: return dict(file='full-grid',key=r['shot_id'],ours=None,theirs=None if not r['aim_up_deg'] else [float(r['aim_up_deg'] or 'nan')])
    f=fly(v,k,a,d,wind=w,ground=False)
    th_=[float(r['aim_up_deg'] or 'nan'),float(r['flight_s'] or 'nan'),float(r['arrives_fps'] or 'nan'),float(r['up_in'] or 'nan'),float(r['right_in'] or 'nan')]
    return dict(file='full-grid',key=r['shot_id'],ours=[a,f['t'],f['v'],(f['y']-3.5)*12,f['z']*12],theirs=th_,k=[k,float(r['k_per_ft'])])
def t_ext(r):
    m=float(r['ball_g']);cal=float(r['cal_in']);v=float(r['muzzle_fps']);TF=float(r['air_temp_f']);el=float(r['altitude_ft']);d=float(r['target_ft'])
    k=kball(m,cal,TF,el); W=float(r['wind_mph'])*MPH; wn=r['wind']
    w={'calm':(0,0),'headwind':(-W,0),'tailwind':(W,0),'crosswind from left':(0,W)}[wn]
    a=aimx(v,k,d,3.5,5.0,w if 'wind-aim' in r['aim_mode'] or 'into' in r['aim_mode'] else (0.0,0.0),lo=-10.0) if r['reachable']=='yes' else None
    if a is None: return dict(file='extended-table',key=str(r),ours=None,theirs=None)
    f=fly(v,k,a,d,wind=w,ground=False)
    return dict(file='extended-table',key=f"{r['ball']} {v:.0f} @{d:.0f} {wn} {W/MPH:.0f} {r['aim_mode']}",ours=[a,f['t'],f['v'],(f['y']-3.5)*12,f['z']*12],theirs=[float(r['aim_up_deg'] or 'nan'),float(r['flight_s'] or 'nan'),float(r['arrives_fps'] or 'nan'),float(r['up_in'] or 'nan'),float(r['right_in'] or 'nan')])
def run(job):
    f,r=job
    try: return f(r)
    except Exception as e: return dict(file=f.__name__,key=str(r)[:200],error=repr(e))
if __name__=='__main__':
    rd=lambda p:list(csv.DictReader(open(B+'/'+p)))
    rnd=random.Random(12); jobs=[]
    jobs+=[(t_heights,r) for r in rd('owner-request-1/1-target-heights.csv') if int(r['target_ft']) in (20,50,100,150,200)]
    jobs+=[(t_tip,r) for r in rd('owner-request-1/2-barrel-tip-1mm.csv') if int(r['target_ft']) in (50,100,150)]
    jobs+=[(t_shoot,r) for r in rd('owner-request-1/4-shooting-heights.csv') if int(r['target_ft']) in (20,50,100,150,200)]
    calm=rd('full-grid/grid-calm.csv'); jobs+=[(t_grid,r) for r in rnd.sample(calm,60)]
    wind=[]; 
    with open(B+'/full-grid/grid-wind.csv') as f:
        for i,r in enumerate(csv.DictReader(f)):
            if rnd.random()<60/239616: wind.append(r)
    jobs+=[(t_grid,r) for r in wind]
    ext=rd('extended-table/extended-shot-table.csv'); jobs+=[(t_ext,r) for r in rnd.sample(ext,40)]
    res=[]
    with Pool(4) as p:
        for i,r in enumerate(p.imap_unordered(run,jobs)):
            res.append(r)
            if i%20==0: json.dump(res,open(O+'/compare7.json','w')); print(i,len(jobs),flush=True)
    json.dump(res,open(O+'/compare7.json','w'),indent=1)
    print(len(res),'rows; ext aim modes',sorted(set(r['aim_mode'] for r in ext)))
