import sys,json,math; sys.path.insert(0,'/tmp/dz')
import model as M
SH='/home/user/dodgy/src/lib/shapes/'
MAP={'dorito':('dorito-full',7.6,6.0,6.6,'face'),'baby':('baby-dorito-full',5.9,4.7,5.2,'face'),'temple':('temple-full',5.2,4.4,5.2,'face'),
 'maya':('maya-temple-full',5.4,6.9,5.4,'face'),'cake':('cake-full',4.7,3.8,4.7,'face'),'can':('can-full',3.8,5.9,3.9,'none'),
 'tree':(None,3.0,5.5,3.0,'none'),'mw':('mini-wall-full',7.9,5.0,2.7,'side'),'gb':('giant-brick-full',10.0,5.2,5.5,'side'),
 'gw':('giant-wedge-full',5.6,7.7,4.6,'face'),'brick':('mini-brick-full',4.0,7.0,2.5,'lie'),'wing':('mini-wedge-full',3.5,6.0,3.0,'lie'),
 'plus':('clover-full',13.0,4.0,13.0,'none')}
items=[]
for n,x,y,w,h in M.B:
    m,L,H,W,mode=MAP[n]; face=0 if x<75 else math.pi
    if n=='gw': face=-math.pi/2 if y<60 else math.pi/2  # slopes toward the middle
    items.append(dict(m=m,x=x,z=y,L=L,H=H,W=W,mode=mode,ry=face))
for a,b,y in M.SNAKES:
    for a1,b1 in ((a,b),(150-a,150-b)):
        lo,hi=min(a1,b1),max(a1,b1); k=max(1,round((hi-lo)/10)); seg=(hi-lo)/k
        for i in range(k): items.append(dict(m='snake-beam-full',x=lo+seg*(i+.5),z=y,L=seg,H=2.5,W=2.3,mode='none',ry=0))
for x in (1.3,148.7): items.append(dict(m='start-box-full',x=x,z=60.3,L=8.0,H=4.0,W=2.7,mode='side',ry=0))
shapes={}
for it in items:
    if it['m'] and it['m'] not in shapes: shapes[it['m']]=json.load(open(SH+it['m']+'.json'))
json.dump(dict(items=items,shapes=shapes),open('/tmp/dz/scene.json','w'))
print(len(items),sum(len(json.dumps(s)) for s in shapes.values()))
