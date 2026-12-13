import sys,json,math; sys.path.insert(0,'/tmp/dz')
import numpy as np; from PIL import Image, ImageDraw
import model as M
BG=(12,26,20); ORANGE=np.array([255,122,31]); DEEP=(184,74,8); BLUE=(108,195,240); LINE=(183,200,190)
PW,PH,GAP=1550,1240,228; S=PW/150
import os
MOVE=0.8  # moving shooters: 80% of the runner's speed-up (6 t^2 ft)
def move_time(ft): return (ft/(7.5*MOVE))**0.5
V=os.environ.get('V','B')
SPOTS={'B':[('Stand and shoot',(3.0,60.0),0.5)],
       'C':[('One step to the Dorito side',(3.75,57.61),move_time(2.5)),('One step to the snake side',(3.75,62.39),move_time(2.5))]}[V]  # F9 (Goldy, Dec 12): one step = 2.5 ft, timed by the runner model at 80% (6 t^2) = 0.65 s; same direction as the old 6 ft move
PW_=PW
def panel(sp,react,scale=1.0):
    M.SHOOT=sp; M.REACT=react
    w,h=int(PW*scale),int(PH*scale); s=S*scale
    xs=(np.arange(w)+.5)/s; ys=(np.arange(h)+.5)/s; X,Y=np.meshgrid(xs,ys)
    m,_,_=M.margin(X,Y); v=M.visible(X,Y)
    img=np.zeros((h,w,3))+BG
    their=X>75
    # dead zone: runner beats your first ball there
    dead=their&(m<0)
    img[dead]=img[dead]*0.55+np.array(BLUE)*0.45
    # hit zone heat: brighter orange = more time to have paint waiting
    hz=their&(m>=0)&v
    a=np.clip(m/1.2,0,1)[hz]*0.75+0.2
    img[hz]=img[hz]*(1-a[:,None])+ORANGE*a[:,None]
    # no line of sight: darken
    sh=their&~v
    img[sh]=img[sh]*0.55
    im=Image.fromarray(img.astype(np.uint8)); d=ImageDraw.Draw(im,'RGBA')
    P=lambda x,y:(x*s,y*s)
    lw=max(1,int(2*scale))
    for gx in range(10,150,10): d.line([P(gx,0),P(gx,120)],fill=LINE+(40,),width=lw)
    for gy in range(10,120,10): d.line([P(0,gy),P(150,gy)],fill=LINE+(40,),width=lw)
    d.line([P(75,0),P(75,120)],fill=LINE+(140,),width=lw*2)
    d.rectangle([P(0,0),P(150,120)],outline=LINE+(200,),width=lw*2)
    HMr=np.load('/tmp/dz/HM.npy'); TL=np.load('/tmp/dz/TALL.npy'); bk=HMr>0.05
    ov=np.zeros(HMr.shape+(4,),np.uint8); ov[bk,:3]=LINE; ov[bk,3]=np.where(TL[bk],245,165)
    ovi=Image.fromarray(ov,'RGBA').resize((w,h),Image.BILINEAR); im.paste(ovi,(0,0),ovi); d=ImageDraw.Draw(im,'RGBA')
    for x in (0,147.5): d.rectangle([P(x,57),P(x+2.5,63.5)],fill=LINE+(230,))
    # lanes
    info=[]
    for n,bx,by in M.LANES:
        out,f,tc=M.lane(n,bx,by)
        ok=[o for o in out if o[3]>=0 and o[5]]
        pts=[P(o[1],o[2]) for o in out]
        for i in range(0,len(pts)-1,6): d.line([pts[i],pts[min(i+3,len(pts)-1)]],fill=BLUE+(255,),width=int(5*scale))
        for o in ok: d.ellipse([P(o[1]-0.6,o[2]-0.6),P(o[1]+0.6,o[2]+0.6)],fill=(255,210,120,255))
        if ok:
            o=ok[0]; r=1.6; d.ellipse([P(o[1]-r,o[2]-r),P(o[1]+r,o[2]+r)],fill=tuple(ORANGE)+(255,),outline=(255,255,255,255),width=int(4*scale))
        info.append(dict(lane=n,bunker_xy=[bx,by],runner_in_cover_s=round(tc,2),
            first_hit=None if not ok else dict(ft_from_their_box=round(ok[0][0],1),xy=[round(ok[0][1],1),round(ok[0][2],1)],runner_there_s=round(float(M.trun(ok[0][0])),2),shot_range_ft=round(ok[0][6]),
              fire_by_s=round(float(M.trun(ok[0][0])-M.tfly(ok[0][6])),2)),
            feet_open_and_in_time=len(ok)*0.25))
    # shooter
    return im,info
def drop(d,x,y,ang,s,u=0.47):
    # the app's minimap player marker (View3D drawMini): blue drop, white edge, white dot, tip = facing
    pts=[(x+10*u*math.cos(ang),y+10*u*math.sin(ang))]
    for i in range(41):
        a=0.8+(2*math.pi-1.6)*i/40; pts.append((x+6*u*math.cos(a+ang),y+6*u*math.sin(a+ang)))
    pts=[(px*s,py*s) for px,py in pts]
    d.polygon(pts,fill=(29,78,216,255)); d.line(pts+[pts[0]],fill=(255,255,255,255),width=max(2,int(3*u*s*0.5)),joint='curve')
    rr=2.2*u; d.ellipse([(x-rr)*s,(y-rr)*s,(x+rr)*s,(y+rr)*s],fill=(255,255,255,255))
def both(sp,react,scale):
    # mirror our shooter's view so both teams shoot at once (field is mirror-symmetric)
    im,info=panel(sp,react,scale); w,h=im.size
    fl=im.transpose(Image.FLIP_LEFT_RIGHT); im.paste(fl.crop((0,0,w//2,h)),(0,0))
    d=ImageDraw.Draw(im,'RGBA'); s=S*scale; x,y=sp
    drop(d,x,y,math.atan2(M.RBOX[1]-y,M.RBOX[0]-x),s)
    drop(d,150-x,y,math.atan2(M.RBOX[1]-y,(150-M.RBOX[0])-(150-x)),s)
    return im,info
def shape(d,b,P,s):
    n,x,y,w,h=b; f=LINE+((240,) if M.HEIGHT[n]>=6 else (110,)); dirx=1 if x<75 else -1
    if n in('dorito','baby','cake'):
        r=w/2; d.polygon([P(x+dirx*r,y),P(x-dirx*r*0.6,y-r),P(x-dirx*r*0.6,y+r)],fill=f)
    elif n in('can','tree'): d.ellipse([P(x-w/2,y-w/2),P(x+w/2,y+w/2)],fill=f)
    elif n=='plus':
        d.rectangle([P(x-w/2,y-1.8),P(x+w/2,y+1.8)],fill=f); d.rectangle([P(x-1.8,y-h/2),P(x+1.8,y+h/2)],fill=f)
    elif n in('temple','maya'):
        d.rectangle([P(x-w/2,y-h/2),P(x+w/2,y+h/2)],fill=f); q=w*0.22; d.rectangle([P(x-q,y-q),P(x+q,y+q)],fill=(70,90,80,255))
    else: d.rectangle([P(x-w/2,y-h/2),P(x+w/2,y+h/2)],fill=f)
if __name__=='__main__':
    scale=float(sys.argv[1]) if len(sys.argv)>1 else 1.0
    out=Image.new('RGB',(int((2*PW+GAP)*scale),int(PH*scale)),BG); allinfo={}
    x0=0 if len(SPOTS)==2 else (2*PW+GAP-PW)//2
    for i,(name,sp,react) in enumerate(SPOTS):
        im,info=both(sp,react,scale); out.paste(im,(int((x0+i*(PW+GAP))*scale),0)); allinfo[name]=dict(shooter_xy=sp,first_shot_s=round(react,2),lanes=info)
    out.save(sys.argv[2]); json.dump(allinfo,open(f'/tmp/dz/info-{V}.json','w'),indent=1)
