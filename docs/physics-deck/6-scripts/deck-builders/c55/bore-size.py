import json
J=json.load(open('/tmp/bore/bore.json')); R={r['key']:r for r in J['rows']}
S=14; H=470; cx,cy=470,16*S+40   # y=0 at cy; board y from +16 to -12
X=lambda z:cx+z*S; Y=lambda y:cy-y*S
A='#FF7A1F'; B='#6CC3F0'
g=[f'<rect x="{X(-33)}" y="{Y(16)}" width="{66*S}" height="{28*S}" rx="10" fill="#14281D" stroke="#4A5A50" stroke-width="2"/>']
for z in range(-30,31,6): g.append(f'<line x1="{X(z)}" x2="{X(z)}" y1="{Y(16)}" y2="{Y(-12)}" stroke="#F2EEE6" stroke-opacity="{.28 if z==0 else .08}" stroke-width="2"/>')
for y in range(-12,17,6): g.append(f'<line x1="{X(-33)}" x2="{X(33)}" y1="{Y(y)}" y2="{Y(y)}" stroke="#F2EEE6" stroke-opacity="{.28 if y==0 else .08}" stroke-width="2"/>')
L=[]
for z in (-30,-18,-6,6,18,30): L.append((X(z)-40,Y(-12)+6,80,'center','lbl',f'{abs(z)} in'))
for y in (-12,-6,6,12): L.append((X(-33)-70,Y(y)-12,60,'right','lbl',f'{abs(y)} in'))
g.append(f'<circle cx="{cx}" cy="{cy}" r="{4.5*S}" fill="none" stroke="#F2EEE6" stroke-opacity=".35" stroke-width="2" stroke-dasharray="6 8"/>')
L.append((cx+4.5*S*0.7+6,cy+4.5*S*0.7-6,220,'left','lbl','9 in: about a head'))
def pair(r,lab,lx,ly,al='left',w=260):
    a=r['0.685']; b=r['0.693']
    g.append(f'<line x1="{X(a["z"]):.1f}" y1="{Y(a["y"]):.1f}" x2="{X(b["z"]):.1f}" y2="{Y(b["y"]):.1f}" stroke="#F2EEE6" stroke-opacity=".6" stroke-width="2"/>')
    g.append(f'<circle cx="{X(a["z"]):.1f}" cy="{Y(a["y"]):.1f}" r="8" fill="{A}"/>')
    g.append(f'<circle cx="{X(b["z"]):.1f}" cy="{Y(b["y"]):.1f}" r="8" fill="none" stroke="{B}" stroke-width="3.5"/>')
    d=(r['dz']**2+r['dy']**2)**.5
    L.append((lx,ly,w,al,'paper',f'{lab}<br><span class="lbl" style="font-size:18px;font-weight:400;">{d:.1f} in apart</span>'))
a=R['calm']; pair(a,'Calm day',X(0)-250,Y(0)-6,'right',230)
pair(R['wr'],'5 mph from the right',X(R['wr']['0.685']['z'])-20,Y(0)+42,'left',240)
pair(R['wl'],'5 mph from the left',X(R['wl']['0.685']['z'])-210,Y(0)+42,'right',240)
pair(R['wh'],'5 mph headwind',X(0)+18,Y(R['wh']['0.693']['y'])-4,'left',240)
pair(R['wt'],'5 mph tailwind',X(0)-250,Y(R['wt']['0.685']['y'])-20,'right',230)
# ladder
x0=cx+33*S+80; lad=[('Air temp',[('95°F','hot'),('35°F','cold')]),('Elevation',[('Denver','den')]),('Chrono',[('300 fps','v300'),('280 fps','v280')])]
for j,(t,rows) in enumerate(lad):
    xc=x0+j*180
    g.append(f'<line x1="{xc}" x2="{xc}" y1="{Y(16)}" y2="{Y(-12)}" stroke="#F2EEE6" stroke-opacity=".18" stroke-width="2"/>')
    for yy in range(-12,17,3): g.append(f'<line x1="{xc-6}" x2="{xc}" y1="{Y(yy)}" y2="{Y(yy)}" stroke="#F2EEE6" stroke-opacity=".3" stroke-width="2"/>')
    g.append(f'<line x1="{xc-14}" x2="{xc+14}" y1="{cy}" y2="{cy}" stroke="#F2EEE6" stroke-opacity=".5" stroke-width="2"/>')
    L.append((xc-24,Y(16)-44,170,'left','head',t))
    for lab,key in rows:
        r=R[key]; a_,b_=r['0.685'],r['0.693']
        g.append(f'<line x1="{xc}" y1="{Y(a_["y"]):.1f}" x2="{xc}" y2="{Y(b_["y"]):.1f}" stroke="#F2EEE6" stroke-opacity=".6" stroke-width="2"/>')
        g.append(f'<circle cx="{xc}" cy="{Y(a_["y"]):.1f}" r="8" fill="{A}"/><circle cx="{xc}" cy="{Y(b_["y"]):.1f}" r="8" fill="none" stroke="{B}" stroke-width="3.5"/>')
        L.append((xc+18,(Y(a_["y"])+Y(b_["y"]))/2-24,160,'left','paper',f'{lab}<br><span class="lbl" style="font-size:18px;font-weight:400;">{abs(r["dy"]):.1f} in apart</span>'))
sty={'lbl':'class="lbl" style="font-size:19px;','paper':'style="font-size:21px;font-weight:600;color:#F2EEE6;line-height:1.15;','head':'style="font-family:Oswald,Arial,sans-serif;font-size:28px;font-weight:600;color:#F2EEE6;'}
P=lambda x,y,w,al,k,t:f'<p {sty[k]}position:absolute;left:{x:.0f}px;top:{y:.0f}px;width:{w}px;text-align:{al};white-space:nowrap;">{t}</p>'
svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="1680" height="{H}" viewBox="0 0 1680 {H}" style="position:absolute;left:0;top:0;width:1680px;height:{H}px;overflow:visible" aria-label="Where a .685 and a .693 ball, both 3.5 g, land at 150 ft in different conditions">'+''.join(g)+'</svg>'
ttl=f'<p style="position:absolute;left:{X(-33)}px;top:{Y(16)-44}px;font-family:Oswald,Arial,sans-serif;font-size:28px;font-weight:600;">Wind, 5 mph</p>'
key=f'<div style="position:absolute;left:{X(-33)}px;top:{Y(-12)+40}px;display:flex;gap:40px;font-size:22px;align-items:center;"><span><span style="display:inline-block;width:18px;height:18px;border-radius:9px;background:{A};vertical-align:middle;margin-right:10px;"></span><b>.685</b> <span class="lbl">smaller ball</span></span><span><span style="display:inline-block;width:12px;height:12px;border-radius:9px;border:3.5px solid {B};vertical-align:middle;margin-right:10px;"></span><b>.693</b> <span class="lbl">bigger ball, same 3.5 g</span></span><span class="lbl">Every pair: the .693 lands lower, 1.4 to 2.5 in.</span></div>'
c=R['calm']
html=f'''<section id="bore-size" class="dark" data-transition="fade">
<p class="eyebrow">Paint · Size</p>
<h2>Same weight, a bit bigger: .685 vs .693</h2>
<p class="lede" style="width:1600px;margin-top:6px;">Two 3.5 g balls, both shot at 290 fps with the same aim, sighted in for the .685 on a calm day. Here is where each lands on a target 150 ft away.</p>
<div class="fade" style="position:relative;width:1680px;height:{H+80}px;margin-top:60px;--i:1;">{svg}{ttl}{''.join(P(*l) for l in L)}{key}</div>
<p class="foot">Drawn to true scale, 1 inch = 1 inch, seen from the shooter (dots enlarged to see). Our model: 5 ft shooting height, 3.5 ft target, 70°F at sea level unless the row says so; the .693 has 2.3% more frontal area, so 2.3% more drag. On a calm day the .693 arrives at {c["0.693"]["v"]:.0f} fps vs {c["0.685"]["v"]:.0f} fps. Bore fit and spin are not modeled.</p>
<aside>Same weight, 3.5 grams, but one ball is .685 and the other .693. That's 8 thousandths of an inch, about the thickness of two sheets of paper.
Shoot both with the same aim at 150 feet. The bigger ball has a bit more air to push through, so it slows a bit more and drops a bit more: about 2 inches lower on a calm day.
Add a 5 mph crosswind and they land about 30 inches off to the side, the .693 about an inch farther. Headwind, cold air, a slow chrono: the gap grows to about two and a half inches. Thin air in Denver shrinks it to about an inch and a half.
So bore size matters a little. Wind, speed, and air matter a lot more.</aside>
</section>'''
open('/home/user/deck/project/slides/bore-size.html','w').write(html)
