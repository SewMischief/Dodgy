# v4 slides: high-lob, lead-runner, chrono-swing, weather, balls-air. Data: /tmp/v4/extras4.json (shot-math/extras4.py)
import json,math,sys
sys.path.insert(0,'/mnt/project-files/physics-deck/source/shot-math')
from model3 import kball,aim,fly
P='/home/user/deck/project/slides/'; X=json.load(open('/tmp/v4/extras4.json'))
OR='#FF7A1F'; CO='#6CC3F0'; TXT='#14231B'; SOFT='#4A5A50'; MIST='#B7C8BE'
def w(id,h): open(P+id+'.html','w').write(h.strip()+'\n')
def at_t(pts,T):
    for a,b in zip(pts,pts[1:]):
        if a[2]<=T<=b[2]: f=(T-a[2])/(b[2]-a[2] or 1); return a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])
# ---- high-lob (true scale)
L=X['lobs']; S=2.75; W=int(300*S)+20; H=int(220*S)+10
ax=lambda x:10+x*S; ay=lambda y:H-6-y*S
cols=['#F2B07A','#EE9A55','#EA8638','#E2721F','#C95614','#A8430A','#7A2F06']
g=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" style="width:{W}px;height:{H}px;overflow:visible" aria-label="Seven shots at 290 fps drawn to true scale: tilted 0, 15, 30, 45, 60, 75, and 89 degrees. Dots mark each second in the air.">']
for yy in range(0,221,50): g.append(f'<line x1="{ax(0)}" x2="{ax(300)}" y1="{ay(yy):.1f}" y2="{ay(yy):.1f}" stroke="{SOFT}" stroke-opacity="{0.5 if yy==0 else 0.15}" stroke-width="2"/>')
for i,l in enumerate(L):
    p=l['pts']; g.append('<path d="M'+' L'.join(f'{ax(x):.1f} {ay(y):.1f}' for x,y,t in p)+f'" fill="none" stroke="{cols[i]}" stroke-width="5" stroke-linecap="round"/>')
    for T in range(1,int(l['hang'])+1):
        q=at_t(p,T)
        if q: g.append(f'<circle cx="{ax(q[0]):.1f}" cy="{ay(q[1]):.1f}" r="6" fill="{TXT}"/>')
    g.append(f'<circle cx="{ax(l["land_x"]):.1f}" cy="{ay(0):.1f}" r="9" fill="{cols[i]}" stroke="#F2EEE6" stroke-width="3"/>')
g.append('</svg>')
xl=''.join(f'<p class="lbl" style="position:absolute;left:{ax(x)-50:.0f}px;top:{H+8}px;width:100px;text-align:center;">{x} ft</p>' for x in (0,100,200,300))
yl=''.join(f'<p class="lbl" style="position:absolute;left:{ax(0)+8:.0f}px;top:{ay(y)-34:.0f}px;">{y} ft up</p>' for y in (100,200))
rows=''.join(f'<tr><td><span style="display:inline-block;width:20px;height:20px;border-radius:10px;background:{cols[i]};margin-right:12px;vertical-align:-2px;"></span><b>{l["a"]:.0f}°</b></td><td>{l["peak"]:.0f} ft</td><td>{l["land_x"]:.0f} ft</td><td>{l["hang"]:.1f} s</td><td>{l["fall_deg"]:.0f}°</td></tr>' for i,l in enumerate(L))
w('high-lob',f'''<section id="high-lob" data-transition="fade" style="padding:110px 128px 150px;">
<p class="eyebrow">Gravity</p>
<h2>But a high lob does come down steep</h2>
<div style="display:flex;gap:64px;margin-top:28px;">
<div class="fade" style="position:relative;width:{W}px;height:{H+40}px;--i:1;"><div style="position:absolute;left:0;top:0;">{"".join(g)}</div>{xl}{yl}</div>
<div class="rise" style="width:720px;--i:2;">
<table style="width:720px;font-size:30px;color:{TXT};"><tr><th style="text-align:left;">Tilt</th><th>Peak</th><th>Lands</th><th>In the air</th><th>Falls at</th></tr>{rows}</table>
<p class="lede" style="margin-top:28px;width:720px;">Tilt to 30° and the ball comes down at 67°, steep enough to drop behind cover, but 282 ft away after more than 4 seconds.</p>
</div></div>
<p class="foot">Drawn to true scale. 3 g at 290 fps from a 5 ft shooting height, no wind. Dots mark each second. The last shot is tilted {X["land6_deg"]:.1f}°, nearly straight up, and lands 6 ft away.</p>
</section>''')
# ---- lead-runner
LD=X['lead']; MX=30; BW=1180; rows=''
for i,r in enumerate(LD):
    rows+=f'''<div class="rise" style="display:flex;align-items:center;gap:32px;--i:{i+1};"><p style="width:150px;font-family:Oswald,Arial,sans-serif;font-size:48px;font-weight:600;text-align:right;">{r["d"]} ft</p>
<div style="width:{r["lead_ft_30fps"]/MX*BW:.0f}px;height:44px;background:{OR};border-radius:0 22px 22px 0;"></div>
<p style="font-size:32px;"><b>{r["lead_ft_30fps"]:.0f} ft</b> <span class="lbl">in {r["t"]:.2f} s</span></p></div>'''
w('lead-runner',f'''<section id="lead-runner" class="dark" data-transition="fade">
<p class="eyebrow">Moving targets</p>
<h2>Lead the runner, a lot</h2>
<p class="lede" style="width:1500px;margin-top:12px;">How far a sprinting player (30 ft/s, top speed) moves while your ball is in the air.</p>
<div style="display:flex;flex-direction:column;gap:26px;margin-top:56px;">{rows}</div>
<p class="foot">3 g at 290 fps, aimed shots from a 5 ft shooting height, runner crossing at full speed. A jogging player (15 ft/s) moves half as far. Runner speed from our runner model (40 yd in 5.0 s).</p>
</section>''')
# ---- chrono-swing
SW=X['swing']; SC=28; cy=300; xs={d:150+i*330 for i,d in enumerate((50,75,100,125,150))}
g=[f'<svg xmlns="http://www.w3.org/2000/svg" width="1664" height="660" viewBox="0 0 1664 660" style="width:1664px;height:660px" aria-label="Where a shot aimed for 290 fps lands if the gun fires 5 or 10 fps faster or slower. At 150 ft: 5 fps is about 4 inches, 10 fps about 8 to 9 inches.">']
g.append(f'<line x1="40" x2="1640" y1="{cy}" y2="{cy}" stroke="{MIST}" stroke-opacity="0.4" stroke-width="2" stroke-dasharray="6 10"/>')
lab=''
for r in SW:
    x=xs[r['d']]; g.append(f'<line x1="{x}" x2="{x}" y1="{cy-r["+10"]*SC:.1f}" y2="{cy-r["-10"]*SC:.1f}" stroke="{MIST}" stroke-opacity="0.35" stroke-width="4"/>')
    for k,c,rad in (('+10',CO,14),('+5',CO,10),('-5',OR,10),('-10',OR,14)):
        g.append(f'<circle cx="{x}" cy="{cy-r[k]*SC:.1f}" r="{rad}" fill="{c}" fill-opacity="{1 if rad==14 else 0.6}"/>')
    g.append(f'<circle cx="{x}" cy="{cy}" r="8" fill="#F2EEE6"/>')
    lab+=f'<p style="position:absolute;left:{x-100}px;top:610px;width:200px;text-align:center;font-family:Oswald,Arial,sans-serif;font-size:40px;font-weight:600;">{r["d"]} ft</p>'
    lab+=f'<p style="position:absolute;left:{x+20}px;top:{cy-r["+10"]*SC-20:.0f}px;font-size:24px;font-weight:600;color:{CO};white-space:nowrap;">+{r["+10"]:.1f} in</p><p style="position:absolute;left:{x+20}px;top:{cy-r["-10"]*SC-14:.0f}px;font-size:24px;font-weight:600;color:{OR};white-space:nowrap;">{r["-10"]:.1f} in</p>'
g.append('</svg>')
w('chrono-swing',f'''<section id="chrono-swing" class="dark" data-transition="fade" style="padding:110px 128px 150px;">
<p class="eyebrow">Your gun</p>
<h2>A chrono swing moves the hit up and down</h2>
<div class="fade" style="position:relative;width:1664px;height:660px;margin-top:20px;--i:1;"><div style="position:absolute;left:0;top:0;">{"".join(g)}</div>{lab}</div>
<p class="foot">Aimed for 290 fps, fired at <span class="cool">295 and 300</span> (high) or <span class="paint">285 and 280</span> (low). Big dots ±10 fps, small dots ±5 fps. 3 g ball, 3.5 ft target. Drawn larger than life.</p>
</section>''')
# ---- weather
WT=X['weather']
def place(e): return 'sea level' if e==0 else f'{e:,} ft'
def hit(o): return 'same' if abs(o)<0.5 else f"{abs(o):.0f} in {'high' if o>0 else 'low'}"
def hcol(o): return '#B84A08' if o<-0.5 else ('#2E86C1' if o>0.5 else TXT)
tr=''.join(f'<tr><td style="padding:8px 12px;"><b>{r["name"]}</b><br><span class="lbl">{r["TF"]}°F, {place(r["elev"])}</span></td><td>{r["drag_vs_mild"]*100:+.0f}%</td><td>{r["t150"]:.2f} s</td><td>{r["fps150"]:.0f} fps</td><td style="color:{hcol(r["off_in_mild_aim"])};font-weight:600;">{hit(r["off_in_mild_aim"])}</td><td>{r["x80"]:.0f} ft</td></tr>' for r in WT)
w('weather',f'''<section id="weather" data-transition="fade">
<p class="eyebrow">Air</p>
<h2>Cold, hot, and high fields</h2>
<table class="rise" style="width:1664px;margin-top:32px;font-size:30px;color:{TXT};--i:1;">
<tr><th style="width:24%;">Field</th><th>Drag</th><th>Time to 150 ft</th><th>Arrives at</th><th>With mild-day aim</th><th>Under 80 fps from</th></tr>{tr}</table>
<p class="lede rise" style="width:1500px;margin-top:20px;--i:2;">Thin mountain air is the big one: a hot day at 5,000 ft has a fifth less drag, and a 150 ft shot aimed like at home lands almost 2 ft high.</p>
<p class="foot">3 g .685 at 290 fps, aimed shots to a 3.5 ft target. Dry air, standard pressure for the elevation; humid air is under 1% lighter. “With mild-day aim” = the tilt that hits at 70°F, sea level.</p>
</section>''')
# ---- balls-air: a 150 ft lane with balls spaced by time
k3=kball(3.0,0.685); a=aim(290,k3,150.0)
def xt(T):  # downrange distance after T seconds on the aimed 150 ft shot
    lo,hi=0.0,150.0
    for _ in range(30):
        m=(lo+hi)/2
        if fly(290,k3,a,m)['t']<T: lo=m
        else: hi=m
    return (lo+hi)/2
T150=[r for r in X['lead'] if r['d']==150][0]['t']
lanes=''
for j,b in enumerate((10,15)):
    n=int(T150*b)+1; pos=[xt(i/b) for i in range(n) if i/b<=T150]
    dots=''.join(f'<circle cx="{40+x/150*1560:.1f}" cy="40" r="13" fill="{OR}"/>' for x in pos)
    lanes+=f'''<div class="rise" style="margin-top:{36 if j else 48}px;--i:{j+1};"><p style="font-size:30px;font-weight:600;">{b} balls per second: <span class="paint">{len(pos)} in the air at this instant</span></p>
<svg xmlns="http://www.w3.org/2000/svg" width="1640" height="80" viewBox="0 0 1640 80" style="width:1640px;height:80px" aria-label="{len(pos)} balls spread along a 150 ft shot, bunching up toward the target"><line x1="40" x2="1600" y1="40" y2="40" stroke="{SOFT}" stroke-width="3"/>{dots}<rect x="1594" y="6" width="12" height="68" rx="6" fill="#F2EEE6"/></svg></div>'''
A=X['air']; tab=' · '.join(f'{d} ft: {", ".join(f"{x["balls"]:.0f}" for x in A if x["d"]==d)}' for d in (50,100,150))
w('balls-air',f'''<section id="balls-air" class="dark" data-transition="fade">
<p class="eyebrow">Volume of fire</p>
<h2>A wall of paint you can’t see</h2>
<p class="lede" style="width:1500px;margin-top:12px;">A ball takes {T150:.2f} s to cross 150 ft, so a steady stream stacks up in the air. The balls bunch up near the end as they slow down.</p>
{lanes}
<p class="lbl" style="margin-top:28px;font-size:28px;">On average (flight time × rate) at 10, 12.5, and 15 balls per second: {tab}.</p>
<p class="foot">3 g at 290 fps, aimed at a 3.5 ft target 150 ft away. Dots are where each ball is at one instant. Steady stream, no ramping.</p>
</section>''')
print('v4 slides ok')
