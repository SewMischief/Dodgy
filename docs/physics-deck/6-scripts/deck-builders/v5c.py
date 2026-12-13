# v5 slides, part C: bad-day steps as infographics (race lane + gauges), cause-and-effect icons.
import json,math
from v5a import R,P,PAINT,PDK,COOL,INK,PAPER,MIST,SOFT,TXT,w,ic
GR='#39FF14'; RD='#FF2A2A'
B=json.load(open('/tmp/v3/bad-day-v3.json')); S=B['steps']; RC=R['race']; tg=RC['t_green']
CHIPS=[('scale','Light paint'),('gauge','Slower'),('therm','Cold, dense air'),('wind','10 mph headwind')]
TITLES=['Good paint, perfect day','Step 1: lighter paint','Step 2: slower','Step 3: cold, dense air','Step 4: a 10 mph headwind']
rr=B['twist']['worst']['rho']/B['twist']['best']['rho']
SUB=['The green ball: 4 g, .690 paint at 300 fps. Hot, thin air, 95°F and 1,000 ft up. No wind.',
'Swap in cheap 2.5 g, .680 paint. Same 300 fps, same hot air.','Drop the gun to 270 fps.',
f'Move to a 35°F morning at sea level. Cold air is dense: about {(rr-1)*100:.0f}% more drag than the hot day.','Add a 10 mph wind blowing straight at you. This is now the red ball.']
def lane(n,col):
    W=1664; x=lambda ft:40+ft*(W-120)/150; g=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="170" viewBox="0 0 {W} 170">',
       f'<rect x="{x(0)}" y="70" width="{x(150)-x(0)}" height="30" rx="15" fill="#132A20"/>']
    for f in range(0,151,10): g.append(f'<line x1="{x(f):.1f}" x2="{x(f):.1f}" y1="{104}" y2="{112 if f%50 else 122}" stroke="{SOFT}" stroke-width="3"/>')
    for f in (0,50,100,150): g.append(f'<text x="{x(f):.1f}" y="150" text-anchor="middle" font-family="Inter,Arial" font-size="24" fill="{MIST}">{f} ft</text>')
    g.append(f'<circle cx="{x(150):.1f}" cy="85" r="24" fill="{GR}"/>')
    if n:
        xb=RC['steps'][n]['x_at_green']
        g.append(f'<line x1="{x(xb)+26:.1f}" x2="{x(150)-30:.1f}" y1="40" y2="40" stroke="{col}" stroke-width="3" stroke-dasharray="6 6"/>')
        g.append(f'<text x="{(x(xb)+x(150))/2:.1f}" y="28" text-anchor="middle" font-family="Inter,Arial" font-size="26" font-weight="600" fill="{col}">{150-xb:.0f} ft behind</text>')
        g.append(f'<circle cx="{x(xb):.1f}" cy="85" r="24" fill="{col}"/>')
    g.append('</svg>'); return ''.join(g)
def gauge(vg,vb,col):
    W,H=300,165; cx,cy,r=150,150,128
    p=lambda v:(cx-r*math.cos(math.pi*v/300),cy-r*math.sin(math.pi*v/300))
    g=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
       f'<path d="M{cx-r} {cy} A{r} {r} 0 0 1 {cx+r} {cy}" fill="none" stroke="#132A20" stroke-width="26"/>']
    a=p(80); g.append(f'<path d="M{cx-r} {cy} A{r} {r} 0 0 1 {a[0]:.1f} {a[1]:.1f}" fill="none" stroke="{COOL}" stroke-opacity="0.45" stroke-width="26"/>')
    for v,c,sw in ((vg,GR,6),)+(((vb,col,10),) if vb is not None else ()):
        q=p(v); g.append(f'<line x1="{cx}" y1="{cy}" x2="{q[0]:.1f}" y2="{q[1]:.1f}" stroke="{c}" stroke-width="{sw}" stroke-linecap="round"/>')
    g.append(f'<circle cx="{cx}" cy="{cy}" r="10" fill="{PAPER}"/></svg>'); return ''.join(g)
def battery(eg,eb,col):
    def one(e,c):
        cells=''.join(f'<div style="width:22px;height:56px;border-radius:4px;background:{c if i<round(e/0.25) else "#132A20"};"></div>' for i in range(12))
        return f'<div style="display:flex;gap:4px;padding:6px;border:3px solid {c};border-radius:10px;width:max-content;">{cells}</div>'
    return one(eg,GR)+('' if eb is None else f'<div style="height:14px;"></div>'+one(eb,col))
def reach(xg,xb,col):
    W=440; x=lambda f:f*W/300
    b=f'<div style="position:absolute;left:0;top:44px;width:{x(xb):.0f}px;height:22px;border-radius:11px;background:{col};"></div>' if xb else ''
    return f'''<div style="position:relative;width:{W}px;height:90px;"><div style="position:absolute;left:0;top:8px;width:{W}px;height:22px;border-radius:11px;background:#132A20;"></div>
<div style="position:absolute;left:0;top:8px;width:{x(xg):.0f}px;height:22px;border-radius:11px;background:{GR};"></div>{b}
<p class="lbl" style="position:absolute;left:0;top:72px;">0</p><p class="lbl" style="position:absolute;left:{W-80}px;top:72px;width:80px;text-align:right;">300 ft</p></div>'''
def num(v,u,c,big=64): return f'<span style="font-family:Oswald,Arial,sans-serif;font-size:{big}px;font-weight:600;color:{c};line-height:1;">{v}</span><span style="font-size:26px;color:{c};margin-left:6px;">{u}</span>'
def step(n):
    g=RC['steps'][0]; c=RC['steps'][n]; col=RD if n==4 else PAINT; bad=n>0
    chips=''.join(f'<span style="display:flex;align-items:center;gap:10px;padding:8px 20px;border-radius:999px;font-size:24px;font-weight:600;{"background:"+col+";color:#0C1A14;" if i<n else "border:2px solid #4A5A50;color:#4A5A50;"}">{ic(k,"#0C1A14" if i<n else "#4A5A50",30,5)}{t}</span>' for i,(k,t) in enumerate(CHIPS))
    cap=(f'When green lands at {tg:.2f} s, the {"red" if n==4 else "bad-day"} ball is still {150-c["x_at_green"]:.0f} ft short. It lands at {c["t"]:.2f} s.' if bad else f'Green covers 150 ft in {tg:.2f} s.')
    blk=lambda t,body,sub:f'<div style="width:470px;"><p class="lbl" style="font-size:26px;">{t}</p><div style="margin-top:14px;">{body}</div><div style="margin-top:10px;">{sub}</div></div>'
    sp=blk('Speed at 150 ft',gauge(g['fps'],c['fps'] if bad else None,col),num(f"{g['fps']:.0f}",'fps',GR,48)+('&nbsp;&nbsp;'+num(f"{c['fps']:.0f}",'fps',col,48) if bad else ''))
    en=blk('Energy left at 150 ft',battery(g['ftlb'],c['ftlb'] if bad else None,col),num(f"{g['ftlb']:.1f}",'ft·lb',GR,48)+('&nbsp;&nbsp;'+num(f"{c['ftlb']:.1f}",'ft·lb',col,48) if bad else ''))
    re_=blk('Stays over 80 fps out to',reach(g['x80'],c['x80'] if bad else None,col),num(f"{g['x80']:.0f}",'ft',GR,48)+('&nbsp;&nbsp;'+num(f"{c['x80']:.0f}",'ft',col,48) if bad else ''))
    id=f'bad-{n}'
    w(id,f'''<section id="{id}" class="dark" data-transition="fade" style="padding-top:96px;">
<p class="eyebrow">Bad paint, bad day{'' if n==0 else f' · {n} of 4'}</p>
<h2>{TITLES[n]}</h2>
<p class="lede" style="width:1600px;margin-top:12px;">{SUB[n]}</p>
<div style="display:flex;gap:14px;margin-top:24px;">{chips}</div>
<div class="fade" style="margin-top:12px;--i:1;">{lane(n,col)}<p style="font-size:28px;font-weight:600;margin-top:4px;color:{col if bad else GR};">{cap}</p></div>
<div class="rise" style="display:flex;gap:80px;margin-top:20px;--i:2;">{sp}{en}{re_}</div>
<p class="foot">Aimed shots from a 5 ft shooting height to a 3.5 ft target 150 ft away, dry air, no spread. Blue band: under 80 fps. Each block: a quarter ft·lb. <span style="color:{GR};">Green: good paint, perfect day.</span>{f' <span style="color:{col};">{"Red: bad paint, bad day." if n==4 else "Orange: the bad day so far."}</span>' if bad else ''}</p>
</section>''')
def final():
    g=RC['steps'][0]; c=RC['steps'][4]; f=S[4]['d']['150']; gf=S[0]['d']['150']
    W=1664; x=lambda ft:40+ft*(W-120)/150
    sv=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="110" viewBox="0 0 {W} 110">']
    # race lane: where red is when green lands
    sv.append(f'<rect x="{x(0)}" y="40" width="{x(150)-x(0)}" height="26" rx="13" fill="#132A20"/><circle cx="{x(150):.1f}" cy="53" r="22" fill="{GR}"/><circle cx="{x(c["x_at_green"]):.1f}" cy="53" r="22" fill="{RD}"/>')
    sv.append(f'<text x="{x(c["x_at_green"])-34:.1f}" y="60" text-anchor="end" font-family="Inter,Arial" font-size="26" font-weight="600" fill="{RD}">red at {tg:.2f} s</text>')
    for f_ in (0,50,100,150): sv.append(f'<text x="{x(f_):.1f}" y="100" text-anchor="middle" font-family="Inter,Arial" font-size="22" fill="{MIST}">{f_} ft</text>')
    sv.append('</svg>')
    w('bad-final',f'''<section id="bad-final" class="dark" data-transition="fade" style="padding-top:96px;">
<p class="eyebrow">Bad paint, bad day · All of it</p>
<h2>Same gun. Same aim. A different sport.</h2>
<div class="fade" style="margin-top:32px;--i:1;">{''.join(sv)}</div>
<div class="rise" style="display:flex;gap:80px;margin-top:40px;--i:2;">
<div style="width:300px;"><p class="lbl" style="font-size:26px;">Time to 150 ft</p><p style="margin-top:10px;">{num(f"{gf['t']:.2f}",'s',GR)}</p><p style="margin-top:6px;">{num(f"{f['t']:.2f}",'s',RD,96)}</p></div>
<div style="width:300px;"><p class="lbl" style="font-size:26px;">Arrives at</p><p style="margin-top:10px;">{num(f"{gf['fps']:.0f}",'fps',GR)}</p><p style="margin-top:6px;">{num(f"{f['fps']:.0f}",'fps',RD,96)}</p></div>
<div style="width:300px;"><p class="lbl" style="font-size:26px;">Energy left</p><p style="margin-top:10px;">{num(f"{gf['ftlb']:.1f}",'ft·lb',GR)}</p><p style="margin-top:6px;">{num(f"{f['ftlb']:.1f}",'ft·lb',RD,96)}</p></div>
<div style="width:520px;"><p class="lbl" style="font-size:26px;">Turn the 10 mph wind sideways</p><p style="font-size:30px;margin-top:14px;line-height:1.5;"><span style="color:{GR};font-weight:600;">Green drifts {gf['cross10_in']/12:.1f} ft.</span><br><span style="color:{RD};font-weight:600;">Red drifts {f['cross10_in']/12:.1f} ft.</span><br><span class="lbl">A player is about 1.5 ft wide.</span></p></div>
</div>
<p class="lede" style="width:1600px;margin-top:40px;">The red shot takes {f['t']/gf['t']:.1f}× as long, hits with {gf['ftlb']/f['ftlb']:.0f}× less energy, and is under 80 fps past {S[4]['x80']:.0f} ft.</p>
<p class="foot"><span style="color:{GR};">Green: 4 g .690 at 300 fps, 95°F at 1,000 ft, no wind.</span> <span style="color:{RD};">Red: 2.5 g .680 at 270 fps, 35°F at sea level, 10 mph headwind.</span> 150 ft, aimed shots, dry air, no spread.</p>
</section>''')
if __name__=='__main__':
    for n in range(5): step(n)
    final()
