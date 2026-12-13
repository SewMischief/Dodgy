import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from PIL import Image, ImageDraw, ImageFont
from sim import *
SP=[260,270,280,290,300]; COL=['#9ca3af','#60a5fa','#34d399','#f59e0b','#dc2626']
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def frame(src,dst,badge,cap):
    im=Image.open(src).convert('RGB'); B=18; W=im.width+2*B; capH=70
    out=Image.new('RGB',(W,im.height+B+capH),'#0E2818'); out.paste(im,(B,B))
    d=ImageDraw.Draw(out); sz=22
    while ImageFont.truetype(FB,sz).getlength(cap)>W-B-70 and sz>12: sz-=1
    f=ImageFont.truetype(FB,sz); fb=ImageFont.truetype(FB,26)
    y=im.height+B+14; d.rounded_rectangle((B,y,B+40,y+40),8,fill='white'); d.text((B+20,y+20),badge,font=fb,fill='#0E2818',anchor='mm')
    d.text((B+56,y+20),cap,font=f,fill='white',anchor='lm')
    out.save(dst,quality=60,optimize=True)
def style(ax,title):
    ax.set_xlabel('distance (ft)'); ax.set_ylabel('height (ft)'); ax.grid(alpha=.3); ax.set_title(title,fontsize=11,pad=8)
kk=k(3.25)
# A: flat shots
fig,ax=plt.subplots(figsize=(8,3.6),dpi=80)
for v,c in zip(SP,COL):
    p=fly(v,kk,0); ax.plot([q[0] for q in p],[q[1] for q in p],c=c,lw=2,label=f'{v} fps · drop {4-at(p,50)[1]:.1f} ft @50, {4-at(p,100)[1]:.1f} @100, lands {p[-1][0]:.0f} ft')
for x in (50,100): ax.axvline(x,c='k',ls=':',lw=1)
ax.set_ylim(0,4.6); ax.set_xlim(0,125); style(ax,'Fired dead level from 4 ft (gun height), 3.25 g ball'); ax.legend(fontsize=8,loc='lower left')
fig.tight_layout(); fig.savefig('a.png'); plt.close()
frame('a.png','/mnt/project-files/play-models/5-shot-speeds-flat.jpg','A','Level shots, 260 to 300 fps: drop and where they land')
# B: angle needed for 175 and 220, and max lob
fig,ax=plt.subplots(figsize=(8,3.6),dpi=80)
for v,c in zip(SP,COL):
    d,a=best(v,kk); p=fly(v,kk,a); ax.plot([q[0] for q in p],[q[1] for q in p],c=c,lw=2,label=f'{v} fps: farthest {d:.0f} ft at {a:.0f}°')
p=fly(300,0.014,27.5); ax.plot([q[0] for q in p],[q[1] for q in p],c='#7c3aed',lw=2,ls='--',label='game today (300 fps): 172 ft')
for x,l in ((175,'175'),(220,'220')): ax.axvline(x,c='k',ls=':',lw=1); ax.text(x+2,2,l+' ft',fontsize=9)
ax.set_ylim(0,None); style(ax,'Farthest possible lob, 3.25 g ball (real paintballs rarely fly this clean)'); ax.legend(fontsize=8,loc='lower center',ncol=2)
fig.tight_layout(); fig.savefig('b.png'); plt.close()
frame('b.png','/mnt/project-files/play-models/6-shot-speeds-lob.jpg','B','Farthest lob by speed, vs 175 ft, 220 ft, and the game today')
# C: 3g vs 3.5g
fig,(a1,a2)=plt.subplots(1,2,figsize=(9,3.6),dpi=80)
for m,c in ((3.0,'#60a5fa'),(3.5,'#dc2626')):
    for el,ls in ((0,'-'),(5,'--')):
        p=fly(300,k(m),el); a1.plot([q[0] for q in p],[q[1] for q in p],c=c,ls=ls,lw=2,label=f'{m} g, {el}° up: lands {p[-1][0]:.0f} ft')
    p=fly(300,k(m),0); a2.plot([q[0] for q in p],[q[2] for q in p],c=c,lw=2,label=f'{m} g: {at(p,50)[2]:.0f} fps @50 ft, {at(p,100)[2]:.0f} @100')
style(a1,'Paths at 300 fps'); a1.set_ylim(0,None); a1.legend(fontsize=8)
a2.set_xlabel('distance (ft)'); a2.set_ylabel('speed (fps)'); a2.grid(alpha=.3); a2.set_title('Speed left (level shot)',fontsize=11,pad=8); a2.legend(fontsize=8)
fig.tight_layout(); fig.savefig('c.png'); plt.close()
frame('c.png','/mnt/project-files/play-models/7-shot-3g-vs-3-5g.jpg','C','3 g vs 3.5 g at 300 fps: heavier keeps speed and goes farther')
