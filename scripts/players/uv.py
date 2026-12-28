"""Lays the game's triangles out flat on one picture."""
import numpy as np,xatlas
from sdf import WORK
z=dict(np.load(WORK+'low.npz'));V,T,P=z['v'],z['t'],z['part'];names=list(z['names'])
DEN=dict(mask=1.7,hat0=1.15,hat1=1.15,hat2=1.15,hat3=1.15,marker=1.4,handR=1.35,handL=1.35,jersey=1.05,pants=.85,pack=.8,shoeR=.75,shoeL=.75,head=.55)
at=xatlas.Atlas()
for i,k in enumerate(names):
    t=T[P==i];u,inv=np.unique(t,return_inverse=True);at.add_mesh((V[u]*DEN[k]).astype(np.float32),inv.reshape(-1,3).astype(np.uint32))
c=xatlas.ChartOptions();c.max_cost=6.;c.normal_deviation_weight=1.;c.roundness_weight=.05;c.straightness_weight=3.;c.max_iterations=4
p=xatlas.PackOptions();p.padding=5;p.resolution=2048;p.bruteForce=True;p.rotate_charts=True
at.generate(c,p);tp=at.texels_per_unit;k_=.86
while True:
    p.texels_per_unit=tp*k_;at=xatlas.Atlas()
    for i,k in enumerate(names):
        t=T[P==i];u,inv=np.unique(t,return_inverse=True);at.add_mesh((V[u]*DEN[k]).astype(np.float32),inv.reshape(-1,3).astype(np.uint32))
    at.generate(c,p);print(k_,at.width,at.height,at.atlas_count)
    if at.atlas_count==1 and max(at.width,at.height)<=2060:break
    k_*=.97
w,h=at.width,at.height;print('size',w,h,'charts',at.chart_count,'use',at.utilization,'sheets',at.atlas_count)
uv=np.zeros((len(T),3,2),np.float32);tot=0
for i,k in enumerate(names):
    vm,ix,u=at[i];tot+=len(vm);uv[P==i]=u[ix] if u.max()<=1 else u[ix]/[w,h]
uv*=np.array([w,h])/max(w,h);print('verts',tot,uv.max())
z['uv']=uv;np.savez(WORK+'low.npz',**z)
