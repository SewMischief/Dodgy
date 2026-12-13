# Lowest shot that clears the beam toward the lying player (picture J), any speed: writes data.js
import json,math,sys,numpy as np
V=int(sys.argv[1]) if len(sys.argv)>1 else 290
D0=json.loads(open('data.js').read().split('=',1)[1].rstrip().rstrip(';'))
L=json.load(open('layout.json')); HM=np.load('hm.npy'); RES=0.1; X0,X1,Z0,Z1=L['ground']; nz,nx=HM.shape
A=np.load(f'/tmp/dz/arcs{V}_1.333.npz'); Ds,F,T=A['D'],A['F'],A['H']
sx,sz=L['shooter']; ang=D0['shot']; ux,uz=math.cos(ang),math.sin(ang)
def hgt(x,z): return HM[np.clip(((z-Z0)/RES).astype(int),0,nz-1),np.clip(((x-X0)/RES).astype(int),0,nx-1)]
def arc(s):
    k=min(np.searchsorted(Ds,s)-1,len(Ds)-2); w=(s-Ds[k])/(Ds[k+1]-Ds[k]); return T[k]*(1-w)+T[k+1]*w
seen=False; end=None
for s in np.arange(5,80,0.02):
    if hgt(np.array(sx+s*ux),np.array(sz+s*uz))>0.05: seen=True; continue
    if not seen: continue
    h=arc(s); hit=(hgt(sx+s*F*ux,sz+s*F*uz)>h)&(F<0.999)
    if not hit.any(): end=round(s,2); break
h=arc(end); pts=[[round(f*end,3),round(float(y),3)] for f,y in zip(F[::4],h[::4])]
# launch angle from the first step
ang_deg=math.degrees(math.atan2(h[1]-h[0],F[1]*end))
# player center: lying player box from layout (x 16.4.. , z 0) -> distance along the shot where the path crosses z of player line
pc=L.get('player',{})
json.dump(dict(end=end,angle=ang_deg,shot=ang,sx=sx,sz=sz,pts=pts),open('d.json','w'))
open('data.js','w').write('window.DATA='+json.dumps(dict(end=end,angle=ang_deg,shot=ang,sx=sx,sz=sz,pts=pts))+';')
print(V,'end (reaches 16 in) at',end,'ft from shooter; launch',round(ang_deg,2),'deg')
