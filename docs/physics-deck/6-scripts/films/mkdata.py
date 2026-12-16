# Data for the Deck B-F films (Goldy, Dec 16: "update the whole deck where you can"). Same model as the slides (model3).
import sys,json,math
sys.path.insert(0,'/mnt/project-files/physics-deck/source/shot-math')
from model3 import *
from data5 import path
MPH=5280/3600; r3=lambda v,n=3: round(v,n)
def thin(P,step=0.004):
    o=[];last=-1
    for p in P:
        if p[2]-last>=step-1e-9: o.append(p); last=p[2]
    if o[-1] is not P[-1]: o.append(P[-1])
    return o
# B race: three reference balls, aimed 150 ft shot, time at every foot
B={'green':(3.5,.690,300,95,1000,0),'white':(3.0,.685,285,70,0,0),'red':(2.5,.680,270,35,0,10)}
race={}
for n,(m,cal,v,TF,el,hw) in B.items():
    k=kball(m,cal,TF,el); w=(-hw*MPH,0.0); a=aim(v,k,150,wind=w); P=path(v,k,a,wind=w,dt=1e-4,xmax=150.5)
    T=[];j=0
    for d in range(0,151):
        while P[j][0]<d: j+=1
        p0=P[max(j-1,0)];p1=P[j];f=0 if p1[0]==p0[0] else (d-p0[0])/(p1[0]-p0[0]); T.append(r3(p0[2]+f*(p1[2]-p0[2]),4))
    spd=[r3(fly(v,k,a,d,wind=w)['v'],1) for d in (50,75,100,125,150)]
    race[n]=dict(T=T,aim=r3(a),v=v,spd=spd); print(n,'aim',r3(a),[T[d] for d in (50,75,100,125,150)],spd)
json.dump(race,open('/tmp/films/race/data.json','w'))
# C lane: 3 g 290 aimed 150 shot, local ball speed and time at 50 and 150 ft
k=kball(3.0,.685); a=aim(290,k,150)
lane={}
for x in (50,150):
    r=fly(290,k,a,x); u=30.0; te=(15/12+0.685/12)/u+(18/12)/r['v']
    lane[x]=dict(v=r3(r['v'],2),t=r3(r['t'],4),window=r3(te,5),open105=r3(1-10.5*te,4)); print('lane',x,lane[x])
json.dump(lane,open('/tmp/films/lane/data.json','w'))
# D wind: 5 mph crosswind, aimed for no wind, 3 g 290: x, z(in), t
wind={'shots':[]}
for d in (50,75,100,125,150):
    a=aim(290,k,d); pts=[]
    for i in range(1,d+1):
        r=fly(290,k,a,i,wind=(0,5*MPH)); pts.append([r3(r['t'],4),i,r3(r['z']*12,2)])
    pts.insert(0,[0,0,0]); wind['shots'].append(dict(d=d,T=pts[-1][0],z=pts[-1][2],pts=pts)); print('wind',d,pts[-1])
json.dump(wind,open('/tmp/films/wind-live/data.json','w'))
# E lob: tilts calm + 89.3 into 10 mph headwind
lob={'shots':[]}
for tl in (0,15,30,45,60,75,89.3):
    P=thin(path(290,k,tl,dt=1e-3,xmax=1e9)); lob['shots'].append(dict(a=tl,T=r3(P[-1][2]),land=r3(P[-1][0],1),peak=r3(max(p[1] for p in P),1),pts=[[r3(p[2]),r3(p[0],2),r3(p[1],2)] for p in P]))
P=thin(path(290,k,89.3,wind=(-10*MPH,0),dt=1e-3,xmax=1e9)); lob['blooper']=dict(a=89.3,T=r3(P[-1][2]),land=r3(P[-1][0],1),peak=r3(max(p[1] for p in P),1),pts=[[r3(p[2]),r3(p[0],2),r3(p[1],2)] for p in P])
for s in lob['shots']+[lob['blooper']]: print('lob',s['a'],s['T'],s['land'],s['peak'])
json.dump(lob,open('/tmp/films/lob-live/data.json','w'))
# F lead: runner 30 ft/s crossing at d, ball aimed shots (flight times)
lead={'shots':[]}
for d in (50,75,100,125,150):
    a=aim(290,k,d); P=path(290,k,a,dt=1e-3,xmax=d+0.5); T=fly(290,k,a,d)['t']
    lead['shots'].append(dict(d=d,T=r3(T,4),lead=r3(30*T,2),pts=[[r3(p[2]),r3(p[0],2)] for p in thin(P)])); print('lead',d,r3(T),r3(30*T,1))
json.dump(lead,open('/tmp/films/lead-live/data.json','w'))
