import sys,numpy as np; sys.path.insert(0,'/tmp/dz')
import render as R
from PIL import Image, ImageDraw
z=np.load('/tmp/dz/reach0.25.npz'); r=z['r']; inb=z['inb']
h,w=r.shape
r=r.copy()
TURF=np.array([34,66,50.]); BL=np.array([108,195,240.])
a=np.where(r==0,0.42,(1-r)*0.26); a[inb]=0
img=TURF*(1-a[...,None])+BL*a[...,None]
# crisp edge where dead begins, so shadows read clearly
dead=(r==0)&~inb
edge=dead&~(np.roll(dead,1,0)&np.roll(dead,-1,0)&np.roll(dead,1,1)&np.roll(dead,-1,1))
img[edge]=np.array([170,225,250.])
im=Image.fromarray(img.astype(np.uint8)).resize((3000,2400),Image.BILINEAR)
d=ImageDraw.Draw(im,'RGBA'); s=20
for gx in range(10,150,10): d.line([(gx*s,0),(gx*s,2400)],fill=(183,200,190,40),width=4)
for gy in range(10,120,10): d.line([(0,gy*s),(3000,gy*s)],fill=(183,200,190,40),width=4)
d.line([(1500,0),(1500,2400)],fill=(183,200,190,150),width=4); d.rectangle([0,0,2999,2399],outline=(183,200,190,220),width=10)
for sy in (57.0,59.3,61.6,63.9): R.drop(d,4.4,sy,0.0,s,0.22)  # shooters on one box (blue drops)
im.save('/tmp/dz/ground1.png')
