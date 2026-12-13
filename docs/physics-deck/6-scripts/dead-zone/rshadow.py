import sys,math,numpy as np; sys.path.insert(0,'/tmp/dz')
from PIL import Image, ImageDraw
import model as M, render as R, shadow as SH
z=np.load('/tmp/dz/reach0.25.npz'); r=z['r']; inb=z['inb']
BG=np.array(R.BG,float); OR=np.array([255,122,31.]); BL=np.array([108,195,240.])
# colour: fully dead -> blue, partly covered -> blend, every shooter can hit -> faint orange
img=np.zeros(r.shape+(3,))+BG
dead=(r==0)&~inb; part=(r>0)&(r<1)&~inb; full=(r>=1)&~inb
a=(1-r[part])[:,None]
img[part]=BG*(1-a*0.6)+BL*(a*0.6)
img[dead]=BG*0.25+BL*0.75
h,w=r.shape
# both teams: right half = left-box shooters, left half = mirror
img[:, :w//2]=img[:, ::-1][:, :w//2]
im=Image.fromarray(img.astype(np.uint8)).resize((R.PW,R.PH),Image.NEAREST if False else Image.BILINEAR)
d=ImageDraw.Draw(im,'RGBA'); s=R.S; P=lambda x,y:(x*s,y*s); LINE=R.LINE
for gx in range(10,150,10): d.line([P(gx,0),P(gx,120)],fill=LINE+(30,),width=2)
for gy in range(10,120,10): d.line([P(0,gy),P(150,gy)],fill=LINE+(30,),width=2)
d.line([P(75,0),P(75,120)],fill=LINE+(140,),width=4); d.rectangle([P(0,0),P(150,120)],outline=LINE+(200,),width=4)
# bunkers with their real footprints, brightness by height
hm=SH.HM; bunk=(hm>0)
shade=np.clip(0.35+hm/8,0,1)
over=np.zeros(hm.shape+(4,),np.uint8); over[bunk,:3]=np.array(LINE); over[bunk,3]=(shade[bunk]*255).astype(np.uint8)
ov=Image.fromarray(over,'RGBA').resize((R.PW,R.PH),Image.BILINEAR); im.paste(ov,(0,0),ov)
for x in (0,147.5): d.rectangle([P(x,57),P(x+2.5,63.5)],fill=LINE+(230,))
for sy in (57.0,59.3,61.6,63.9):
    R.drop(d,4.4,sy,0.0,s,0.3); R.drop(d,145.6,sy,math.pi,s,0.3)
out=Image.new('RGB',(3328,1240),R.BG); out.paste(im,((3328-R.PW)//2,0)); out.save(sys.argv[1])
