# v5 slides, part A (Goldy's full review, Dec 12 2:18-2:22 PM PT): cover at 300 fps, flight time with true-scale arcs,
# "same 50 ft, twice the time" infographic, arcs with a level shot, methods and cheat-sheet infographics.
import json,math,csv
R=json.load(open('/tmp/v5/data5.json'))
P='/home/user/deck/project/slides/'
PAINT='#FF7A1F'; PDK='#B84A08'; COOL='#6CC3F0'; INK='#0C1A14'; PAPER='#F2EEE6'; MIST='#B7C8BE'; SOFT='#4A5A50'; TXT='#14231B'
def w(id,html): open(P+id+'.html','w').write(html.strip()+'\n')
def smooth(pts):
    s=f'M{pts[0][0]:.1f} {pts[0][1]:.1f}'
    for i in range(len(pts)-1):
        p0=pts[max(i-1,0)];p1=pts[i];p2=pts[i+1];p3=pts[min(i+2,len(pts)-1)]
        c1=(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6); c2=(p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6)
        s+=f' C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}'
    return s
def thin(pts,n=40):
    st=max(1,len(pts)//n); return pts[::st]+([pts[-1]] if (len(pts)-1)%st else [])
# ---------- icons (stroke style, 64 box) ----------
def ic(kind,c=PAINT,s=64,sw=4):
    g={'watch':f'<circle cx="32" cy="36" r="22"/><line x1="32" y1="36" x2="32" y2="22"/><line x1="26" y1="6" x2="38" y2="6"/><line x1="32" y1="6" x2="32" y2="14"/>',
       'gauge':f'<path d="M8 44 A24 24 0 0 1 56 44"/><line x1="32" y1="44" x2="46" y2="26"/><circle cx="32" cy="44" r="3"/>',
       'tilt':f'<line x1="6" y1="50" x2="58" y2="50"/><line x1="6" y1="50" x2="54" y2="22"/><path d="M38 50 A32 32 0 0 0 35 37"/>',
       'wind':f'<path d="M6 24 H40 A8 8 0 1 0 32 16"/><path d="M6 36 H50 A8 8 0 1 1 42 44"/><path d="M6 48 H28"/>',
       'bolt':f'<path d="M36 6 L14 36 H30 L26 58 L50 26 H34 Z"/>',
       'tip':f'<rect x="4" y="26" width="34" height="12" rx="6"/><line x1="38" y1="32" x2="60" y2="20"/><line x1="38" y1="32" x2="60" y2="32" stroke-dasharray="4 4"/>',
       'therm':f'<path d="M26 40 V12 A6 6 0 0 1 38 12 V40 A11 11 0 1 1 26 40 Z"/><line x1="32" y1="22" x2="32" y2="46"/>',
       'mount':f'<path d="M4 54 L24 18 L36 38 L44 28 L60 54 Z"/>',
       'drop':f'<path d="M32 6 C20 24 14 32 14 40 A18 18 0 0 0 50 40 C50 32 44 24 32 6 Z"/>',
       'drag':f'<circle cx="40" cy="32" r="12"/><line x1="6" y1="22" x2="22" y2="22"/><line x1="2" y1="32" x2="22" y2="32"/><line x1="6" y1="42" x2="22" y2="42"/>',
       'scale':f'<line x1="32" y1="10" x2="32" y2="54"/><line x1="10" y1="18" x2="54" y2="18"/><path d="M10 18 L4 34 H16 Z"/><path d="M54 18 L48 34 H60 Z"/><line x1="20" y1="54" x2="44" y2="54"/>',
       'ball':f'<circle cx="32" cy="32" r="22"/><path d="M14 26 Q32 34 50 26"/>',
       'gun':f'<rect x="6" y="22" width="40" height="12" rx="4"/><line x1="46" y1="28" x2="60" y2="28"/><path d="M18 34 L14 52 H24 L28 34"/>',
       'check':f'<circle cx="32" cy="32" r="24"/><path d="M20 33 L29 42 L45 24"/>',
       'target':f'<circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="12"/><circle cx="32" cy="32" r="2"/>',
       'run':f'<circle cx="38" cy="10" r="6"/><path d="M34 18 L26 36 L36 44 L34 58"/><path d="M26 36 L14 52"/><path d="M30 24 L44 30 L52 24"/><path d="M30 24 L18 28"/>'}[kind]
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{s}" height="{s}" viewBox="0 0 64 64" fill="none" stroke="{c}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{g}</svg>'
if __name__=='__main__':
    # ---------- cover: ideal day, 300 fps ----------
    c=R['cover']; a=[(x,h,t) for x,h,t in c['pts']]
    X=lambda ft:140+ft*(1640/150); Y=lambda h:560-(h-3.5)*95
    def at_time(T):
        for i in range(len(a)-1):
            if a[i][2]<=T<=a[i+1][2]:
                f=(T-a[i][2])/(a[i+1][2]-a[i][2]); return a[i][0]+f*(a[i+1][0]-a[i][0]),a[i][1]+f*(a[i+1][1]-a[i][1])
    pts=[(X(x),Y(h)) for x,h,t in thin(a,60)]
    ticks=[0.1*i for i in range(1,10) if 0.1*i<c['t']]
    svg=[f'<svg style="width:1920px;height:1080px;" xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080" aria-label="The path of a 3 gram paintball fired at 300 feet per second to a target 150 feet away, with a dot every tenth of a second; the dots bunch together as the ball slows">',
         f'<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{PAINT}" stop-opacity="0.05"/><stop offset="1" stop-color="{PAINT}" stop-opacity="0.9"/></linearGradient><radialGradient id="b" cx="0.35" cy="0.35" r="0.7"><stop offset="0" stop-color="#FFC38A"/><stop offset="0.6" stop-color="{PAINT}"/><stop offset="1" stop-color="{PDK}"/></radialGradient></defs>',
         f'<line x1="140" y1="{Y(3.5)+0.5:.1f}" x2="1780" y2="{Y(3.5)+0.5:.1f}" stroke="{MIST}" stroke-opacity="0.18" stroke-width="2" stroke-dasharray="4 10"/>',
         f'<path d="{smooth(pts)}" fill="none" stroke="url(#g)" stroke-width="5" stroke-linecap="round"/>']
    for T in ticks:
        x,h=at_time(T); svg.append(f'<circle cx="{X(x):.1f}" cy="{Y(h):.1f}" r="9" fill="{PAPER}" fill-opacity="0.9"/>')
    svg.append(f'<circle cx="{X(150):.1f}" cy="{Y(3.5):.1f}" r="22" fill="url(#b)"/><circle cx="{X(0):.1f}" cy="{Y(5):.1f}" r="7" fill="{MIST}"/></svg>')
    t1=at_time(0.1); tl=at_time(ticks[-1])
    w('cover',f'''<section id="cover" class="dark" data-transition="fade">
<div style="position:absolute;left:0;top:0;width:1920px;height:1080px;" class="fade">{''.join(svg)}</div>
<p class="lbl fade" style="position:absolute;left:{X(t1[0])-60:.0f}px;top:{Y(t1[1])+26:.0f}px;width:140px;text-align:center;--i:3;">0.1 s</p>
<p class="lbl fade" style="position:absolute;left:{X(tl[0])-150:.0f}px;top:{Y(tl[1])+6:.0f}px;width:120px;text-align:right;--i:4;">{ticks[-1]:.1f} s</p>
<p class="lbl fade" style="position:absolute;left:1700px;top:600px;width:160px;text-align:center;--i:4;">150 ft</p>
<div style="position:absolute;left:128px;bottom:128px;width:1664px;">
<p class="eyebrow rise" style="--i:1;">The physics of a paintball</p>
<h1 class="rise" style="font-size:136px;margin-top:16px;--i:2;">{c['t']:.2f} seconds, 150 feet</h1>
<p class="lede rise" style="width:1300px;--i:3;">One ball on an ideal day: fired at 300 feet per second, no wind. Each dot marks a tenth of a second, and watch how they bunch up.</p>
</div>
</section>''')
    # ---------- flight time: three legs of one shot, true scale ----------
    s=R['seg']; T=s['t']; t50,t100,t150=T['50'],T['100'],T['150']
    pts=[(x,h,t) for x,h,t in s['pts']]
    SX=1664/150; FX=lambda x:x*SX; EXG=1.0; FY=lambda h:330-h*SX*EXG   # 1:1 scale, ground at y=330
    def tat(Tq):
        for i in range(len(pts)-1):
            if pts[i][2]<=Tq<=pts[i+1][2]:
                f=(Tq-pts[i][2])/(pts[i+1][2]-pts[i][2]); return pts[i][0]+f*(pts[i+1][0]-pts[i][0]),pts[i][1]+f*(pts[i+1][1]-pts[i][1])
    def leg(x0,x1): return [(FX(x),FY(h)) for x,h,t in pts if x0<=x<=x1]
    legs=[(0,50,PAINT,t50),(50,100,'#E2661A',t100-t50),(100,150,PDK,t150-t100)]
    g=[f'<svg style="width:1664px;height:380px;" xmlns="http://www.w3.org/2000/svg" width="1664" height="380" viewBox="0 0 1664 380" aria-label="One shot drawn to true scale, split into three 50 foot legs: {t50:.2f}, {t100-t50:.2f}, and {t150-t100:.2f} seconds">',
       f'<line x1="0" x2="1664" y1="330" y2="330" stroke="{SOFT}" stroke-opacity="0.6" stroke-width="2"/>']
    for x in range(0,151,10): g.append(f'<line x1="{FX(x):.1f}" x2="{FX(x):.1f}" y1="330" y2="{336 if x%50 else 344}" stroke="{SOFT}" stroke-opacity="0.6" stroke-width="2"/>')
    for x0,x1,col,dt in legs:
        p=leg(x0,x1); g.append(f'<path d="{smooth(thin(p,30))}" fill="none" stroke="{col}" stroke-width="14" stroke-linecap="butt"/>')
    for q in range(1,10):
        xx,hh=tat(q/10); g.append(f'<circle cx="{FX(xx):.1f}" cy="{FY(hh):.1f}" r="7" fill="{PAPER}" stroke="{TXT}" stroke-width="3"/>')
    g.append(f'<rect x="{FX(150)-6:.1f}" y="{FY(3.5):.1f}" width="12" height="{3.5*SX:.1f}" fill="{SOFT}" fill-opacity="0.5"/>')
    g.append(f'<rect x="0" y="{FY(5):.1f}" width="10" height="{5*SX:.1f}" fill="{SOFT}" fill-opacity="0.5"/>')
    g.append('</svg>')
    lab=''.join(f'''<div class="rise" style="position:absolute;left:{FX(x0)+12:.0f}px;top:440px;width:{FX(x1-x0)-24:.0f}px;--i:{2+i};">
<p style="font-family:Oswald,Arial,sans-serif;font-size:96px;font-weight:600;line-height:1;color:{col};">{dt:.2f} s</p>
<p style="margin-top:8px;font-size:30px;font-weight:600;">{['First','Middle','Last'][i]} 50 ft</p><p class="lbl">{x0} to {x1} ft</p></div>''' for i,(x0,x1,col,dt) in enumerate(legs))
    w('flight-time',f'''<section id="flight-time" data-transition="fade">
<p class="eyebrow">Time</p>
<h2>Same 50 feet, more and more time</h2>
<div class="stage fade" style="--i:1;margin-top:24px;">
<p class="lbl" style="position:absolute;left:0;top:70px;width:1200px;">One shot, drawn to true scale. Each white dot is a tenth of a second.</p>
<div style="position:absolute;left:0;top:20px;width:1664px;height:380px;">{''.join(g)}</div>
<p class="lbl" style="position:absolute;left:0;top:370px;width:200px;">0 ft</p>
<p class="lbl" style="position:absolute;left:1464px;top:370px;width:200px;text-align:right;">150 ft</p>
{lab}
</div>
<p class="foot">One aimed shot, drawn to true scale (height and distance the same): 3 g .685 ball at 290 fps from a 5 ft shooting height to a 3.5 ft target 150 ft away, 70°F at sea level. Total {t150:.2f} s.</p>
</section>''')
    # ---------- infographic: same 50 ft, twice the time ----------
    def clock(dt,col,big=220):
        f=dt/0.5; a=2*math.pi*f; r=big/2-14; cx=cy=big/2
        x=cx+r*math.sin(a); y=cy-r*math.cos(a)
        return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{big}" height="{big}" viewBox="0 0 {big} {big}"><circle cx="{cx}" cy="{cy}" r="{r}" fill="#E4DED2"/>
<path d="M{cx} {cy} L{cx} {cy-r} A{r} {r} 0 {1 if f>0.5 else 0} 1 {x:.1f} {y:.1f} Z" fill="{col}"/>
{''.join(f'<line x1="{cx+(r-2)*math.sin(i*math.pi/5):.1f}" y1="{cy-(r-2)*math.cos(i*math.pi/5):.1f}" x2="{cx+(r+8)*math.sin(i*math.pi/5):.1f}" y2="{cy-(r+8)*math.cos(i*math.pi/5):.1f}" stroke="{SOFT}" stroke-width="3"/>' for i in range(10))}
<circle cx="{cx}" cy="{cy}" r="8" fill="{TXT}"/></svg>'''
    cards=''.join(f'''<div class="rise" style="width:420px;display:flex;flex-direction:column;align-items:center;--i:{1+i};">
{clock(dt,col)}
<p style="font-family:Oswald,Arial,sans-serif;font-size:84px;font-weight:600;line-height:1;margin-top:24px;color:{col};">{dt:.2f} s</p>
<p style="font-size:30px;font-weight:600;margin-top:8px;">{nm} 50 ft</p>
<p class="lbl">{x0} to {x1} ft · averages {50/dt:.0f} fps</p></div>''' for i,(x0,x1,col,dt),nm in zip(range(3),legs,['First','Middle','Last']))
    ratio=(t150-t100)/t50
    w('flight-time-2',f'''<section id="flight-time-2" data-transition="fade">
<p class="eyebrow">Time</p>
<h2>The last 50 feet take {ratio:.1f}× as long as the first</h2>
<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-top:64px;width:1500px;">{cards}</div>
<p class="lede" style="width:1500px;margin-top:48px;">Every leg is the same 50 feet. The ball just keeps slowing down, so the far end of the field eats almost half the clock: {t150-t100:.2f} of {t150:.2f} seconds.</p>
<p class="foot">Each dial is a half second. Same shot as the slide before: 3 g at 290 fps to a 3.5 ft target 150 ft away, 70°F at sea level.</p>
</section>''')
    # ---------- arcs + level shot ----------
    R3='/mnt/project-files/physics-deck/review-package-v3/1-shot-data'
    arcs=list(csv.DictReader(open(f'{R3}/2-shot-arcs.csv'))); nums=list(csv.DictReader(open(f'{R3}/1-shot-numbers.csv')))
    def arc(d): return [(float(r['at_ft']),float(r['height_ft'])) for r in arcs if r['target_ft']==str(d) and float(r['ball_g'])==3.0 and r['muzzle_fps']=='290']
    def num(d): return [r for r in nums if r['target_ft']==str(d) and float(r['ball_g'])==3.0 and r['muzzle_fps']=='290'][0]
    D=[50,75,100,125,150]; AW,AH=1664,540; EX=6
    ax=lambda ft:30+ft*((AW-60)/150); ay=lambda h:AH-40-h*EX*((AW-60)/150)
    gg=[f'<svg style="width:1664px;height:540px;" xmlns="http://www.w3.org/2000/svg" width="{AW}" height="{AH}" viewBox="0 0 {AW} {AH}" aria-label="Side view of five aimed shots from a shooting height of 5 feet to targets 3.5 feet up at 50 to 150 feet, plus a level shot that hits the ground at {R["level"]["land"]:.0f} feet; height is stretched 6 times">',
        f'<line x1="0" x2="{AW}" y1="{ay(0):.1f}" y2="{ay(0):.1f}" stroke="{SOFT}" stroke-opacity="0.5" stroke-width="2"/>',
        f'<line x1="{ax(0):.1f}" x2="{ax(150):.1f}" y1="{ay(5):.1f}" y2="{ay(5):.1f}" stroke="{SOFT}" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="6 10"/>']
    cols=['#E89A5E','#EE8A40','#F47B28',PAINT,'#D9560B']; aims={}
    lv=[(ax(x),ay(h)) for x,h in thin(R['level']['pts'],50)]
    gg.append(f'<path d="{smooth(lv)}" fill="none" stroke="{COOL}" stroke-width="5" stroke-dasharray="14 10" stroke-linecap="round"/>')
    gg.append(f'<circle cx="{ax(R["level"]["land"]):.1f}" cy="{ay(0):.1f}" r="10" fill="{COOL}"/>')
    for i,d in enumerate(D):
        p=[(ax(x),ay(h)) for x,h in arc(d)]
        if d%10: p.append((ax(d),ay(3.5)))
        gg.append(f'<path d="{smooth(p)}" fill="none" stroke="{cols[i]}" stroke-width="{3+i}" stroke-linecap="round"/>')
        gg.append(f'<line x1="{ax(d):.1f}" x2="{ax(d):.1f}" y1="{ay(0):.1f}" y2="{ay(3.5):.1f}" stroke="{SOFT}" stroke-opacity="0.45" stroke-width="4" stroke-linecap="round"/>')
        gg.append(f'<circle cx="{ax(d):.1f}" cy="{ay(3.5):.1f}" r="9" fill="{PAINT}" stroke="{PAPER}" stroke-width="3"/>')
        aims[d]=(float(num(d)['aim_up_deg']),ax(d),max(h for x,h in arc(d)))
    gg.append(f'<rect x="{ax(0)-8:.1f}" y="{ay(5)-6:.1f}" width="40" height="12" rx="6" fill="{TXT}"/></svg>')
    dl=''.join(f'<p style="position:absolute;left:{x-90:.0f}px;top:{ay(0)+14:.0f}px;width:180px;text-align:center;font-family:Oswald,Arial,sans-serif;font-size:44px;font-weight:600;line-height:1;">{d} ft</p>' for d,(a,x,pk) in aims.items())
    al=''.join(f'<p style="position:absolute;left:{x-90:.0f}px;top:{ay(3.5)+22:.0f}px;width:180px;text-align:center;font-size:28px;font-weight:600;color:{PDK};background:{PAPER};">{"level" if abs(a)<0.05 else ("+" if a>=0 else "−")+f"{abs(a):.1f}°"}</p>' for d,(a,x,pk) in aims.items())
    L=R['level']['land']
    w('arcs',f'''<section id="arcs" data-transition="fade">
<p class="eyebrow">Gravity</p>
<h2>Aim higher to reach farther</h2>
<div class="fade" style="position:relative;width:1664px;height:600px;margin-top:32px;--i:1;">
<div style="position:absolute;left:0;top:0;width:1664px;height:540px;">{''.join(gg)}</div>
{dl}{al}
<p class="lbl" style="position:absolute;left:0;top:{ay(5)+20:.0f}px;width:320px;white-space:nowrap;">Shooting height, 5 ft</p>
<p style="position:absolute;left:{ax(18):.0f}px;top:{ay(0)-84:.0f}px;width:320px;text-align:left;font-size:26px;font-weight:600;color:#2F8FC4;">Barrel dead level (0°):<br>hits the ground at {L:.0f} ft</p>
</div>
<p class="lede" style="margin-top:8px;width:1500px;">The number under each target is the barrel tilt. Shoot dead level and gravity pulls the ball into the dirt at {L:.0f} ft. At 150 ft you tilt up {aims[150][0]:.1f}° and the ball rises to {aims[150][2]:.1f} ft.</p>
<p class="foot">Height drawn 6 times taller than it is. 3 g ball at 290 fps to a 3.5 ft target. Dashed blue: the same ball shot dead level from 5 ft.</p>
</section>''')
