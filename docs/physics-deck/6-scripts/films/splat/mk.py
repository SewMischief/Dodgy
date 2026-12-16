import json,math,random
J=json.load(open('splat.json'))
S=24  # px per inch, both panels
def splat(cx,cy,r,col,seed,op=1.0):
    R=random.Random(seed); n=22; pts=[]
    for i in range(n):
        a=2*math.pi*i/n+R.uniform(-.08,.08); rr=r*R.uniform(.78,1.08)
        if R.random()<.28: rr=r*R.uniform(1.25,1.6)
        pts.append((cx+rr*math.cos(a),cy+rr*math.sin(a)))
    d='M'+' '.join(f'{x:.1f} {y:.1f}' for x,y in pts)+'Z'
    drops=''.join(f'<circle cx="{cx+r*R.uniform(1.5,2.1)*math.cos(t):.1f}" cy="{cy+r*R.uniform(1.5,2.1)*math.sin(t):.1f}" r="{R.uniform(1.5,3.2):.1f}" fill="{col}"/>' for t in [R.uniform(0,6.28) for _ in range(4)])
    return f'<g opacity="{op}"><path d="{d}" fill="{col}" stroke-linejoin="round"/>{drops}</g>'
W,H=1000,500; cx,cy=500,212
X=lambda z:cx+z*S; Y=lambda y:cy-y*S
g=[]; L=[]
# board
g.append(f'<rect x="{X(-20)}" y="{Y(7)}" width="{40*S}" height="{14*S}" rx="10" fill="#14281D" stroke="#4A5A50" stroke-width="2"/>')
for z in range(-18,19,6):
    g.append(f'<line x1="{X(z)}" x2="{X(z)}" y1="{Y(7)}" y2="{Y(-7)}" stroke="#F2EEE6" stroke-opacity="{.28 if z==0 else .1}" stroke-width="2"/>')
for y in (-6,0,6):
    g.append(f'<line x1="{X(-20)}" x2="{X(20)}" y1="{Y(y)}" y2="{Y(y)}" stroke="#F2EEE6" stroke-opacity="{.28 if y==0 else .1}" stroke-width="2"/>')
for z in range(-20,21):  # inch ticks on bottom edge
    h=10 if z%6==0 else 5
    g.append(f'<line x1="{X(z)}" x2="{X(z)}" y1="{Y(-7)}" y2="{Y(-7)-h}" stroke="#F2EEE6" stroke-opacity=".35" stroke-width="2"/>')
for z in range(-18,19,6):
    L.append((X(z)-40,Y(-7)+8,80,'center','lbl',f'{abs(z)} in' if z else '0'))
g.append(f'<circle cx="{cx}" cy="{cy}" r="{4.5*S}" fill="none" stroke="#6CC3F0" stroke-opacity=".7" stroke-width="2" stroke-dasharray="6 8"/>')
L.append((cx+4.5*S*0.72-10,cy-4.5*S*0.72-34,200,'left','cool','9 in: about a head'))
names=[('from right','From the right','left'),('head-right','Front right','left'),('head','Headwind','low'),('head-left','Front left','right'),('from left','From the left','right'),('tail-left','Back left','right'),('tail','Tailwind','high'),('tail-right','Back right','left')]
legend=[]
for i,(k,nm,_) in enumerate(names):
    h=J['wind5'][k]; h2=J['wind2.5'][k]; x,y=X(h['z']),Y(h['y'])
    g.append(f'<line x1="{cx}" y1="{cy}" x2="{x:.1f}" y2="{y:.1f}" stroke="#FF7A1F" stroke-opacity=".35" stroke-width="2" stroke-dasharray="3 6"/>')
    g.append(f'<circle cx="{X(h2["z"]):.1f}" cy="{Y(h2["y"]):.1f}" r="5" fill="none" stroke="#FF7A1F" stroke-opacity=".8" stroke-width="2"/>')
    g.append(splat(x,y,19,'#FF7A1F',i+3,.95))
    bx=x+(30 if h['z']>=0 else -30) if abs(h['z'])>1 else x+34; by=y+(-30 if h['y']>0 else 30) if abs(h['z'])>1 else y
    if k=='head': bx,by=x+36,y+12
    if k=='tail': bx,by=x+36,y-12
    g.append(f'<circle cx="{bx:.1f}" cy="{by:.1f}" r="15" fill="#F2EEE6"/>')
    L.append((bx-15,by-17,30,'center','num',str(i+1)))
    side=f'{abs(h["z"]):.1f} in {"left" if h["z"]<0 else "right"}' if abs(h['z'])>.5 else ''
    up=f'{abs(h["y"]):.1f} in {"high" if h["y"]>0 else "low"}' if abs(h['y'])>.5 else ''
    legend.append((i+1,nm,', '.join(p for p in (side,up) if p)))
g.append(splat(cx,cy,19,'#F2EEE6',1))
L.append((cx-200,cy-15,170,'right','paper','Calm day'))
# ladder panel (same scale, same zero)
lad=[('Speed',[(f'{f} fps',J['fps'][str(f)]['y']) for f in (300,295,285,280)]),('Air temp',[('95°F',J['temp']['95']['y']),('35°F',J['temp']['35']['y'])]),('Elevation',[('Denver, 5,280 ft',J['elev']['5280']['y']),('1,000 ft',J['elev']['1000']['y'])])]
x0=1030; sw=210
lg=[]; LL=[]
for j,(t,rows) in enumerate(lad):
    xc=x0+[0,250,440][j]+28
    lg.append(f'<line x1="{xc}" x2="{xc}" y1="{Y(7)}" y2="{Y(-7)}" stroke="#F2EEE6" stroke-opacity=".18" stroke-width="2"/>')
    for yy in range(-7,8):
        lg.append(f'<line x1="{xc-(8 if yy%3==0 else 4)}" x2="{xc}" y1="{Y(yy)}" y2="{Y(yy)}" stroke="#F2EEE6" stroke-opacity=".3" stroke-width="2"/>')
    lg.append(splat(xc,cy,13,'#F2EEE6',40+j,.5))
    LL.append((xc-28,Y(7)-44,190,'left','head',t))
    for n,(lab,y) in enumerate(rows):
        lg.append(splat(xc,Y(y),13,'#FF7A1F',60+j*5+n,.95))
        LL.append((xc+24,Y(y)-(14 if j==0 else 24),210,'left','paper',f'{lab}{" " if j==0 else "<br>"}<span class="lbl" style="font-size:18px;font-weight:400;">{abs(y):.1f} in {"high" if y>0 else "low"}</span>'))

svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="1680" height="{H}" viewBox="0 0 1680 {H}" style="position:absolute;left:0;top:0;width:1680px;height:{H}px;overflow:visible" aria-label="Where one perfect shot lands at 120 feet when one thing changes">'+''.join(g+lg)+'</svg>'
sty={'lbl':'class="lbl" style="font-size:20px;','cool':'style="font-size:20px;color:#6CC3F0;','num':'style="font-size:19px;font-weight:700;color:#0C1A14;','paper':'style="font-size:21px;font-weight:600;color:#F2EEE6;','head':'style="font-family:Oswald,Arial,sans-serif;font-size:28px;font-weight:600;color:#F2EEE6;'}
def P(x,y,w,al,k,t): 
    st=sty[k]; return f'<p {st}position:absolute;left:{x:.0f}px;top:{y:.0f}px;width:{w}px;text-align:{al};white-space:nowrap;">{t}</p>'
labels=''.join(P(*l) for l in L+LL)
leg='<div style="position:absolute;left:20px;top:{}px;width:1680px;display:grid;grid-template-columns:repeat(4,1fr);gap:6px 24px;">'.format(Y(-7)+46)+''.join(f'<p style="font-size:21px;"><b style="display:inline-block;width:30px;height:30px;border-radius:15px;background:#F2EEE6;color:#0C1A14;text-align:center;line-height:30px;font-size:18px;margin-right:10px;">{n}</b><b>{nm}</b> <span class="lbl" style="display:block;margin-left:40px;font-size:19px;">{d}</span></p>' for n,nm,d in legend)+'</div>'
ttl=f'<p style="position:absolute;left:{X(-20)}px;top:{Y(7)-44}px;font-family:Oswald,Arial,sans-serif;font-size:28px;font-weight:600;">Wind, 5 mph from every side <span class="lbl" style="font-family:Inter,sans-serif;font-size:20px;font-weight:400;">· small ring = 2.5 mph</span></p>'
b=J['base']
html=f'''<section id="splatter" class="dark" data-transition="fade">
<p class="eyebrow">Every shot · same ball, same aim</p>
<h2>A perfect shot still moves</h2>
<p class="lede" style="width:1600px;margin-top:6px;">One 3.5 g .690 ball at 290 fps, aimed dead center at a 5 ft target 120 ft away from a 5 ft shooting height. Change one thing, and here is where it lands.</p>
<div class="fade" style="position:relative;width:1680px;height:{H}px;margin-top:34px;--i:1;">{svg}{ttl}{labels}{leg}</div>
<p class="foot">Drawn to true scale, 1 inch = 1 inch both ways, seen from the shooter. Each splat is one shot from our model with only that one thing changed from a calm 70°F day at sea level ({b["t"]:.2f} s in the air, arrives at {b["v"]:.0f} fps). Splats drawn about 1.6 in across; the ball is 0.69 in.</p>
<aside>Here's what the field does to a perfect shot. Same ball, same marker, same aim, every time: a 3.5 gram .690 at 290, dead center on a 5 foot target 120 feet away.
Wind first. A 5 mph breeze straight across moves it about 18 inches, two heads wide. From a front or back corner, about 12 to 13 inches. A head or tail wind barely moves it sideways, but it drops it about 2 inches, or lifts it 2.
Now the right side, same scale. 10 fps slow on the chrono: 4 inches low. 10 fast: almost 4 high. A cold 35 degree morning: almost 3 inches low. A 95 degree afternoon: an inch and a half high. Denver: 6 inches high.
None of that is the player. The shot was perfect.</aside>
</section>
'''
open('/home/user/deck/project/slides/splatter.html','w').write(html)
print(legend)
