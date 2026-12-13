# Snake beam scene (picture J) at 290 fps with the audit rules (Dec 12):
# F6: a low target (16 in, lying) counts only within 4 ft of a bunker; farther out the target is a 5 ft standing player.
# Also: dead volume behind the beams only (cake left out), from arcs to many target heights.
import json,math,sys,numpy as np
from scipy import ndimage
V=int(sys.argv[1]) if len(sys.argv)>1 else 290
L=json.load(open('/tmp/dz/snk/layout.json')); S=json.load(open('/tmp/dz/scene.json'))['shapes']
RES=0.1; X0,X1,Z0,Z1=L['ground']; nx,nz=int((X1-X0)/RES),int((Z1-Z0)/RES)
def heightmap(items):
    HM=np.zeros((nz,nx))
    for it in items:
        d=S[it['m']]; P=np.array(d['position'],float).reshape(-1,3)*np.array([it['L'],it['H'],it['W']])/d['q']; I=np.array(d['index']).reshape(-1,3)
        x,y,z=P[:,0],P[:,1],P[:,2]; th=it['ry']
        x,z=x*math.cos(th)+z*math.sin(th),-x*math.sin(th)+z*math.cos(th)
        y=y-y.min(); x=x-(x.max()+x.min())/2+it['x']; z=z-(z.max()+z.min())/2+it['z']
        for a,b,c in I:
            xs=np.array([x[a],x[b],x[c]]); zs=np.array([z[a],z[b],z[c]]); hs=np.array([y[a],y[b],y[c]])
            i0,i1=int(max(0,(zs.min()-Z0)/RES)),int(min(nz-1,(zs.max()-Z0)/RES)); j0,j1=int(max(0,(xs.min()-X0)/RES)),int(min(nx-1,(xs.max()-X0)/RES))
            if i1<i0 or j1<j0: continue
            gz,gx=np.mgrid[i0:i1+1,j0:j1+1]; px=X0+(gx+.5)*RES; pz=Z0+(gz+.5)*RES
            det=(zs[1]-zs[2])*(xs[0]-xs[2])+(xs[2]-xs[1])*(zs[0]-zs[2])
            if abs(det)<1e-9: continue
            l1=((zs[1]-zs[2])*(px-xs[2])+(xs[2]-xs[1])*(pz-zs[2]))/det; l2=((zs[2]-zs[0])*(px-xs[2])+(xs[0]-xs[2])*(pz-zs[2]))/det; l3=1-l1-l2
            m=(l1>=-1e-6)&(l2>=-1e-6)&(l3>=-1e-6); h=l1*hs[0]+l2*hs[1]+l3*hs[2]
            sub=HM[i0:i1+1,j0:j1+1]; np.maximum(sub,np.where(m,h,0),out=sub)
    return HM
sx,sz=L['shooter']; gz,gx=np.mgrid[0:nz,0:nx]; PX=X0+(gx+.5)*RES; PZ=Z0+(gz+.5)*RES; DD=np.hypot(PX-sx,PZ-sz)
def dead(HM,tgt):
    A=np.load(f'/tmp/dz/arcs{V}_{tgt:.3f}.npz'); Ds,F,T=A['D'],A['F'],A['H']
    out=np.zeros((nz,nx),bool); bun=HM>0.05
    for i in range(nz):
        Dr=DD[i]; ok=(Dr>=Ds[0])&(Dr<=Ds[-1])&~bun[i]
        if not ok.any(): continue
        j=np.where(ok)[0]; d=Dr[j]
        k=np.clip(np.searchsorted(Ds,d)-1,0,len(Ds)-2); w=((d-Ds[k])/(Ds[k+1]-Ds[k]))[:,None]
        h=T[k]*(1-w)+T[k+1]*w
        fx=sx+(PX[i,j]-sx)[:,None]*F[None]; fz=sz+(PZ[i,j]-sz)[:,None]*F[None]
        ci=np.clip(((fz-Z0)/RES).astype(int),0,nz-1); cj=np.clip(((fx-X0)/RES).astype(int),0,nx-1)
        out[i,j]=((HM[ci,cj]>h)&(F[None]<0.999)).any(1)
    return out
if __name__=='__main__':
    HM=heightmap(L['items']); bun=HM>0.05
    near=ndimage.distance_transform_edt(~bun)*RES<=4.0
    d16=dead(HM,1.333); d5=dead(HM,5.0)
    F6=(near&d16)|(~near&d5)
    np.save(f'dead16_{V}.npy',d16); np.save(f'deadF6_{V}.npy',F6); np.save('hm.npy',HM)
    a=RES*RES; print(V,'fps  16 in everywhere',round(d16.sum()*a),'sq ft | F6 rule',round(F6.sum()*a),'sq ft (5 ft target beyond 4 ft:',round((~near&d5).sum()*a),')')
    # volume behind the beams only (Goldy: ignore the cake)
    beams=[it for it in L['items'] if it['m']!=L['items'][-1]['m'] or 'snake' in it['m']]
    beams=[it for it in L['items'] if 'snake' in it['m'].lower()]
    HB=heightmap(beams); hs=[0.25,0.5,0.75,1.0,1.25,1.5,1.75,2.0,2.25,2.5,2.75,3.0,3.25,3.5]
    vol=0; vol4=0; nearB=ndimage.distance_transform_edt(~(HB>0.05))*RES<=4.0
    for h in hs:
        dd=dead(HB,h); vol+=dd.sum()*a*0.25; vol4+=(dd&nearB).sum()*a*0.25
    print('beam-only dead volume cu ft',round(vol),'| within 4 ft of the beams',round(vol4))
