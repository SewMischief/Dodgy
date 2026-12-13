# Final picture J (Goldy, Dec 12): framing A, clean-diagram style (tone F), real shadows, dark gray dead zone on the ground.
# Picture J as a pair (Goldy, Dec 12): slide 1 hides the player (view G, over the shooter's shoulder),
# slide 2 reveals him (view F, at the lying player's level). Look B, real shadows.
import json,sys
from PIL import Image, ImageDraw, ImageFont
F='/usr/share/fonts/opentype/inter/'
def f(n,s): return ImageFont.truetype(F+n,s)
BG=(12,26,20); PAPER=(242,238,230); OR=(255,122,31); MUTE=(183,200,190); DZ=(70,74,72); OUT='/mnt/project-files/break-dead-zone/'
def build(key,img,proj,calls,kicker,title,take,legend,foot,cap):
    P=json.loads(open(proj).read().split('PROJ ',1)[1]); g=Image.open(img).convert('RGB'); W,H=g.size; S=W/1664; d=ImageDraw.Draw(g,'RGBA')
    for pt,txt,at,col,sub in calls:
        pt=P[pt] if isinstance(pt,str) else pt
        x,y=pt[0]*W,pt[1]*H; lx,ly=at[0]*W,at[1]*H; ft=f('Inter-Bold.otf',int(26*S)); fs=f('Inter-Medium.otf',int(20*S))
        tw=max(d.textlength(txt,font=ft), d.textlength(sub,font=fs) if sub else 0); th=int((36 if not sub else 64)*S)
        bx0,by0,bx1,by1=lx-tw/2-16*S,ly-th/2,lx+tw/2+16*S,ly+th/2
        ex=min(max(x,bx0),bx1); ey=by1 if y>by1 else by0 if y<by0 else ly
        d.line([(ex,ey),(x,y)],fill=(12,26,20,230),width=int(3*S)); d.ellipse([x-6*S,y-6*S,x+6*S,y+6*S],fill=col,outline=(12,26,20),width=int(2*S))
        d.rounded_rectangle([bx0,by0,bx1,by1],int(10*S),fill=(12,26,20,235)); d.rounded_rectangle([bx0,by0,bx0+6*S,by1],int(3*S),fill=col)
        d.text((lx,by0+(8 if sub else 4)*S),txt,font=ft,fill=PAPER,anchor='ma')
        if sub: d.text((lx,by0+38*S),sub,font=fs,fill=MUTE,anchor='ma')
    g.save(OUT+f'J{key}-graphic-final.png')
    sl=Image.new('RGB',(1920,1080),BG); s=ImageDraw.Draw(sl)
    s.text((128,96),kicker,font=f('Inter-SemiBold.otf',26),fill=OR); s.text((128,132),title,font=f('InterDisplay-Bold.otf',64),fill=PAPER)
    sl.paste(g.resize((1664,620),Image.LANCZOS),(128,250)); s.text((128+832,885),take,font=f('Inter-SemiBold.otf',28),fill=PAPER,anchor='ma')
    y=940; x=128; fs=f('Inter-Regular.otf',23)
    for col,txt in legend: s.rounded_rectangle([x,y+4,x+26,y+28],6,fill=col); s.text((x+36,y),txt,font=fs,fill=MUTE); x+=s.textlength(txt,font=fs)+66
    for i,l in enumerate(foot): s.text((128,990+34*i),l,font=fs,fill=MUTE)
    sl.save(OUT+f'J{key}-slide-1920.png')
    p=sl.resize((960,540),Image.LANCZOS); B=12; CAP=58; out=Image.new('RGB',(984,540+B+CAP),(14,40,24)); out.paste(p,(B,B)); o=ImageDraw.Draw(out)
    o.rounded_rectangle([14,562,52,600],8,fill=OR); o.text((33,581),'J'+key,font=f('Inter-Bold.otf',22),fill='white',anchor='mm'); o.text((66,564),cap,font=f('Inter-Bold.otf',28),fill='white')
    out.save(OUT+f'J{key}-slide-small.jpg',quality=72)

build('','/tmp/dz/snk/fullE.png','/tmp/dz/snk/projE.txt',
  [((0.874,0.61),'Shooter, 21 ft away',(0.84,0.75),OR,'Player 5\'10" tall, marker at 5 ft high'),
   ((0.673,0.3942),'Lowest shooting angle possible',(0.67,0.10),OR,'passes 8 in over the player'),
   ('player','5\'10" snake player',(0.50,0.69),PAPER,'~16" prone height'),
   ('land','Paint lands here',(0.24,0.12),OR,'10 ft+ straight back from the snake beam')],
  'DEAD ZONES  ·  HIDING BEHIND A SNAKE BEAM','Flat on the ground, out of reach',
  'Dead zone: there are 360 cubic feet of dead zone behind the snake beam.',
  [((70,74,72),'Dead zone: a 16 in snake player within 4 ft of cover can\'t be hit'),(OR,'The shot: 15 balls along its real path'),((200,196,186),'Rings: distance from the shooter, every 5 ft')],
  ['Two 10 ft snake beams, a cake against the far side near the end. Shooter about 21 ft from the player, 3 g ball at 290 fps, lowest arc.','Real bunker shapes from the app. Every spot on the ground was tested with the real ball flight.'],
  'Final slide: flat behind a snake beam, out of reach')
