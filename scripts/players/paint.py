"""Paints that picture: colors to fill in, shading, and folds."""
import sys
from gear import *;from scipy.spatial import cKDTree;from scipy.ndimage import distance_transform_edt;from PIL import Image
N=int(sys.argv[1]) if len(sys.argv)>1 else 2048
z=np.load(WORK+'low.npz');hz=np.load(WORK+'hi.npz');names=list(z['names']);V=z['v'].astype(float);T=z['t'];UV=z['uv'].astype(float);PT=z['part'];VN=z['n'].astype(float)
def sm(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
# --- which texel is on which triangle
tri=np.full((N,N),-1,np.int32);W=np.zeros((N,N,3),np.float32);px_=UV*N-.5
for i,(a,b,c) in enumerate(px_):
    lo=np.maximum(np.floor(np.minimum(np.minimum(a,b),c)).astype(int),0);hi=np.minimum(np.ceil(np.maximum(np.maximum(a,b),c)).astype(int),N-1)
    X,Y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1));d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if abs(d)<1e-12:continue
    u=((b[1]-c[1])*(X-c[0])+(c[0]-b[0])*(Y-c[1]))/d;v=((c[1]-a[1])*(X-c[0])+(a[0]-c[0])*(Y-c[1]))/d;w=1-u-v;m=(u>=-1e-6)&(v>=-1e-6)&(w>=-1e-6);y,x=Y[m],X[m];tri[y,x]=i;W[y,x]=np.stack([u[m],v[m],w[m]],-1)
yy,xx=np.where(tri>=0);ti=tri[yy,xx];ww=W[yy,xx].astype(float);P=(V[T[ti]]*ww[...,None]).sum(1);Ng=(VN[T[ti]]*ww[...,None]).sum(1);Ng/=np.maximum(ln(Ng),1e-9)[:,None];pt=PT[ti]
det=np.ones(len(P));m1=np.zeros(len(P));m2=np.zeros(len(P));Nh=Ng.copy();ao=np.ones(len(P))
def cells(P,s,seed):
    r=np.random.RandomState(seed);q=r.rand(2600,3)*A(3.4,5.6,3.4)-A(1.7,0,1.7);t=cKDTree(q*s);d,i=t.query(P*s,k=2,workers=4);return r.rand(2600)[i[:,0]],d[:,1]-d[:,0]
def weave(P,k=.03):return 1+k*(np.sin(P[:,1]*620)*np.sin((P[:,0]+P[:,2])*620))
def near(f,P,names_):
    d=f(P);K=list(d);S=np.stack([d[k]+np.zeros(len(P)) for k in K]);i=S.argmin(0);return {k:(i==K.index(k)) for k in K}
for i,k in enumerate(names):
    q=pt==i;p=P[q];hv,hn,ha=(hz[f'{k}_{c}'] for c in 'vna');d,j=cKDTree(hv).query(p,k=4,workers=4);w=1/(d+1e-4);w/=w.sum(1)[:,None];n=(hn[j]*w[...,None]).sum(1);a=(ha[j]*w).sum(1)
    if k not in('jersey','pants'):
        f=allof(PARTS[k][0]);h=.0035;n=np.stack([f(p+h*e)-f(p-h*e) for e in np.eye(3)],-1)
    n/=np.maximum(ln(n),1e-9)[:,None];bad=(n*Ng[q]).sum(-1)<.05;n[bad]=Ng[q][bad];Nh[q]=n;ao[q]=a
    D=np.ones(len(p));B=np.zeros(len(p));C=np.zeros(len(p))
    if k=='jersey':
        c,e=cells(p,1.,2);c2,e2=cells(p*A(1,.55,1),1.,5);D=.93+.12*c;D*=weave(p)
        t=torso(p);ar={s:arm(p,s) for s in(1,-1)};s=np.where(p[:,2]>0,1,-1);onarm=np.minimum(ar[1],ar[-1])<t-.02
        S=np.where(s[:,None]>0,JJ[1]['S'],JJ[-1]['S']);E=np.where(s[:,None]>0,JJ[1]['E'],JJ[-1]['E']);Wr=np.where(s[:,None]>0,JJ[1]['W'],JJ[-1]['W'])
        ax=E-S;tu=((p-S)*ax).sum(-1)/(ax*ax).sum(-1);fx_=Wr-E;tf=((p-E)*fx_).sum(-1)/(fx_*fx_).sum(-1);al=np.where((p-E)@A(1,0,0)*1>(-.05),1+np.clip(tf,0,1),np.clip(tu,0,1))
        y=p[:,1];zz=np.abs(p[:,2]);edge=(c2-.5)*.16
        low=sm(3.86,3.84,y+edge+.35*zz-.12);side=sm(.0,.012,zz-.47-.05*np.sin(y*3)+edge*.3)*(y<4.55)
        tr=sm(.045,.035,np.abs(y+edge+.35*zz-.12-3.92))
        tb=np.maximum(low,side*.0);Bt,Ct=tb,tr
        av=al+edge*.8;Ba=np.maximum(sm(1.18,1.2,av),sm(.03,.02,np.abs(av-.52))*0);Ca=np.maximum(sm(.04,.03,np.abs(av-1.1)),sm(.035,.025,np.abs(al-.42)))
        k_=onarm;B=np.where(k_,Ba,Bt);C=np.where(k_,Ca,Ct)
        # shards of the dark color fading up into the team color
        sh=(c2>.80-.45*sm(4.75,3.9,y))&(e2>.012);B=np.where(~k_&(y>3.9)&sh&(np.abs(p[:,2])>.36),.75,B);sh2=(c2>.72)&(al>.55)&(al<1.05);B=np.where(k_&sh2,.7,B)
        col=np.hypot(p[:,0]-.02,p[:,2]);ce=(y>5.0-.22*p[:,0])&(col<.36);B=np.where(ce,1,B);C=np.where(ce,0,C)
        cuff=(tf>.93)&onarm;C=np.where(cuff,0,C);D=np.where(cuff,D*.8,D)
        D*=1-.25*sm(.012,.004,np.abs(tu+.03))*onarm*(y<4.9) # the seam where the sleeve is sewn on
    if k=='pants':
        s=np.where(p[:,2]>0,1,-1);c2,e2=cells(p*A(1,.5,1),1.05,9);c,_=cells(p,1.2,4);D=(.9+.2*c)*weave(p,.05)
        KN=np.where(s[:,None]>0,JJ[1]['K'],JJ[-1]['K']);F=np.where(s[:,None]>0,JJ[1]['F'],JJ[-1]['F']);TT=np.where(s[:,None]>0,JJ[1]['T'],JJ[-1]['T'])
        mid=np.where(p[:,1]>1.55,np.interp(p[:,1],[1.5,2.97],[1,0]),0);cxz=np.where(p[:,1:2]>1.5,KN+(TT-KN)*((p[:,1:2]-1.5)/1.47),F+(KN-F)*((p[:,1:2]-.17)/1.33));out=(p[:,2]-cxz[:,2])*s;fw=p[:,0]-cxz[:,0];an=np.arctan2(fw,out)
        edge=(c2-.5)*.5;st=np.abs(an-.05+edge*0);B=sm(.42,.40,st)*(p[:,1]<2.95)*(p[:,1]>.55);C=sm(.05,.035,np.abs(st-.5))*(p[:,1]<2.95)*(p[:,1]>.55)
        kp=np.hypot((an-1.35)*.3,(p[:,1]-1.55)*.75);pad=sm(.27,.262,kp)*(fw>0);D*=1-.35*pad;B*=1-pad;C*=1-pad;ln_=np.abs(np.sin(p[:,1]*32));D*=1-.22*pad*(ln_<.22);D*=1-.4*sm(.012,.004,np.abs(kp-.268))*(fw>0)
        D*=1-.3*sm(.02,.008,np.abs(an+.5))*(p[:,1]<2.9);pk=box(np.stack([(an+.45)*.33,p[:,1]-2.45,0*an],-1),(0,0,0),(.15,.24,1),.03);D*=1-.4*sm(.012,.003,np.abs(pk));D*=1-.12*(pk<0)
        B=np.where(np.abs(p[:,1]-3.1)<.0,0,B)
    if k=='head':D=.95+.05*noise(p,30,2)
    if k=='mask':
        g=near(mask,p,0);B=g['lens']*1.;C=(g['strap']|g['frame'])*1.;D=np.where(g['ear'],.72,1.);u,y=fq(p);D=np.where(g['lens'],.75+.5*sm(5.4,5.7,y),D);D=np.where(g['strap'],1+.25*(np.abs(p[:,1]-5.555-.05*p[:,0])<.028),D)
        v=near(lambda q:dict(a=face(q),b=face(q)+.018),p,0);D=np.where(g['shell']&(face(p)<-.012)&(p[:,0]>.12),.25,D)
        lg=box(np.stack([np.abs(u)-.33,y-5.33-.12*(np.abs(u)-.33),0*u],-1),(0,0,0),(.06,.014,1),.004);C=np.where(g['shell']&(lg<0),1,C)
    if k.startswith('hat'):
        f=PARTS[k][0];g=near(f,p,0);B=g['hair']*1.;C=g['tail']*(1. if k in('hat2',) else .0);D=np.where(g['hair'],.8+.35*noise(p*A(1,.25,1),70,7),weave(p,.05))
        if k=='hat0':C=np.maximum(C,g['band']*(np.abs(p[:,1]-5.71+.18*(p[:,0]-.05))<.018)*1.)
        if k=='hat3':c,e=cells(p*2.2,1,3);C=np.where((g['band']|g['tail'])&(c>.6)&(e>.03),.8,C)
    if k.startswith('hand'):
        s=1 if k=='handR' else -1;g=near(lambda q:hand(q,s),p,0);Q=(p-JJ[s]['H'])*A(1,1,s);B=g['pad']*1.;C=g['cuff']*1.;D=weave(p,.06)*np.where((Q[:,2]>.07),1.25,.85)
    if k.startswith('shoe'):
        s=1 if k=='shoeR' else -1;g=near(lambda q:shoe(q,s),p,0);F=JJ[s]['F'];Q=(p-A(F[0],0,F[2]))@rot('y',-8*s);sw=np.abs(Q[:,0]*.9-Q[:,1]*.8-.02)<.035;B=(g['upper']&(sw|(Q[:,0]<-.2)))*1.;C=np.where(g['sole']&(Q[:,1]<.03),1.,0);D=np.where(g['lace'],1.1,np.where(g['sole'],.95,1))*(1-.35*sm(.12,.0,Q[:,1])*np.clip(.6+noise(p,14,3),0,1))
    if k=='pack':
        g=near(pack,p,0);B=g['pod']*1.;C=g['lid']*1.;D=np.where(g['pod'],1-.10*(np.sin(p[:,1]*130)>.8),weave(p,.08));bl=g['belt']&(np.abs(p[:,1]-3.27)<.022);C=np.where(bl,1,C);D=np.where(g['loop'],.8,D)
        # paint showing through the clear pods
        r=np.random.RandomState(1).rand(9000,3)*A(1,1,1.4)+A(-.95,2.95,-.7);dd,ii=cKDTree(r).query(p);D=np.where(g['pod'],D*(.78+.3*np.random.RandomState(3).rand(9000)[ii]),D)
    if k=='marker':
        g=near(marker,p,0);B=(g['grip']|g['reg']|g['loader']|g['trigger']|g['asa'])*1.;C=(g['bonnet']|g['pin'])*1.;B=np.where(g['barrel'],1,B);B=np.where(g['tank'],1,B);x,y=p[:,0],p[:,1]
        D=np.where(g['grip'],.8+.3*(np.sin(x*260)*np.sin(y*260)>0),1.);D=np.where(g['tank'],.7+.35*(np.sin((x+p[:,2])*150)*np.sin((x-p[:,2])*150+y*90)>0),D)
        tb=g['tank']&(np.abs(x+.62)<.09);B=np.where(tb,0,B);D=np.where(g['loader'],1.15,D);D=np.where(g['lid'],1,D)
    det[q]=D;m1[q]=B;m2[q]=C
det*=.42+.58*np.clip(ao,0,1)**.9
# --- the same frame three.js works out from a triangle's corners and its spot on the picture
e1=V[T[:,1]]-V[T[:,0]];e2=V[T[:,2]]-V[T[:,0]];s1=UV[:,1]-UV[:,0];s2=UV[:,2]-UV[:,0]
q1p=np.cross(e2[ti],Ng);q0p=np.cross(Ng,e1[ti]);Tn=q1p*s1[ti][:,:1]+q0p*s2[ti][:,:1];Bn=q1p*s1[ti][:,1:]+q0p*s2[ti][:,1:];dt=np.maximum((Tn*Tn).sum(-1),(Bn*Bn).sum(-1));sc=1/np.sqrt(np.maximum(dt,1e-20));Tn*=sc[:,None];Bn*=sc[:,None]
M=np.stack([Tn,Bn,Ng],-1);dd=np.abs(np.linalg.det(M))>1e-3;nt=np.zeros_like(Nh);nt[:,2]=1;nt[dd]=np.linalg.solve(M[dd],Nh[dd][...,None])[...,0];nt/=ln(nt)[:,None];nt[nt[:,2]<.1]=(0,0,1)
def panel(v,fill):
    I=np.full((N,N),fill,np.float32);I[yy,xx]=v;return I
idx=distance_transform_edt(tri<0,return_distances=False,return_indices=True)
def fin(v,size):
    I=panel(v,0)[tuple(idx)];im=Image.fromarray(np.clip(I*255+.5,0,255).astype(np.uint8));return im if size==N else im.resize((size,size),Image.BOX)
np.savez(WORK+'tex.npz',**{k:np.asarray(fin(v,N)) for k,v in dict(d=det*.72,a=m1,b=m2,x=nt[:,0]*.5+.5,y=nt[:,1]*.5+.5).items()})
print('texels',len(P)/N/N,'flat share',(~dd).mean())
