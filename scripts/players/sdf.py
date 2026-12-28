"""Shapes as math: how far each spot is from a surface, and a mesh made from that. Also where the work files go."""
import os
import numpy as np
from skimage.measure import marching_cubes
WORK=os.environ.get('WORK','/tmp/players').rstrip('/')+'/'
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..'))+'/'
os.makedirs(WORK,exist_ok=True)
A=lambda *v:np.array(v,float)
def ln(v):return np.sqrt((v*v).sum(-1))
def cap(P,a,b,r1,r2=None,sq=None):
    """capsule from a to b; radius r1->r2 (or list along it)"""
    a=A(*a);b=A(*b);r2=r1 if r2 is None else r2;d=b-a;t=np.clip((P-a)@d/(d@d),0,1);return ln(P-a-t[:,None]*d)-(r1+(r2-r1)*t)
def capn(P,a,b,rs):
    a=A(*a);b=A(*b);d=b-a;t=np.clip((P-a)@d/(d@d),0,1);r=np.interp(t,np.linspace(0,1,len(rs)),rs);return ln(P-a-t[:,None]*d)-r
def ell(P,c,r):
    q=(P-A(*c))/A(*r);k=ln(q);g=ln(q/A(*r));return k*(k-1)/np.maximum(g,1e-6)
def box(P,c,h,r=0,R=None):
    q=P-A(*c)
    if R is not None:q=q@R
    q=np.abs(q)-(A(*h)-r);return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-r
def cyl(P,a,b,r,rd=0):
    a=A(*a);b=A(*b);d=b-a;L=np.linalg.norm(d);u=d/L;t=(P-a)@u;rad=ln(P-a-t[:,None]*u);q=np.stack([rad-r+rd,np.abs(t-L/2)-L/2+rd],-1);return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-rd
def rot(ax,deg):
    t=np.radians(deg);c,s=np.cos(t),np.sin(t);return {'x':np.array([[1,0,0],[0,c,-s],[0,s,c]]),'y':np.array([[c,0,s],[0,1,0],[-s,0,c]]),'z':np.array([[c,-s,0],[s,c,0],[0,0,1]])}[ax]
def su(a,b,k):h=np.maximum(k-np.abs(a-b),0)/k;return np.minimum(a,b)-h*h*k/4
def ss(a,b,k):return -su(-a,b,k)  # a minus b
def si(a,b,k):return -su(-a,-b,k)
def mesh(f,lo,hi,h,lev=0):
    lo=A(*lo);hi=A(*hi);n=np.ceil((hi-lo)/h).astype(int)+1;ax=[lo[i]+np.arange(n[i])*h for i in range(3)]
    V=np.empty(n,np.float32);yz=np.stack(np.meshgrid(ax[1],ax[2],indexing='ij'),-1).reshape(-1,2)
    B=8
    for i in range(0,n[0],B):
        xs=ax[0][i:i+B];P=np.concatenate([np.c_[np.full(len(yz),x),yz] for x in xs]);V[i:i+B]=f(P).reshape(len(xs),n[1],n[2])
    v,t,_,_=marching_cubes(V,lev,spacing=(h,)*3);v=v+lo;a,b,c=v[t[:,0]],v[t[:,1]],v[t[:,2]]
    return v,(t if (a*np.cross(b,c)).sum()>0 else t[:,::-1])
