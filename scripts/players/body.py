"""The body under the clothes, and its resting stance. Feet: x ahead, y up, z to the right."""
from sdf import *
# the resting stance: x ahead, y up, z to the right. Feet.
HIP=A(0,3.02,0);NK=A(0,5.02,0);HD=A(.12,5.32,0)
un=lambda v:v/np.linalg.norm(v)
def J(s):
    S=A(-.02,4.72,.56*s);E=S+.95*un(A(.36,-.86,.3*s));W=E+.8*un(A(.95,.2,-.22*s));H=W+.33*un(A(.95,.12,-.2*s))
    T=A(0,2.97,.3*s);K=A(.42,1.545,.46*s);K=T+1.52*un(K-T);F=K+1.52*un(A(-.1,.17,.52*s)-K)
    return dict(S=S,E=E,W=W,H=H,T=T,K=K,F=F)
JJ={1:J(1),-1:J(-1)}
ys=[2.6,2.8,3.05,3.45,3.9,4.38,4.66,4.82,4.95,5.05,5.15]
aa=[.2,.36,.43,.37,.41,.44,.40,.32,.24,.2,.19];bb=[.25,.46,.58,.5,.55,.6,.56,.46,.34,.22,.19];cx=[0,-.02,-.05,0,.02,.03,0,-.02,-.01,0,.02]
def torso(P):
    y=P[:,1];a=np.interp(y,ys,aa);b=np.interp(y,ys,bb);c=np.interp(y,ys,cx);e=2.2
    k=((np.abs(P[:,0]-c)/a)**e+(np.abs(P[:,2])/b)**e)**(1/e);d=(k-1)*np.minimum(a,b);return np.maximum(d,np.maximum(2.6-y,y-5.15))*.9
def arm(P,s):
    j=JJ[s];return su(capn(P,j['S'],j['E'],[.2,.215,.205,.18,.165]),capn(P,j['E'],j['W'],[.165,.18,.16,.13,.105]),.08)
def leg(P,s):
    j=JJ[s];return su(capn(P,j['T'],j['K'],[.31,.31,.285,.245,.2]),su(capn(P,j['K'],j['F'],[.2,.2,.215,.185,.14,.12]),cap(P,j['K']+A(.07,-.22,0),j['K']+A(.09,.1,0),.19),.1),.1)
def man(P):
    d=torso(P)
    for s in(1,-1):d=su(d,arm(P,s),.16);d=su(d,leg(P,s),.12)
    return su(d,cap(P,(-.03,4.75,0),(.04,5.3,0),.29,.19),.12)
