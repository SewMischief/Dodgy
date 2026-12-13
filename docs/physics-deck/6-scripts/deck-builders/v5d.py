# v5 part D: cause-and-effect row icons, air-twist wording, "inches" written out on every slide.
import re,os
import os as _o
from v5a import ic
P=_o.environ.get('SLIDES','/home/user/deck/project/slides/')
ICON={'5 mph crosswind':'wind','3.5 g paint, same aim':'scale','Barrel tilted 0.5° high':'tilt','Ball with 10% more drag':'drag','5 mph headwind':'wind','10 fps slower (280)':'gauge','1 mm wobble at the tip':'tip'}
f=P+'cause-effect.html'; s=open(f).read()
for lab,k in ICON.items():
    old=f'<p style="width:520px;font-size:32px;font-weight:600;text-align:right;">{lab}</p>'
    if old in s: s=s.replace(old,f'<p style="width:520px;font-size:32px;font-weight:600;display:flex;align-items:center;justify-content:flex-end;gap:16px;">{lab}{ic(k,"#14231B",44,5)}</p>')
open(f,'w').write(s)
f=P+'air-twist.html'; s=open(f).read()
s=s.replace('Same bad paint, 2.5 g at 270 fps, no wind.','Same cheap paint, 2.5 g at 270 fps, no wind.')
s=s.replace('Humid air is under 1% lighter, so humidity barely matters.','Even fully humid air is under 2% lighter, so humidity barely matters.')
open(f,'w').write(s)
# "in" as a unit -> "inches" (Goldy: "in" reads like the word in). Text only, never inside tags or the notes.
UNIT=re.compile(r'(\d)(\s?)in\b(?!\w)')
def fix_text(t):
    def rep(m):
        num=re.search(r'[\d.]+$',t[:m.start()+1]); one=num and num.group(0) in ('1','1.0')
        return m.group(1)+' '+('inch' if one else 'inches')
    return UNIT.sub(rep,t)
for fn in sorted(os.listdir(P)):
    s=open(P+fn).read(); a=s.find('<aside>'); body,tail=(s[:a],s[a:]) if a>=0 else (s,'')
    parts=re.split(r'(<[^>]*>)',body); n=0
    for i,p in enumerate(parts):
        if p.startswith('<'):
            if 'aria-label=' in p: parts[i]=re.sub(r'aria-label="([^"]*)"',lambda m:'aria-label="'+fix_text(m.group(1))+'"',p)
            continue
        q=fix_text(p); n+=q!=p; parts[i]=q
    if n: open(P+fn,'w').write(''.join(parts)+tail); print(fn,n)
# word "in" after a number, and inch used as an adjective
FIX=[(' inches the air',' in the air'),('1/3 inches of','1/3 inch of'),('14 inches barrel','14-inch barrel'),('0.685 inches','0.685 inch'),('a 16 inches snake','a 16-inch snake'),
     ('Dead zone: a 16-inch snake player within 4 ft of cover can’t be hit','Dead zone: 16-inch player, within 4 ft of cover'),('The shot: 15 balls along its real path','The shot: 15 balls, real path'),('The shot: 10 balls along its real path','The shot: 10 balls, real path'),
     ('Rings: distance from the shooter, every 5 ft','Rings: every 5 ft from the shooter'),('humid air is under 1% lighter','humid air is at most about 2% lighter'),
     ('<p class="eyebrow">Aim</p>\n<h2>One millimeter at the barrel tip','<p class="eyebrow">Movement · Barrel tip</p>\n<h2>One millimeter at the barrel tip')]
for fn in sorted(os.listdir(P)):
    s=open(P+fn).read(); t=s
    for a,b in FIX: t=t.replace(a,b)
    if t!=s: open(P+fn,'w').write(t)
