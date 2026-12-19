# Redraws the flyover-3v3 film's words (clock, subtitle, legend) in Lexend over the 3D film. Usage: python3 flyover-lexend.py in.mp4 out.mp4
import subprocess,sys,numpy as np
from PIL import Image,ImageDraw,ImageFont
SRC,OUT=sys.argv[1],sys.argv[2]
W,H=1920,1080;BG=(10,24,17)
def F(sz,wt):
    f=ImageFont.truetype(__import__('os').path.join(__import__('os').path.dirname(__file__),'lexend.woff2'),sz);f.set_variation_by_axes([wt]);return f
FT,FS,FL=F(34,600),F(25,400),F(27,400)
PAPER=(238,237,230);SUB=(195,208,201)
TL=(0,0,800,138)
TR=(1385,28,1920,190)
def tr_img():
    im=Image.new('RGB',(TR[2]-TR[0],TR[3]-TR[1]),BG);d=ImageDraw.Draw(im)
    for (c,txt,y) in [((89,159,254),'Blue = what our 3 can see',59),((239,87,82),'Red = what their 3 can see',109),((255,211,0),'Yellow icon = seen right now',159)]:
        cx,cy=1416-TR[0],y-TR[1];d.ellipse((cx-14.5,cy-14.5,cx+14.5,cy+14.5),fill=c)
        d.text((1448-TR[0],y+6-TR[1]),txt,font=FL,fill=PAPER,anchor='ls')
    return im
TRI=tr_img()
cache={}
def tl_img(s):
    if s in cache:return cache[s]
    im=Image.new('RGB',(TL[2]-TL[0],TL[3]-TL[1]),BG);d=ImageDraw.Draw(im)
    d.text((48,67),f'{s} s',font=FT,fill=PAPER,anchor='ls')
    d.text((176,67),'6x slower',font=FT,fill=PAPER,anchor='ls')
    d.text((48,113),'Midwest Open 2026, 3 v 3, 75° view',font=FS,fill=SUB,anchor='ls')
    cache[s]=np.asarray(im);return cache[s]
TRA=np.asarray(TRI)
dec=subprocess.Popen(['ffmpeg','-v','error','-i',SRC,'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1920x1080','-r','30','-i','-','-c:v','libx264','-preset','slow','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',OUT],stdin=subprocess.PIPE)
n=0;still=None
while True:
    b=dec.stdout.read(W*H*3)
    if len(b)<W*H*3:break
    a=np.frombuffer(b,np.uint8).reshape(H,W,3).copy()
    a[TL[1]:TL[3],TL[0]:TL[2]]=tl_img(f'{min(n/180,3.39):.2f}')
    a[TR[1]:TR[3],TR[0]:TR[2]]=TRA
    enc.stdin.write(a.tobytes())
    if n==270:Image.fromarray(a).save(OUT.replace('.mp4','-still.jpg'),quality=92)
    n+=1
enc.stdin.close();enc.wait();print('frames',n)
