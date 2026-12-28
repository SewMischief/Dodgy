"""Joints, far-away shapes, and the two files the game loads: src/play/player.json and player.webp."""
from gear import *;import json,subprocess,os;from PIL import Image
z=np.load(WORK+'low.npz');names=list(z['names']);V=z['v'].astype(float);T=z['t'];UV=z['uv'].astype(float);PT=z['part'];VN=z['n'].astype(float)
def sm(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
B=dict(pelvis=0,chest=1,head=2,armR=3,foreR=4,handR=5,armL=6,foreL=7,handL=8,thighR=9,shinR=10,footR=11,thighL=12,shinL=13,footL=14,gun=15);nb=16
SL=dict(jersey=0,pants=1,head=2,mask=3,handR=5,handL=5,shoeR=6,shoeL=6,pack=7,marker=8)
def weights(k,P):
    W=np.zeros((len(P),nb));y=P[:,1]
    if k in('jersey','pants'):
        ch=sm(3.3,4.25,y) if k=='jersey' else 0*y;W[:,1]=ch;W[:,0]=1-ch
        for s,q in((1,'R'),(-1,'L')):
            j=JJ[s]
            if k=='jersey':
                a=np.clip(.5+(torso(P)-arm(P,s))/.3,0,1);a=a*a*(3-2*a)*(P[:,2]*s>0);ax=un(un(j['E']-j['S'])+un(j['W']-j['E']));f=sm(-.17,.17,(P-j['E'])@ax);W*=1-a[:,None];W[:,B['arm'+q]]+=a*(1-f);W[:,B['fore'+q]]+=a*f
            else:
                a=sm(-.13,.13,P[:,2]*s)*sm(3.12,2.6,y);W[:,0]-=a;ax=un(un(j['K']-j['T'])+un(j['F']-j['K']));f=sm(-.2,.2,(P-j['K'])@ax);W[:,B['thigh'+q]]+=a*(1-f);W[:,B['shin'+q]]+=a*f
    elif k=='head':h=sm(4.85,5.2,y);W[:,2]=h;W[:,1]=1-h
    elif k=='mask' or k.startswith('hat'):W[:,2]=1
    elif k.startswith('hand'):
        s=1 if k=='handR' else -1;x=((P-JJ[s]['H'])*A(1,1,s))[:,0];h=sm(-.33,-.2,x);W[:,B[k]]=h;W[:,B['fore'+k[-1]]]=1-h
    elif k.startswith('shoe'):W[:,B['foot'+k[-1]]]=1
    elif k=='pack':W[:,0]=1
    else:W[:,15]=1
    return W
Wt=np.zeros((len(V),nb));vp=np.zeros(len(V),int)
for i,k in enumerate(names):
    u=np.unique(T[PT==i]);Wt[u]=weights(k,V[u]);vp[u]=i
# even out the cloth's weights over its own mesh
E=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]);E=np.r_[E,E[:,::-1]];cl=np.isin(vp,[names.index('jersey'),names.index('pants')])
for _ in range(3):
    S=np.zeros_like(Wt);c=np.zeros(len(V));np.add.at(S,E[:,0],Wt[E[:,1]]);np.add.at(c,E[:,0],1);Wt[cl]=(.5*Wt+.5*S/np.maximum(c,1)[:,None])[cl]
o=np.argsort(-Wt,1)[:,:3];w=np.take_along_axis(Wt,o,1);w/=np.maximum(w.sum(1),1e-9)[:,None]
sx,sy=UV[...,0].max()+.002,UV[...,1].max()+.002
key=np.concatenate([T.reshape(-1,1),np.round(UV.reshape(-1,2)*1e6)],1).astype(np.int64);u,fi,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
I=inv.ravel().reshape(-1,3)
# neighbors next to each other, so the file squeezes small and draws fast
def node(js):
    open(ROOT+'_t.mjs','w').write(js);r=subprocess.run(['node','_t.mjs'],cwd=ROOT,capture_output=True,text=True);os.remove(ROOT+'_t.mjs');print(r.stdout,r.stderr)
def tidy(P):
    open(WORK+'r.bin','wb').write(P.astype(np.uint32).tobytes())
    node("""import{MeshoptEncoder as S}from'meshoptimizer';import fs from'fs';await S.ready;const b=fs.readFileSync('"""+WORK+"""r.bin'),i=new Uint32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));const[m,u]=S.reorderMesh(i,true,true);const v=new Uint32Array(m.length);m.forEach((x,k)=>{if(x!==0xffffffff)v[x]=k});fs.writeFileSync('"""+WORK+"""r.bin',i.map(x=>v[x]))""");return np.frombuffer(open(WORK+'r.bin','rb').read(),np.uint32).reshape(-1,3).astype(int)
g_=np.array([1 if names[p]=='marker' else 2+int(names[p][3]) if names[p].startswith('hat') else 0 for p in PT]);J_=[tidy(I[g_==g]) for g in range(6)]
fl=np.concatenate(J_).ravel();_,first=np.unique(fl,return_index=True);ordr=np.argsort(first);rank=np.empty(len(u),int);rank[ordr]=np.arange(len(u));fi=fi[ordr];PT=np.concatenate([names.index('marker')*np.ones(len(J_[1]),int) if g==1 else names.index(f'hat{g-2}')*np.ones(len(J_[g]),int) if g>1 else -np.ones(len(J_[0]),int) for g in range(6)]);I=rank[np.concatenate(J_)]
pv=np.zeros(len(u),int);vv0=T.reshape(-1)[fi];PT=np.where(PT<0,vp[vv0[I[:,0]]],PT)
vv=T.reshape(-1)[fi];uv=UV.reshape(-1,2)[fi]
lo=V.min(0);hi=V.max(0);q=np.round((V[vv]-lo)/(hi-lo)*65535).astype(np.uint16)
n=VN[vv];n[ln(n)<1e-6]=(0,1,0);n/=ln(n)[:,None]
slot=np.array([SL.get(k,4) for k in names])[vp[vv]]
def fr(d,r):
    y=un(d);x=un(r-y*(r@y));return np.c_[x,y,np.cross(x,y)]
R={'pelvis':(HIP,A(0,1,0),A(1,0,0)),'chest':(HIP,A(0,1,0),A(1,0,0)),'head':(HD,A(0,1,0),A(1,0,0)),'gun':(A(0,0,0),A(0,1,0),A(1,0,0))}
for s,k in((1,'R'),(-1,'L')):
    j=JJ[s];b=un(j['E']-(j['S']+j['W'])/2);c=un(j['K']-(j['T']+j['F'])/2)
    R['arm'+k]=(j['S'],j['E']-j['S'],b);R['fore'+k]=(j['E'],j['W']-j['E'],b);R['hand'+k]=(j['H'],A(0,1,0),A(1,0,0));R['thigh'+k]=(j['T'],j['K']-j['T'],c);R['shin'+k]=(j['K'],j['F']-j['K'],c)
    a=np.radians(8*s);R['foot'+k]=(j['F'],A(0,1,0),A(np.cos(a),0,np.sin(a)))
inv_=[]
for k in B:
    p,d,r=R[k];M=np.eye(4);M[:3,:3]=fr(d,r);M[:3,3]=p;inv_.append(np.round(np.linalg.inv(M).T.ravel(),5).tolist())
np.savez(WORK+'ex.npz',I=I,PTT=PT)
import struct
P32=(V[vv]).astype(np.float32);meta=dict(n=len(vv),parts=names)
open(WORK+'pos.bin','wb').write(P32.tobytes());open(WORK+'uvn.bin','wb').write(np.c_[uv/[sx,sy],n].astype(np.float32).tobytes())
G=dict(body=['jersey','pants','head','mask','handR','handL','shoeR','shoeL','pack'],gun=['marker'],hat0=['hat0'],hat1=['hat1'],hat2=['hat2'],hat3=['hat3'])
ix={g:I[np.isin(PT,[names.index(k) for k in ks])] for g,ks in G.items()}
for g,i in ix.items():open(f'{WORK}i_{g}.bin','wb').write(i.astype(np.uint32).tobytes())
open(ROOT+'_simp.mjs','w').write("""import{MeshoptSimplifier as S}from'meshoptimizer';import fs from'fs';await S.ready;const d='"""+WORK+"""',f=n=>{const b=fs.readFileSync(d+n);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},p=new Float32Array(f('pos.bin')),a=new Float32Array(f('uvn.bin'));
for(const g of['body','gun','hat0','hat1','hat2','hat3']){const i=new Uint32Array(f('i_'+g+'.bin'));const t=Math.floor(i.length*.24/3)*3;const[r,e]=S.simplifyWithAttributes(i,p,3,a,5,[.3,.3,.15,.15,.15],null,t,.08);console.log(g,i.length/3,r.length/3,e.toFixed(3));fs.writeFileSync(d+'l_'+g+'.bin',r)}""")
print(subprocess.run(['node','_simp.mjs'],cwd=ROOT,capture_output=True,text=True));import os;os.remove(ROOT+'_simp.mjs')
L={g:np.frombuffer(open(f'{WORK}l_{g}.bin','rb').read(),np.uint32).reshape(-1,3) for g in G}
# up close, your own view needs only the marker, gloves, and sleeves
js=I[PT==names.index('jersey')];fw=Wt[vv][:,[3,4,6,7]].sum(1);js=js[(fw[js]>.995).all(1)];arms=np.r_[I[np.isin(PT,[names.index('handR'),names.index('handL')])],js]
def b64(a):import base64;return base64.b64encode(a).decode()
def d16(a): # small steps between neighbors, low bytes and then high bytes
    a=np.asarray(a).astype(np.int64);d=np.diff(np.r_[0,a]);d=((d+32768)&65535)-32768;d=((d<<1)^(d>>63))&0xffff;return (d&255).astype(np.uint8).tobytes()+(d>>8).astype(np.uint8).tobytes()
def oct_(n):
    n=n/np.abs(n).sum(1)[:,None];x,y=n[:,0].copy(),n[:,1].copy();m=n[:,2]<0;x2=(1-np.abs(y))*np.where(x>=0,1,-1);y2=(1-np.abs(x))*np.where(y>=0,1,-1);x=np.where(m,x2,x);y=np.where(m,y2,y);return np.round(np.c_[x,y]*127+127).astype(np.uint8)
raw=b''.join(d16(q[:,i]) for i in range(3))+b''.join(d16(np.round(uv[:,i]/[sx,sy][i]*65535)) for i in range(2))
on=oct_(n);raw+=on[:,0].tobytes()+on[:,1].tobytes()+slot.astype(np.uint8).tobytes()
oo=o[vv];w2=np.round(w[vv][:,1:]*255).astype(np.uint8)
for i in range(3):raw+=oo[:,i].astype(np.uint8).tobytes()
raw+=w2[:,0].tobytes()+w2[:,1].tobytes()
order=[('body',ix['body']),('gun',ix['gun'])]+[(f'hat{i}',ix[f'hat{i}']) for i in range(4)]+[('loBody',L['body']),('loGun',L['gun'])]+[(f'loHat{i}',L[f'hat{i}']) for i in range(4)]+[('arms',arms)]
runs=[]
order=[(k,tidy(a) if k!='body' and k!='gun' and not k.startswith('hat') else a) for k,a in order]
for k,a in order:runs.append([k,int(a.size)]);raw+=d16(a.ravel())
import zlib;print('verts',len(vv),'raw',len(raw),'gz',len(zlib.compress(raw,9)),runs)
json.dump(dict(verts=len(vv),lo=np.round(lo,5).tolist(),hi=np.round(hi,5).tolist(),runs=runs,rest=inv_,data=b64(raw)),open(ROOT+'src/play/player.json','w'),separators=(',',':'))
t=np.load(WORK+'tex.npz');S_=1536;sz=t['d'].shape[0]
im=[]
for k in 'dabxy':
    a=Image.fromarray(t[k]);w_,h_=int(sx*sz),int(sy*sz);im.append(np.asarray(a.crop((0,0,w_,h_)).resize((S_,S_),Image.LANCZOS)))
Image.fromarray(np.concatenate(im)).save(ROOT+'src/play/player.webp',quality=55,method=6)
