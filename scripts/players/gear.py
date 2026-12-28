"""Everything solid: head, mask, headwear, gloves, shoes, pack, and marker."""
from body import *
# every part is a list of named shapes, so the paint step can ask which shape a spot belongs to
def noise(P,f,seed=0):
    r=np.random.RandomState(seed);d=0
    for i in range(5):
        k=r.randn(3)*f;d=d+np.sin(P@k+r.rand()*6.28)
    return d/5
C0=(.05,5.56,0)
cran=lambda P,o=0:ell(P,C0,(.335+o,.30+o,.262+o))
def head(P):
    d=su(cran(P),ell(P,(.17,5.33,0),(.25,.23,.19)),.12);return {'skin':su(d,cap(P,(-.03,4.75,0),(.04,5.35,0),.235,.185),.08)}
def fq(P):
    th=np.arctan2(P[:,2],P[:,0]-.08);u=th*.38;return u,P[:,1]
def lens2(P):
    u,y=fq(P);lo=5.415+.05*np.exp(-(u/.07)**2)-.02*np.clip((np.abs(u)-.1)/.3,0,1);hi=5.665-.03*(u/.4)**2;c=(lo+hi)/2;h=(hi-lo)/2;q=np.stack([np.abs(u)-.40+.07,np.abs(y-c)-h+.07],-1)
    return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-.07
def face(P,o=0):
    d=su(ell(P,(.14,5.5,0),(.37+o,.33+o,.315+o)),ell(P,(.27,5.27,0),(.29+o,.2+o,.215+o)),.13);return d
def mask(P):
    u,y=fq(P);L=lens2(P);sh=face(P);k=np.clip((L+.0)/.05,0,1)
    back=.02-P[:,0]+.12*np.clip((5.42-P[:,1])/.3,0,1)
    shell=np.maximum(np.maximum(sh,back),P[:,1]-5.72)
    fr=np.maximum(np.maximum(face(P,.022),np.abs(L-.02)-.024),back) # the frame around the lens
    shell=np.maximum(shell,-(L-.0)*1.) # hole for the lens
    v=9*np.ones(len(P));a=np.abs(u)
    for i in range(5): # vents in the jaw
        cx=.17+i*.052;v=np.minimum(v,np.hypot((a-cx)-(y-5.2)*.45,np.maximum(np.abs(y-5.2+.012*i)-(.075-.007*i),0))-.012)
    for i in range(3):v=np.minimum(v,np.hypot(np.maximum(a-(.075-.016*i),0),y-(5.27-.05*i))-.011)
    shell=ss(shell,np.maximum(v,-(face(P)+.05)),.012)
    ridge=np.maximum(face(P,.016),np.abs(np.abs(u)-.115-.35*(5.36-y))-.012);ridge=np.maximum(ridge,np.maximum(y-5.36,5.12-y));shell=su(shell,ridge,.015)
    ear=9
    for s in(1,-1):
        e=ell(P,(-.02,5.45,.285*s),(.15,.2,.055));
        for i in range(4):e=ss(e,np.maximum(np.abs(P[:,1]-5.36-.05*i)-.008,np.abs(P[:,0]+.03)-.08),.01)
        ear=np.minimum(ear,e)
    st=np.maximum(np.maximum(cran(P,.032),-cran(P,.0)),np.maximum(np.abs(P[:,1]-5.555-.05*P[:,0])-.055,P[:,0]-.1))
    lens=np.maximum(face(P,-.012),L-.02);lens=np.maximum(lens,.0-P[:,0])
    return dict(shell=shell,frame=fr,ear=ear,strap=st,lens=lens)
def hairn(P,f=60):
    th=np.arctan2(P[:,2],P[:,0]-.05);return .006*np.sin(th*f+5*noise(P,7,3)+P[:,1]*14)+.016*noise(P,16,4)+.008*noise(P,45,5)
def hat0(P): # short hair, headband, and its tails
    h=np.maximum(cran(P,.03)-hairn(P,34),np.maximum(5.4-P[:,1]+.35*np.maximum(P[:,0],0),-np.maximum(.2-P[:,0],P[:,1]-5.7)))
    b=np.maximum(cran(P,.05),np.abs(P[:,1]-5.71+.18*(P[:,0]-.05))-.062);b=b-.004*np.sin(P[:,1]*110)
    kn=ell(P,(-.33,5.77,0),(.06,.06,.07));t=9
    for s in(1,-1):
        a=A(-.35,5.76,.02*s);m=A(-.45,5.55,.06*s);e=A(-.47,5.27,.1*s)
        for p,q in((a,m),(m,e)):t=np.minimum(t,cap((P-p)*A(1.6,1,.55)+p,p,(q-p)*A(1.6,1,.55)+p,.022))
    return dict(hair=h,band=su(b,kn,.03),tail=t)
def hat1(P): # cap, worn backward
    c=np.maximum(cran(P,.05),5.63-P[:,1]+.1*P[:,0]);c=ss(c,np.maximum(np.abs(np.abs(P[:,2])-.13)-.004,-cran(P,.04)),.01)
    r=ln(P[:,[0,2]]-A(-.24,0));br=np.maximum(np.maximum(r-.3,np.abs(P[:,1]-5.625+.35*(P[:,0]+.24)*-1+1.3*P[:,2]**2)-.014),P[:,0]+.18)
    h=np.maximum(cran(P,.026)-hairn(P,34),np.maximum(5.37-P[:,1]+.35*np.maximum(P[:,0],0),np.maximum(P[:,0]-.1,P[:,1]-5.66)))
    return dict(hair=h,band=c,tail=br)
def hat2(P): # long hair, tied back, and a visor band
    h=np.maximum(cran(P,.034)-hairn(P,30),np.maximum(5.36-P[:,1]+.4*np.maximum(P[:,0],0),-np.maximum(.2-P[:,0],P[:,1]-5.72)))
    p=[A(-.26,5.66,0),A(-.42,5.6,0),A(-.5,5.35,.02),A(-.46,5.05,.03),A(-.42,4.86,.02)];R=[.06,.085,.09,.07,.02];d=9
    for i in range(4):d=su(d,cap(P,p[i],p[i+1],R[i],R[i+1]),.05) if i else cap(P,p[0],p[1],R[0],R[1])
    d=d-.012*np.sin(np.arctan2(P[:,2],P[:,0]+.45)*9+P[:,1]*5)
    b=np.maximum(cran(P,.05),np.abs(P[:,1]-5.74+.18*(P[:,0]-.05))-.04)
    tie=cyl(P,(-.3,5.66,0),(-.35,5.645,0),.075,.01);return dict(hair=np.minimum(h,d),band=b,tail=tie)
def hat3(P): # head wrap
    c=np.maximum(cran(P,.042)+.008*np.sin(P[:,0]*40+P[:,1]*46)*np.clip((.1-P[:,0])/.2,0,1),5.6-P[:,1]+.22*P[:,0]);kn=ell(P,(-.33,5.62,0),(.06,.055,.075));t=9
    for s in(1,-1):t=np.minimum(t,cap((P-A(-.35,5.6,0))*A(1.7,1,.5),(0,0,0),(-.12,-.26,.05*s),.03,.022))
    h=np.maximum(cran(P,.02),np.maximum(5.4-P[:,1]+.35*np.maximum(P[:,0],0),np.maximum(P[:,0]-.1,P[:,1]-5.63)))
    return dict(hair=h,band=su(c,kn,.03),tail=t)
def handL(Q): # around an upright grip at 0,0,0. Palm on +z, fingers wrap ahead of it
    c=lambda a,b,r,r2=None:cap(Q,a,b,r,r2)
    palm=su(box(Q,(-.05,-.005,.105),(.15,.165,.05),.045),c((-.17,-.05,.07),(-.36,-.07,.045),.1,.095),.08);kn=9;tips=9
    for i,y in enumerate((.115,.035,-.045,-.12)):
        r=.05-.003*i;a=(.1,y,.11);b=(.19-.01*i,y,.0);d=(.1,y-.005,-.105);e=(0,y-.005,-.1)
        if i==0:b=(.215,y+.01,.03);d=(.2,y+.005,-.085);e=(.12,y,-.13)
        f=su(su(c(a,b,r),c(b,d,r-.003),.02),c(d,e,r-.006),.02);palm=su(palm,f,.022);kn=np.minimum(kn,box(Q,(.05,y,.155),(.05,.03,.016),.012))
    palm=su(palm,su(c((-.14,.07,.06),(-.06,.15,-.03),.055),c((-.06,.15,-.03),(.06,.14,-.1),.05,.042),.03),.05)
    pad=np.minimum(kn,box(Q,(-.09,0,.157),(.07,.1,.012),.012));cuff=cyl(Q,(-.27,-.06,.055),(-.36,-.07,.045),.108,.02)
    return dict(glove=palm,pad=pad,cuff=cuff)
def hand(P,s):
    return handL((P-JJ[s]['H'])*A(1,1,s))
def shoe(P,s):
    f=JJ[s]['F'];Q=(P-A(f[0],0,f[2]))@rot('y',-8*s);S=Q*A(1,1,1)
    up=su(su(ell(Q,(-.08,.15,0),(.18,.17,.14)),cap(Q*A(1,1.15,.8),(.05,.17,0),(.44,.1,.0),.155,.115),.1),cap(Q,(.0,.2,0),(.05,.4,0),.115,.1),.08)
    up=np.maximum(up,.04-Q[:,1]);out=np.maximum(np.minimum(ell(Q,(-.1,.05,0),(.235,.6,.17)),np.minimum(ell(Q,(.38,.05,0),(.27,.6,.185)),box(Q,(.12,.05,0),(.25,.2,.145),.05))),np.abs(Q[:,1]-.045)-.045)
    st=9
    for x in(-.18,.02,.22,.45):
        for z in(-.09,.09):st=np.minimum(st,cyl(Q,(x,-.0,z),(x,.05,z),.03))
    lace=9
    for i in range(4):x=.12+i*.055;lace=np.minimum(lace,cap(Q,(x,.315-.035*i,-.07),(x,.315-.035*i,.07),.016))
    return dict(upper=up,sole=out,lace=lace)
PZ=[-.44,-.22,0,.22,.44];px=lambda z:-.565+.62*z*z
def pack(P):
    t=torso(P)/.9;belt=np.maximum(np.maximum(t-.1,-(t-.05)),np.abs(P[:,1]-3.27)-.085);buck=box(P,(.44,3.27,0),(.03,.075,.1),.015)
    pad=np.maximum(np.maximum(t-.135,-(t-.05)),np.maximum(np.abs(P[:,1]-3.32)-.19,P[:,0]+.12));pods=9;lids=9;loops=9
    for z in PZ:
        x=px(z);tl=(P-A(x,3.4,z));pods=np.minimum(pods,su(cyl(P,(x,3.08,z),(x-.03,3.83,z),.1,.02),ell(P,(x,3.08,z),(.095,.09,.095)),.03))
        lids=np.minimum(lids,su(cyl(P,(x-.03,3.8,z),(x-.033,3.885,z),.115,.02),box(P,(x-.14,3.86,z),(.04,.015,.04),.01),.02))
        for y in(3.2,3.42):loops=np.minimum(loops,cyl(P,(x-.005,y-.035,z),(x-.007,y+.035,z),.116,.01))
    return dict(belt=np.minimum(belt,pad),buckle=buck,pod=pods,lid=lids,loop=loops)
def marker(P):
    x,y,z=P.T;az=np.abs(z)
    bd=box(P,(.2,.13,0),(.49,.09,.062),.025);bd=su(bd,box(P,(.18,.03,0),(.36,.05,.052),.02),.03)
    for i in range(4):bd=ss(bd,np.maximum(np.abs((x-.34-.075*i)-(y-.13)*.7)-.012,np.maximum(.045-az,np.abs(y-.13)-.05)),.01)
    bd=ss(bd,np.maximum(box(P,(-.1,.14,0),(.12,.03,.2),.02),.05-az),.012);bd=su(bd,cyl(P,(.62,.15,0),(.76,.15,0),.07,.015),.03);bd=ss(bd,np.maximum(np.abs(np.hypot(y-.13,x-.2))-.0,9*np.ones_like(x)),.01)
    bar=su(cyl(P,(.7,.15,0),(1.18,.15,0),.05,.008),cyl(P,(1.1,.15,0),(1.73,.15,0),.04,.008),.03);tip=cyl(P,(1.655,.15,0),(1.735,.15,0),.048,.01)
    for i in range(5):bar=ss(bar,np.maximum(np.hypot(x-1.27-.075*i,y-.15)-.013,.01-az),.006);bar=ss(bar,np.maximum(np.hypot(x-1.27-.075*i,z)-.013,.16-y),.006)
    bar=np.maximum(bar,-cyl(P,(1.6,.15,0),(1.8,.15,0),.03));tip=np.maximum(tip,-cyl(P,(1.6,.15,0),(1.8,.15,0),.03))
    R=rot('z',-np.degrees(.22));gr=box(P,(-.04,-.19,0),(.075,.215,.053),.045,R.T if False else R)
    for i in range(3):gr=ss(gr,cyl(P,(.075-.02*i,-.16-.075*i,-.1),(.075-.02*i,-.16-.075*i,.1),.028),.02)
    gu=np.maximum(np.abs(box(P,(.16,-.09,0),(.14,.085,1),.06))-.012,az-.03);trg=np.maximum(np.abs(np.hypot(x-.21,y+.06)-.1)-.012,np.maximum(az-.02,np.maximum(x-.15,np.abs(y+.07)-.06)))
    rg=su(cyl(P,(.55,-.33,0),(.55,.06,0),.062,.015),cyl(P,(.55,-.36,0),(.55,-.3,0),.07,.015),.02);rg=rg-.004*np.sign(np.sin(y*95))*(np.abs(y+.14)<.12)
    asa=su(box(P,(-.15,-.405,0),(.14,.035,.045),.02),cyl(P,(-.2,-.41,0),(-.3,-.41,0),.05,.01),.03);bon=cyl(P,(-.28,-.41,0),(-.37,-.41,0),.07,.012)
    tk=cap(P,(-.51,-.41,0),(-.78,-.41,0),.165);tk=su(tk,cyl(P,(-.36,-.41,0),(-.45,-.41,0),.075,.02),.1)
    fn=cyl(P,(.3,.2,0),(.3,.34,0),.06,.01);fc=box(P,(.375,.28,0),(.03,.035,.04),.012)
    R2=rot('z',-8);Q=(P-A(.17,.47,0))@R2;ho=su(ell(Q,(-.03,.01,0),(.33,.15,.145)),box(Q,(.14,-.035,0),(.15,.1,.1),.07),.09);ho=ss(ho,np.maximum(np.abs(Q[:,1]-.035)-.005,-(ho+.012)),.004)
    lid=np.maximum(np.maximum(ell(Q,(-.03,.01,0),(.34,.16,.155)),.045-Q[:,1]),np.abs(Q[:,0]+.02)-.2)
    pin=9
    for a,b in((.55,.13),(-.22,.13),(.05,.06),(.42,.06)):pin=np.minimum(pin,cyl(P,(a,b,-.066),(a,b,.066),.018))
    return dict(body=bd,barrel=bar,tip=tip,grip=gr,guard=gu,trigger=trg,reg=rg,asa=asa,bonnet=bon,tank=tk,neck=fn,clamp=fc,loader=ho,lid=lid,pin=pin)
j=JJ[1]
def bb1(s,k,m):p=JJ[s][k];return p-A(*m),p+A(*m)
PARTS={'head':(head,(-.4,4.75,-.4),(.6,5.95,.4),.014),'mask':(mask,(-.45,4.95,-.42),(.65,5.8,.42),.0075),
 'hat0':(hat0,(-.65,5.15,-.4),(.5,6.0,.4),.009),'hat1':(hat1,(-.7,5.25,-.4),(.5,6.0,.4),.009),'hat2':(hat2,(-.7,4.78,-.4),(.5,6.0,.4),.009),'hat3':(hat3,(-.65,5.2,-.4),(.5,6.0,.4),.009),
 'handR':(lambda P:hand(P,1),*bb1(1,'H',(.5,.3,.3)),.008),'handL':(lambda P:hand(P,-1),*bb1(-1,'H',(.5,.3,.3)),.008),
 'shoeR':(lambda P:shoe(P,1),(JJ[1]['F'][0]-.4,-.05,JJ[1]['F'][2]-.35),(JJ[1]['F'][0]+.85,.45,JJ[1]['F'][2]+.35),.012),'shoeL':(lambda P:shoe(P,-1),(JJ[-1]['F'][0]-.4,-.05,JJ[-1]['F'][2]-.35),(JJ[-1]['F'][0]+.85,.45,JJ[-1]['F'][2]+.35),.012),
 'pack':(pack,(-.85,2.95,-.75),(.6,3.95,.75),.0105),'marker':(marker,(-1.0,-.62,-.22),(1.8,.7,.22),.0085)}
def allof(f):return lambda P:np.min(np.stack([v+np.zeros(len(P)) for v in f(P).values()]),0)
if __name__=='__main__':
    import sys
    from concurrent.futures import ProcessPoolExecutor
    def one(k):
        f,lo,hi,h=PARTS[k];v,t=mesh(allof(f),lo,hi,h);np.savez(f'{WORK}p_{k}.npz',v=v,t=t);return k,len(v),len(t)
    import os,multiprocessing as mp
    ks=sys.argv[1:] or list(PARTS)
    with mp.get_context('fork').Pool(4) as p:print(p.map(one,ks,1))
