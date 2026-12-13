# Goldy's three reference balls (audit summary, Dec 12, 12:31 PM PT). Drag k scales with area/mass and air density.
import math,json
from precise import solve,k,S,en
from redball import hit
def rho(TF,elev_ft,rh):
    T=(TF-32)*5/9+273.15; P=101325*(1-2.25577e-5*elev_ft*0.3048)**5.25588
    es=610.94*math.exp(17.625*(T-273.15)/(T-273.15+243.04)); e=rh*es
    return (P-e)/(287.05*T)+e/(461.5*T)
R0=rho(70,0,0.0)
MPH=5280/3600
BALLS={'green':dict(m=4.0,cal=0.690,v=300,air=(95,1000,0.5),wind=0,label='Best: 4 g .690, 300 fps, 95F, 1,000 ft, no wind'),
'white':dict(m=3.0,cal=0.685,v=285,air=(70,0,0.0),wind=0,label='Middle: 3 g .685, 285 fps, 70F, sea level, no wind'),
'red':dict(m=2.5,cal=0.680,v=270,air=(35,0,0.0),wind=10,label='Worst: 2.5 g .680, 270 fps, 35F, sea level, 10 mph wind')}
out={}
for name,b in BALLS.items():
    kk=k(b['m'])*S*(b['cal']/0.685)**2*rho(*b['air'])/R0; rows=[]
    for d in (25,50,75,100,125,150,175,200,225,250):
        a,t,vi=solve(b['v'],kk,3.5,float(d))
        if a>14.99: break
        w=b['wind']*MPH
        y,z,th,vh=hit(b['v'],kk,math.radians(a),d,(-w,0))   # into the wind (headwind)
        y2,z2,tc,vc=hit(b['v'],kk,math.radians(a),d,(0,w))  # crosswind
        rows.append(dict(d=d,aim=a,t=t,fps=vi,ftlb=en(b['m'],vi)[0],t_head=th,fps_head=vh,low_in_head=(3.5-y)*12,cross_in=abs(z2)*12))
    out[name]=dict(b,k=kk,rho=rho(*b['air'])/R0,rows=rows)
    print(name,round(out[name]['rho'],3),[(r['d'],round(r['fps_head']),round(r['t_head'],2),round(r['cross_in'])) for r in rows])
json.dump(out,open('/tmp/red/three.json','w'))
