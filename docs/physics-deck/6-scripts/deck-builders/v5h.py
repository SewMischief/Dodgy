# v5h: high-lob blooper (Goldy, Dec 12 3:55 PM PT: "Throw that in... It'll get some laughs").
# Numbers: shot-math lob into 10 mph headwind, 3 g .685 at 290 fps, 70F sea level (RK4): 89.3 deg lands 78 ft BEHIND the shooter; 75 deg lands 32 ft (117 calm).
import os
P=os.environ.get('SLIDES','/home/user/deck/project/slides/')
f=P+'high-lob.html'; s=open(f).read()
card='<div class="rise" style="margin-top:22px;width:720px;padding:14px 24px;border:3px dashed #FF7A1F;border-radius:18px;--i:3;"><p style="font-size:25px;line-height:1.32;"><b style="font-family:Oswald,Arial,sans-serif;color:#FF7A1F;letter-spacing:0.04em;">BLOOPER</b> We lobbed one nearly straight up into a 10 mph headwind, and our aiming math hung, waiting for it to arrive. It never does: the wind blows it back to land 78 feet <b>behind</b> you.</p></div>'
import re as _r
s=_r.sub(r'\n<div class="rise" style="margin-top:2\dpx;width:720px;padding:[^"]*dashed.*?</div>','',s,flags=_r.S)
if 'BLOOPER' not in s:
    k='</p>\n</div></div>\n<p class="foot">'
    assert k in s; s=s.replace(k,'</p>\n'+card+'\n</div></div>\n<p class="foot">',1); open(f,'w').write(s)
n=open('notes3.py').read(); add="One more, for fun. We tried this lob into a 10 mph headwind and our computer just... hung. It was waiting for the ball to reach the target, and it never does. The wind blows it back and it lands 78 feet behind you. We had to teach the math to give up."
old="Just never on a target you can see from a normal lane, in any time that matters."
if add not in n: assert old in n; n=n.replace(old,old+'\n'+add,1); open('notes3.py','w').write(n)
print('ok')
