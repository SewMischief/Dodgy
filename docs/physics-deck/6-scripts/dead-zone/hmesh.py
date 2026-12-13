# top-down height map of the layout from the app's real 3D bunker meshes (same placement as the 3D scene)
import json,math,numpy as np
RES=0.25; nx,ny=int(150/RES),int(120/RES)
def build():
    S=json.load(open('/tmp/dz/scene.json')); HM=np.zeros((ny,nx)); TALL=np.zeros((ny,nx),bool); BLOCK=np.zeros((ny,nx),bool); ID=np.full((ny,nx),-1); IH=[]
    for k,it in enumerate(S['items']):
        if it['m']:
            d=S['shapes'][it['m']]; q=d.get('q',1); P=np.array(d['position'],float).reshape(-1,3)*np.array([it['L'],it['H'],it['W']])/q; I=np.array(d['index']).reshape(-1,3)
        else:  # pin: plain cylinder
            a=np.linspace(0,2*math.pi,25)[:-1]; r=it['L']/2
            top=np.c_[r*np.cos(a),np.full(24,it['H']),r*np.sin(a)]; P=np.vstack([top,[[0,it['H'],0]],[[0,0,0]]]); I=np.array([[i,(i+1)%24,24] for i in range(24)])
        x,y,z=P[:,0].copy(),P[:,1].copy(),P[:,2].copy()
        if it['mode']=='lie': x,y=-y,x  # three: rotation.z = 90 deg
        th={'lie':math.pi/2,'side':math.pi/2}.get(it['mode'],it['ry'])
        x,z=x*math.cos(th)+z*math.sin(th),-x*math.sin(th)+z*math.cos(th)
        y=y-y.min(); x=x-(x.max()+x.min())/2+it['x']; z=z-(z.max()+z.min())/2+it['z']
        IH.append(('snake' if it['m']=='snake-beam-full' else it['m'] or 'pin', float(y.max())))
        for a,b,c in I:
            xs=np.array([x[a],x[b],x[c]]); zs=np.array([z[a],z[b],z[c]]); hs=np.array([y[a],y[b],y[c]])
            i0,i1=int(max(0,zs.min()/RES)),int(min(ny-1,zs.max()/RES)); j0,j1=int(max(0,xs.min()/RES)),int(min(nx-1,xs.max()/RES))
            if i1<i0 or j1<j0: continue
            gz,gx=np.mgrid[i0:i1+1,j0:j1+1]; px=(gx+.5)*RES; pz=(gz+.5)*RES
            det=(zs[1]-zs[2])*(xs[0]-xs[2])+(xs[2]-xs[1])*(zs[0]-zs[2])
            if abs(det)<1e-9: continue
            l1=((zs[1]-zs[2])*(px-xs[2])+(xs[2]-xs[1])*(pz-zs[2]))/det; l2=((zs[2]-zs[0])*(px-xs[2])+(xs[0]-xs[2])*(pz-zs[2]))/det; l3=1-l1-l2
            m=(l1>=-1e-6)&(l2>=-1e-6)&(l3>=-1e-6)
            h=l1*hs[0]+l2*hs[1]+l3*hs[2]
            sub=HM[i0:i1+1,j0:j1+1]; top=m&(h>=sub)  # F28: label each cell with the TALLEST bunker there, not the last one drawn
            np.maximum(sub,np.where(m,h,0),out=sub)
            ID[i0:i1+1,j0:j1+1][top]=k
            if it['H']>=6.0:
                TALL[i0:i1+1,j0:j1+1]|=m
                # Goldy (Dec 12): a 6 ft Dorito blocks at its tip, but its slanted sides are lower and get shot over.
                # Break shots leave a 5 ft barrel flat, so a tall bunker only blocks where its surface is 5 ft or higher.
                BLOCK[i0:i1+1,j0:j1+1]|=m&(h>=5.0)
    return HM,TALL,BLOCK,ID,IH
if __name__=='__main__':
    import time;t=time.time();HM,TALL,BLOCK,ID,IH=build();np.save('/tmp/dz/ID.npy',ID);json.dump(IH,open('/tmp/dz/IH.json','w'));np.save('/tmp/dz/HM.npy',HM);np.save('/tmp/dz/TALL.npy',TALL);np.save('/tmp/dz/BLOCK.npy',BLOCK);print('built',time.time()-t,'s, max',HM.max())
    from PIL import Image; Image.fromarray((HM/8*255).clip(0,255).astype(np.uint8)).save('/tmp/dz/hm.png')
