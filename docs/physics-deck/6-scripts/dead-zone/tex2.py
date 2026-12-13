import sys,math,numpy as np; sys.path.insert(0,'/tmp/dz')
from PIL import Image, ImageDraw
import render as R, shadow as SH
mode=sys.argv[1]
a=np.load('/tmp/dz/reach0.25.npz'); b=np.load('/tmp/dz/reach0.25step.npz'); inb=a['inb']
TURF=np.array([34,66,50.]); BL=np.array([108,195,240.]); OR=np.array([255,122,31.])
def layer(img,r,col,dead_a=0.42,part_a=0.26):
    al=np.where(r==0,dead_a,(1-r)*part_a); al[inb]=0
    return img*(1-al[...,None])+col*al[...,None]
def edge(img,m,c):
    e=m&~(np.roll(m,1,0)&np.roll(m,-1,0)&np.roll(m,1,1)&np.roll(m,-1,1)); img[e]=c; return img
img=np.zeros(inb.shape+(3,))+TURF
if mode=='G':
    r=b['r']; img=layer(img,r,BL); img=edge(img,(r==0)&~inb,np.array([170,225,250.]))
else:  # H: what the step opens up. blue = still dead, orange = was dead, now someone can hit it
    ra,rb=a['r'],b['r']
    still=(rb==0)&~inb; opened=(ra==0)&(rb>0)&~inb
    img[still]=TURF*0.58+BL*0.42; img[opened]=TURF*0.4+OR*0.6
    img=edge(img,still,np.array([170,225,250.])); img=edge(img,opened,np.array([255,190,140.]))
im=Image.fromarray(img.astype(np.uint8)).resize((3000,2400),Image.BILINEAR); d=ImageDraw.Draw(im,'RGBA'); s=20
for gx in range(10,150,10): d.line([(gx*s,0),(gx*s,2400)],fill=(183,200,190,40),width=4)
for gy in range(10,120,10): d.line([(0,gy*s),(3000,gy*s)],fill=(183,200,190,40),width=4)
d.line([(1500,0),(1500,2400)],fill=(183,200,190,150),width=4); d.rectangle([0,0,2999,2399],outline=(183,200,190,220),width=10)
if mode=='G' or mode=='H':
    # five starters, each with a faint ring showing the one-step reach
    for sx,sy in SH.STARTERS:
        d.ellipse([(sx-SH.STEP)*s,(sy-SH.STEP)*s,(sx+SH.STEP)*s,(sy+SH.STEP)*s],outline=(255,255,255,120),width=6)
    for sx,sy in SH.STARTERS: R.drop(d,sx,sy,0.0,s,0.22)
im.save(f'/tmp/dz/ground1.png')
