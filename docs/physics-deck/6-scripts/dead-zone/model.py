import json,math,numpy as np
FT=np.array(json.load(open('/tmp/dz/fly290_5ft.json')))  # open field: 5 ft standing/running target (F6); 0-200 ft
def tfly(d): return np.interp(d,FT[:,0],FT[:,1])
def trun(d):  # Goldy: 10yd 2.0s, 20yd 3.0s, 40yd 5.0s -> 7.5 t^2 to 30 ft, then 30 ft/s
    d=np.asarray(d,float); return np.where(d<=30,np.sqrt(d/7.5),2+(d-30)/30)
REACT=0.5
# bunkers, left half + center (x along length 0-150, y across 0-120; y<60 = Dorito side)
L=[('temple',17.6,20,4,4),('dorito',32.1,17,5,5),('dorito',45.6,13,5,5),('dorito',58.8,13,5,5),
   ('mw',75.2,15.2,1.7,6.6),('brick',28,34.1,3.3,6.5),('can',11.7,40.4,3.4,3.4),('can',41.5,42.2,3.3,3.3),
   ('tree',59.9,40.4,2.6,2.6),('tree',69.8,40.4,2.6,2.6),('gw',75,51.6,5.2,3),('gb',75,60.1,4,9.5),('gw',75,67.8,5.2,5.3),
   ('temple',27.4,60,4,4),('maya',57.3,67.7,4.5,4.5),('maya',11.8,77.8,4.5,4.5),('cake',37.7,81.7,3.4,3.4),
   ('mw',50.9,83.7,1.7,6.2),('mw',75.2,83.7,1.7,6.2),('plus',63.2,93.5,10.5,10.2),('baby',16.9,97,3.2,3.2),
   ('brick',31.3,104.3,3.3,6.8),('wing',50,106,3,7),('gb',75,105.2,4,9.5)]
SNAKES=[(65,85,19.5),(29.4,120.3,79.5),(68.4,81.6,93.5),(45.5,54.5,101.9),(95.5,104.5,101.9)]
B=[]
for b in L:
    B.append(b)
    if abs(b[1]-75)>1: B.append((b[0],150-b[1])+b[2:])
SHOOT=(3.0,60.0); RBOX=(146.0,60.0)
def rects(b):
    n,x,y,w,h=b
    if n=='plus': return [(x-w/2,y-1.8,x+w/2,y+1.8),(x-1.8,y-h/2,x+1.8,y+h/2)]
    if n in('can','tree','dorito','baby','cake'): r=w/2*0.8; return [(x-r,y-r,x+r,y+r)]
    return [(x-w/2,y-h/2,x+w/2,y+h/2)]
# heights from the app's real bunker files (ft): Goldy, Dec 12: under 6 ft we shoot over it off the break
HEIGHT={'dorito':6.0,'maya':6.9,'gw':7.7,'can':5.9,'tree':5.5,'gb':5.2,'mw':5.0,'temple':4.4,'brick':4.0,'plus':4.0,'baby':4.7,'cake':5.4,'wing':3.0}
BLOCKERS=[b for b in B if HEIGHT[b[0]]>=6.0]
R=np.array([r for b in BLOCKERS for r in rects(b)])
_HM=None
def visible(px,py):
    """sight line from SHOOT over the real-mesh height map: blocked by anything 6 ft or taller (Goldy: shorter gets shot over)."""
    global _HM
    if _HM is None: _HM=np.load('/tmp/dz/BLOCK.npy')  # 6 ft+ bunkers (Doritos, Maya, giant wings), only where their surface is 5 ft or higher
    px=np.asarray(px,float); py=np.asarray(py,float); sx,sy=SHOOT; ok=np.ones(px.shape,bool)
    for f in np.linspace(0.005,0.97,260):
        i=np.clip(((sy+(py-sy)*f)/0.25).astype(int),0,479); j=np.clip(((sx+(px-sx)*f)/0.25).astype(int),0,599)
        ok&=~_HM[i,j]
    return ok
def visible_old(px,py):
    """segment SHOOT->(px,py) vs every blocking footprint (only bunkers 6 ft or taller block)."""
    sx,sy=SHOOT; dx=px-sx; dy=py-sy; ok=np.ones(np.shape(px),bool)
    for x0,y0,x1,y1 in R:
        t0=np.zeros_like(dx); t1=np.ones_like(dx); hit=np.ones_like(ok)
        for p,q0,q1,s in ((dx,x0,x1,sx),(dy,y0,y1,sy)):
            with np.errstate(divide='ignore',invalid='ignore'):
                a=(q0-s)/p; c=(q1-s)/p
            lo=np.minimum(a,c); hi=np.maximum(a,c)
            par=(p==0); inside=(s>=q0)&(s<=q1)
            lo=np.where(par,np.where(inside,-np.inf,np.inf),lo); hi=np.where(par,np.where(inside,np.inf,-np.inf),hi)
            t0=np.maximum(t0,lo); t1=np.minimum(t1,hi)
        ok&=~((t0<t1)&(t1>0)&(t0<0.97))  # the runner standing just past a bunker edge is still a target
    return ok
def margin(px,py):
    ds=np.hypot(px-SHOOT[0],py-SHOOT[1]); dr=np.hypot(px-RBOX[0],py-RBOX[1])
    return trun(dr)-(REACT+tfly(ds)), trun(dr), REACT+tfly(ds)
LANES=[('Corner temple',132.4,20),('Dorito 1',117.9,17),('Dorito 2',104.4,13),('Snake 1',121,80.3),('Baby Dorito',133.1,97),('Snake-side brick',118.7,104.3)]
def lane(name,bx,by):
    d=math.hypot(bx-RBOX[0],by-RBOX[1]); stop=d-3.0
    out=[]
    for s in np.arange(0,stop+0.01,0.25):
        px=RBOX[0]+(bx-RBOX[0])*s/d; py=RBOX[1]+(by-RBOX[1])*s/d
        m,tr,tp=margin(np.array(px),np.array(py)); v=bool(visible(np.array([px]),np.array([py]))[0])
        out.append((s,px,py,float(m),float(tr),v,float(math.hypot(px-SHOOT[0],py-SHOOT[1]))))
    first=next((o for o in out if o[3]>=0 and o[5]),None)
    return out,first,float(trun(stop))
if __name__=='__main__':
    res={}
    for n,bx,by in LANES:
        out,f,tc=lane(n,bx,by)
        vis=sum(o[5] for o in out if o[3]>=0)*0.25
        print(f"{n:17s} cover {tc:.2f}s",'first hit' ,f and f"at {f[0]:.0f} ft out, t={f[4]:.2f}s, fire at {f[4]-(f[4]-f[3]-0.5) if 0 else f[4]-(f[4]-f[3])+0 :.2f}, range {f[6]:.0f} ft" ,f"open+in-time ft {vis:.0f}")
        res[n]=dict(cover_s=tc,first=f and dict(ft_out=f[0],x=f[1],y=f[2],runner_s=f[4],range_ft=f[6]),pts=[(o[1],o[2],o[3],o[5]) for o in out])
    json.dump(res,open('/tmp/dz/lanes.json','w'))
