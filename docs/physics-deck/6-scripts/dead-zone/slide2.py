import sys
from PIL import Image, ImageDraw, ImageFont
F='/usr/share/fonts/opentype/inter/'
def f(n,s): return ImageFont.truetype(F+n,s)
V=sys.argv[1]
T={'B':dict(title='Stand and shoot',labels=[(None,'Both shooters stay within a foot of their spot. First shot at 0.5 s.')],
    foot='Dead zone about 12 ft. Runners: 10 yd in 2.0 s, 20 yd in 3.0 s, 40 yd in 5.0 s. 3 g ball at 290 fps.'),
   'D':dict(title='Shadows: where paint can\'t reach',labels=[(None,'Shooters all along both start boxes fire at once from a 5 ft shooting height. Low targets count within 4 ft of a bunker.')],
    foot='Within 4 ft of a bunker: 3\'6" behind tall bunkers, 3\'0" under 5\'1", 2\'6" under 4\'2", 2\'0" behind snake beams. Farther out: 5 ft. 3 g at 290 fps.'),
   'E':dict(title='Shadows in 3D',labels=[(None,'Same shadows as the top view: shooters along both start boxes, 5 ft shooting height, 3.5 ft target.')],
    foot='Real bunker shapes from the app. Low arc only, 3 g at 290 fps.'),
   'F':dict(title='Shadows in 3D: one side',labels=[(None,'Shooters along one start box (blue drops), 5 ft shooting height. Low targets count within 4 ft of a bunker.')],
    foot='Real bunker shapes from the app. Low arc only, 3 g at 290 fps.'),
   'G':dict(title='Shadows in 3D: five starters, one step',labels=[(None,'5 starters, each takes one 2.5 ft step from the box (forward or sideways) in 0.65 s, then fires.')],
    foot='Dead on their half drops from 19% to 15%. Same shooting height, target heights, and real bunker shapes.'),
   'H':dict(title='What one step buys you',labels=[(None,'Orange = dead when lined up on the box, hittable after one step. Blue = still dead.')],
    foot='About 330 sq ft opens up, mostly thin slivers along shadow edges and behind tall bunkers near the box.'),
   'C':dict(title='One step first, then shoot',labels=[(0,'One 2.5 ft step to the Dorito side. First shot 0.65 s.'),(1,'One 2.5 ft step to the snake side. First shot 0.65 s.')],
    foot='One step = 2.5 ft at 80% of runner speed (6 t²): 0.65 s. Dead zone grows from about 12 ft to about 15 ft.')}[V]
W,H=1920,1080; BG=(12,26,20); PAPER=(242,238,230); OR=(255,122,31); BL=(108,195,240); MUTE=(183,200,190)
sl=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(sl)
d.text((128,96),'OFF THE BREAK  ·  MIDWEST OPEN, CINCINNATI',font=f('Inter-SemiBold.otf',26),fill=OR)
d.text((128,132),T['title'],font=f('InterDisplay-Bold.otf',64),fill=PAPER)
g=Image.open(f'/mnt/project-files/break-dead-zone/{V}-graphic-3328x1240.png') if V not in 'FGH' else None
if V in 'FGH': g=Image.open(f'/mnt/project-files/break-dead-zone/{V}-graphic-final.png').resize((1157,620)); sl.paste(g,(128+(1664-1157)//2,250))
else: g=g.resize((1664,620)); sl.paste(g,(128,250))
for i,txt in T['labels']:
    x=128+(i*889 if i is not None else 1664//2-d.textlength(txt,font=f('Inter-SemiBold.otf',28))//2)
    d.text((x,885),txt,font=f('Inter-SemiBold.otf',28),fill=PAPER)
y=940; x=128; fs=f('Inter-Regular.otf',23)
LEG0=((BL,'Dead: no shooter on the box can hit it'),((60,110,130),'Partly: only some spots on the box can'),((12,26,20),'Open: every shooter can'),((183,200,190),'Brighter bunker = taller'))
LEG={'D':LEG0,'E':LEG0[:3],'F':LEG0[:3],'G':LEG0[:3],'H':((OR,'Opened up by the step'),(BL,'Still dead'))}
for col,txt in LEG.get(V,((BL,'Dead zone: they get there before your first ball'),(OR,'Hit zone (brighter = more time)'),((40,52,46),'Blocked: bunkers 6 ft or taller'),((90,104,96),'Dim bunkers: under 6 ft, shot over'))):
    d.rounded_rectangle([x,y+4,x+26,y+28],6,fill=col,outline=(183,200,190) if col==(12,26,20) else None,width=2); d.text((x+36,y),txt,font=fs,fill=MUTE); x+=d.textlength(txt,font=fs)+66
d.text((128,990),T['foot'],font=fs,fill=MUTE); (V not in 'DEFGH') and d.text((128,1024),'Blue drop = where the shot comes from; its tip points at the other start box.',font=fs,fill=MUTE)
sl.save(f'/mnt/project-files/break-dead-zone/{V}-slide-1920.png')
p=sl.resize((960,540)); B=12; CAP=58
out=Image.new('RGB',(960+2*B,540+B+CAP),(14,40,24)); out.paste(p,(B,B)); d=ImageDraw.Draw(out)
d.ellipse([14,540+B+10,52,540+B+48],fill=PAPER); d.text((23,540+B+12),V,font=f('Inter-Bold.otf',28),fill=(14,40,24))
d.text((66,540+B+12),{'B':'Rough slide: stand and shoot (0.5 s)','C':'Rough slide: one 2.5 ft step first, then shoot (0.65 s)','D':'Rough slide: dead zones behind bunkers','E':'Rough slide: bunker shadows in 3D','F':'Rough slide: 3D shadows from one start box, angled view','G':'Rough slide: five starters, one step, then shoot','H':'Rough slide: lined up vs. one step, the difference'}[V],font=f('Inter-Bold.otf',28),fill=(255,255,255))
out.save(f'/mnt/project-files/break-dead-zone/{V}-rough-slide.jpg',quality=60)
