# Bunker shadows: ground spots that no start-box shooter can hit with a low aimed arc (3 g, 290 fps, k 0.00715/ft, 5 ft shooting height).
import sys,math,os,json,numpy as np; sys.path.insert(0,'/tmp/dz')
from scipy import ndimage
import model as M
# Target heights. Goldy (Dec 12, 7:07 AM PT): low targets by the nearest bunker: 3'6" behind bunkers 5'1"+, 3'0" under 5'1",
# 2'6" under 4'2", 2'0" behind snake beams. Audit F6 (Goldy, Dec 12): those low targets count only within 4 ft of a bunker;
# farther out the target is a standing or running player, 5 ft.
TGTS=[3.5,3.0,2.5,2.0,5.0]; NEAR_FT=4.0
_A=[np.load(f'/tmp/dz/arcs{t}.npz') for t in TGTS]; AD,AF=_A[0]['D'],_A[0]['F']; AHS=np.stack([a['H'] for a in _A])
RES=0.25; nx,ny=int(150/RES),int(120/RES)
HM=np.load('/tmp/dz/HM.npy')  # real meshes (hmesh.py)
def tgt_index():
    ID=np.load('/tmp/dz/ID.npy'); IH=json.load(open('/tmp/dz/IH.json'))
    cat=np.array([3 if n=='snake' else 2 if h<4+2/12 else 1 if h<5+1/12 else 0 for n,h in IH])
    dist,(ii,jj)=ndimage.distance_transform_edt(ID<0,return_indices=True)
    t=cat[ID[ii,jj]]; t[dist*RES>NEAR_FT]=4
    return t
TIDX=tgt_index()
def hm(px,py):
    i=np.clip((py/RES).astype(int),0,ny-1); j=np.clip((px/RES).astype(int),0,nx-1); return HM[i,j]
SHOOTERS=[(3.0,y) for y in np.arange(56.5,63.6,0.5)]  # lined up along the start box, 5 ft shooting height
STEP=2.5  # F9: one step = 2.5 ft (0.65 s at 80% runner speed); 5 starters, forward or sideways
STARTERS=[(3.0,y) for y in np.linspace(57,63.5,5)]
if os.environ.get('MODEL')=='step':
    SHOOTERS=[(sx+r*math.cos(a),sy+r*math.sin(a)) for sx,sy in STARTERS for r in (0,STEP/2,STEP) for a in (np.radians(np.arange(-90,91,30)) if r else [0])]
    SHOOTERS=sorted(set((round(x,2),round(y,2)) for x,y in SHOOTERS))
def reach(px,py):
    """fraction of start-box shooters whose aimed low arc (to the target height at that spot) clears every bunker on the way."""
    cnt=np.zeros(px.shape)
    ti=TIDX[np.clip((py/RES).astype(int),0,ny-1),np.clip((px/RES).astype(int),0,nx-1)]
    for sx,sy in SHOOTERS:
        D=np.hypot(px-sx,py-sy); ok=np.ones(px.shape,bool)
        k=np.clip(np.searchsorted(AD,D)-1,0,len(AD)-2); w=np.clip((D-AD[k])/(AD[k+1]-AD[k]),0,1)  # F12: interpolate between arcs
        for f in np.linspace(0.01,0.995,240):
            bh=hm(sx+(px-sx)*f,sy+(py-sy)*f)
            fi=int(round(f*(len(AF)-1)))
            ball=AHS[ti,k,fi]*(1-w)+AHS[ti,k+1,fi]*w
            ok&=~(bh>ball)
        cnt+=ok
    return cnt/len(SHOOTERS)
if __name__=='__main__':
    g=1.0 if len(sys.argv)<2 else float(sys.argv[1])
    gx,gy=np.meshgrid(np.arange(g/2,150,g),np.arange(g/2,120,g))
    r=reach(gx,gy); inb=hm(gx,gy)>0
    np.savez(f"/tmp/dz/reach{g}{os.environ.get('MODEL','')}.npz",r=r,inb=inb,g=g)
    half=(gx>75)&~inb
    print(os.environ.get('MODEL','lined'),'dead sq ft (their half):',((r==0)&half).sum()*g*g,'share',round(((r==0)&half).sum()/half.sum()*100,1),'%')
