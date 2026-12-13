# v5 slides, part B: methods and cheat-sheet infographics, one slide per air variable, 10% more drag,
# shot tilt, target heights, chrono time in the air.
import json,math,csv
from v5a import R,P,PAINT,PDK,COOL,INK,PAPER,MIST,SOFT,TXT,w,smooth,thin,ic
D=[50,75,100,125,150]
R3='/mnt/project-files/physics-deck/review-package-v3/1-shot-data'
nums=list(csv.DictReader(open(f'{R3}/1-shot-numbers.csv')))
num=lambda d:[r for r in nums if r['target_ft']==str(d) and float(r['ball_g'])==3.0 and r['muzzle_fps']=='290'][0]
wind={int(r['target_ft']):float(r['right_in']) for r in csv.DictReader(open(f'{R3}/3-wind-5mph.csv')) if r['ball_g']=='3.0' and r['muzzle_fps']=='290' and r['wind_5mph'].startswith('from left')}
def inch(x,signed=False):
    v=abs(x); u='inch' if round(v)==1 else 'inches'
    return f'{v:.0f} {u}' if not signed else (f'{v:.0f} {u} {"high" if x>0 else "low"}' if round(v) else 'on target')
# ---------- methods ----------
def methods():
    steps=[('ball','The ball','3 g, .685 paint (2.5 to 4 g in the data)'),('gun','The shot','290 fps from a 5 ft shooting height, aimed at a 3.5 ft target, 15° at most'),
           ('therm','The air','Temperature, elevation, wind, and humidity set how thick the air is'),('check','The check','Drag fit to a real chrono: 290.5 to 205.7 fps over 50 ft'),('target','The answer','Time, speed, height, drift, and energy at every foot')]
    LIM=f'<p style="margin-top:14px;font-size:26px;line-height:1.3;color:{COOL};"><b style="font-family:Oswald,Arial,sans-serif;font-size:34px;">±0.02 inch</b><br>error limit at 50 ft+</p>'
    flow=''
    for i,(k,t,s) in enumerate(steps):
        flow+=f'''<div class="rise" style="width:280px;--i:{1+i};"><div style="width:112px;height:112px;border-radius:56px;background:#132A20;display:flex;align-items:center;justify-content:center;">{ic(k,PAINT,64)}</div>
<p style="font-size:34px;font-weight:600;margin-top:20px;">{t}</p><p class="lbl" style="margin-top:8px;font-size:26px;">{s}</p>{LIM if k=='check' else ''}</div>'''
        if i<4: flow+=f'<div style="width:48px;padding-top:44px;"><svg width="48" height="24" viewBox="0 0 48 24"><path d="M2 12 H40 M30 3 L42 12 L30 21" fill="none" stroke="{MIST}" stroke-width="3" stroke-linecap="round"/></svg></div>'
    forces=f'''<svg xmlns="http://www.w3.org/2000/svg" width="560" height="300" viewBox="0 0 560 300" aria-label="Forces on a flying paintball: drag pushes back against its path, gravity pulls straight down">
<defs><marker id="m1" markerWidth="10" markerHeight="10" refX="6" refY="5" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="{MIST}"/></marker><marker id="m2" markerWidth="10" markerHeight="10" refX="6" refY="5" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="{COOL}"/></marker><marker id="m3" markerWidth="10" markerHeight="10" refX="6" refY="5" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="{PAINT}"/></marker></defs>
<path d="M20 230 Q200 60 540 150" fill="none" stroke="{MIST}" stroke-opacity="0.35" stroke-width="4" stroke-dasharray="8 10"/>
<line x1="280" y1="122" x2="430" y2="100" stroke="{MIST}" stroke-width="6" marker-end="url(#m1)"/>
<line x1="280" y1="122" x2="160" y2="140" stroke="{COOL}" stroke-width="6" marker-end="url(#m2)"/>
<line x1="280" y1="122" x2="280" y2="250" stroke="{PAINT}" stroke-width="6" marker-end="url(#m3)"/>
<circle cx="280" cy="122" r="26" fill="{PAINT}"/></svg>'''
    w('methods',f'''<section id="methods" class="dark" data-transition="fade">
<p class="eyebrow">How we did it</p>
<h2>Thousands of shots, none of them fired</h2>
<div style="display:flex;gap:56px;align-items:center;margin-top:0;">
<div class="fade" style="position:relative;width:560px;height:280px;--i:1;">{forces}
<p style="position:absolute;left:400px;top:40px;font-size:26px;font-weight:600;color:{MIST};">Motion</p>
<p style="position:absolute;left:60px;top:150px;font-size:26px;font-weight:600;color:{COOL};">Drag</p>
<p style="position:absolute;left:300px;top:230px;font-size:26px;font-weight:600;color:{PAINT};">Gravity</p></div>
<p class="lede rise" style="width:1000px;margin-top:0;--i:2;">Only two forces act on the ball once it leaves the barrel: drag pushes back along its path, and gravity pulls it down. We add them up 10,000 times a second, for every shot.</p></div>
<div style="display:flex;align-items:flex-start;margin-top:8px;">{flow}</div>
<p class="foot">Limits: no spin, no shot-to-shot speed swing, drag held steady; crush depth and spread are estimates. Drag Cd 0.497 from a chrono test at 1,000 ft, 70°F (mcarterbrown, First Strike thread); k = 0.00721 per ft for 3 g .685 at sea level.</p>
</section>''')
# ---------- cheat sheet ----------
def cheat():
    rows=[('tilt','Barrel tilt',lambda d:float(num(d)['aim_up_deg']),lambda v:('+' if v>0.05 else ('−' if v<-0.05 else '±'))+f'{abs(v):.1f}°',4),
          ('watch','Time in the air',lambda d:float(num(d)['flight_s']),lambda v:f'{v:.2f} s',1.0),
          ('gauge','Arrives at',lambda d:float(num(d)['arrives_fps']),lambda v:f'{v:.0f} fps',290),
          ('bolt','Energy left',lambda d:float(num(d)['energy_ftlb']),lambda v:f'{v:.1f} ft·lb',12.5),
          ('wind','5 mph side wind',lambda d:wind[d],lambda v:inch(v),40),
          ('tip','1 mm at the tip',lambda d:d*12/355.6,lambda v:f'{v:.1f} inches',6)]
    head=''.join(f'<div style="width:236px;text-align:center;font-family:Oswald,Arial,sans-serif;font-size:52px;font-weight:600;">{d} ft</div>' for d in D)
    body=''
    for i,(k,lab,f,fmt,mx) in enumerate(rows):
        cells=''
        for d in D:
            v=f(d); frac=max(0.04,min(1,abs(v)/mx))
            cells+=f'''<div style="width:236px;display:flex;flex-direction:column;align-items:center;"><p style="font-size:30px;font-weight:600;">{fmt(v)}</p>
<div style="width:180px;height:10px;border-radius:5px;background:#E4DED2;margin-top:6px;"><div style="width:{180*frac:.0f}px;height:10px;border-radius:5px;background:{PAINT if i%2==0 else PDK};"></div></div></div>'''
        body+=f'''<div class="rise" style="display:flex;align-items:center;margin-top:18px;--i:{1+i};"><div style="width:300px;display:flex;align-items:center;gap:16px;">{ic(k,PDK,48,4)}<p style="font-size:28px;font-weight:600;">{lab}</p></div>{cells}</div>'''
    w('cheat-sheet',f'''<section id="cheat-sheet" data-transition="fade">
<p class="eyebrow">Cheat sheet</p>
<h2>Every distance at a glance</h2>
<div style="margin-top:36px;"><div style="display:flex;"><div style="width:300px;"></div>{head}</div>{body}</div>
<p class="foot">3 g .685 ball at 290 fps, from a 5 ft shooting height to a 3.5 ft target, 70°F at sea level. Bars compare each row from 0 to its biggest value. Full numbers for every ball and speed are in the data package.</p>
</section>''')
# ---------- one-variable air slides ----------
def chart(keys,cols,dash=None,ymax=24,W=1080,H=560):
    sx=lambda d:60+(d-50)*(W-300)/100; sy=lambda v:H/2-v*(H/2-30)/ymax
    g=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">']
    for v in range(-ymax,ymax+1,6):
        g.append(f'<line x1="60" x2="{W-240}" y1="{sy(v):.1f}" y2="{sy(v):.1f}" stroke="{MIST}" stroke-opacity="{0.5 if v==0 else 0.12}" stroke-width="2"/>')
        g.append(f'<text x="48" y="{sy(v)+8:.1f}" text-anchor="end" font-family="Inter,Arial" font-size="22" fill="{MIST}">{"+" if v>0 else ("−" if v<0 else "")}{abs(v)}</text>')
    for d in D: g.append(f'<text x="{sx(d):.1f}" y="{H-2}" text-anchor="middle" font-family="Inter,Arial" font-size="24" font-weight="600" fill="{MIST}">{d} ft</text>')
    labs=[]
    for k,c in zip(keys,cols):
        cd=R['cond'][k]['d']; pts=[(sx(d),sy(cd[str(d)]['miss_in'])) for d in D]
        g.append(f'<path d="{smooth(pts)}" fill="none" stroke="{c}" stroke-width="5" stroke-linecap="round"{" stroke-dasharray=\"10 10\"" if dash==k else ""}/>')
        for x,y in pts: g.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7" fill="{c}"/>')
        labs.append([pts[-1][1],R['cond'][k]['label'],cd['150']['miss_in'],c])
    labs.sort();
    for i in range(1,len(labs)):
        if labs[i][0]-labs[i-1][0]<54: labs[i][0]=labs[i-1][0]+54
    for y,lab,m,c in labs:
        g.append(f'<text x="{sx(150)+22:.1f}" y="{y-4:.1f}" font-family="Inter,Arial" font-size="22" font-weight="600" fill="{c}">{lab}</text><text x="{sx(150)+22:.1f}" y="{y+22:.1f}" font-family="Inter,Arial" font-size="22" fill="{c}">{inch(m,True)}</text>')
    g.append('</svg>'); return ''.join(g)
def atmo(id,eyebrow,title,icon,keys,cols,lede,foot,ymax=24,dash=None):
    rows=''.join(f'''<div style="display:flex;align-items:baseline;gap:12px;margin-top:14px;"><span style="width:14px;height:14px;border-radius:7px;background:{c};display:inline-block;"></span>
<p style="font-size:24px;font-weight:600;width:230px;color:{c};">{R['cond'][k]['label']}</p><p style="font-size:24px;width:90px;">{R['cond'][k]['d']['150']['t']:.2f} s</p><p style="font-size:24px;width:100px;">{R['cond'][k]['d']['150']['fps']:.0f} fps</p><p style="font-size:24px;white-space:nowrap;">{R['cond'][k]['x80']:.0f} ft</p></div>''' for k,c in zip(keys,cols))
    w(id,f'''<section id="{id}" class="dark" data-transition="fade">
<div style="display:flex;align-items:center;gap:24px;">{ic(icon,PAINT,72)}<div><p class="eyebrow">{eyebrow}</p><h2 style="margin-top:4px;">{title}</h2></div></div>
<div style="display:flex;gap:40px;margin-top:32px;">
<div class="fade" style="position:relative;width:1080px;height:600px;--i:1;"><p class="lbl" style="position:absolute;left:0;top:-8px;">Inches high or low, aimed for 70°F at sea level, no wind</p><div style="position:absolute;left:0;top:28px;">{chart(keys,cols,dash,ymax)}</div></div>
<div class="rise" style="width:540px;padding-top:40px;--i:2;">
<div style="display:flex;gap:12px;"><span style="width:14px;"></span><p class="lbl" style="width:230px;">At 150 ft</p><p class="lbl" style="width:90px;">In air</p><p class="lbl" style="width:100px;">Arrives</p><p class="lbl" style="width:110px;">Under 80 fps from</p></div>
{rows}
<p class="lede" style="width:540px;margin-top:40px;font-size:28px;">{lede}</p></div></div>
<p class="foot">{foot}</p>
</section>''')
def drag10():
    q=R['drag10']; c=R['cond']['d10']['d']['150']; b=R['cond']['t70']['d']['150']
    cards=[('therm','Colder, denser air',f'A {q["colder_F"]:.0f}°F day instead of 70°F (air 10% denser)'),
           ('ball','A fatter ball',f'.{q["bigger_cal"]*1000:.0f} paint instead of .685 (5% wider)'),
           ('scale','A lighter ball',f'{q["lighter_g"]:.2f} g instead of 3 g, same size'),
           ('drag','A rougher shell',"Seams, dimples, or dents: about 10% more air resistance (we can't measure this one)")]
    cc=''.join(f'''<div class="rise" style="width:360px;background:#E4DED2;border-radius:24px;padding:32px;box-sizing:border-box;--i:{1+i};">{ic(k,PDK,64)}
<p style="font-size:32px;font-weight:600;margin-top:16px;">{t}</p><p class="lbl" style="margin-top:8px;font-size:26px;">{s}</p>{LIM if k=='check' else ''}</div>''' for i,(k,t,s) in enumerate(cards))
    w('atmo-drag',f'''<section id="atmo-drag" data-transition="fade">
<p class="eyebrow">Air · Drag</p>
<h2>What does “10% more drag” look like?</h2>
<p class="lede" style="width:1600px;margin-top:16px;">Any of these four does it. Each one alone adds the same 10% drag to a 3 g ball at 290 fps.</p>
<div style="display:flex;gap:24px;margin-top:40px;">{cc}</div>
<div class="rise" style="display:flex;gap:96px;margin-top:56px;--i:6;">
<div><p class="big paint">{inch(c['miss_in']*-1).replace(' inches','')}<span style="font-size:40px;"> inches low</span></p><p class="lbl" style="margin-top:8px;">at 150 ft, with a normal-day aim</p></div>
<div><p class="big">+{(c['t']-b['t']):.2f}<span style="font-size:40px;"> s</span></p><p class="lbl" style="margin-top:8px;">longer in the air ({c['t']:.2f} s)</p></div>
<div><p class="big">{c['fps']:.0f}<span style="font-size:40px;"> fps</span></p><p class="lbl" style="margin-top:8px;">at 150 ft, down from {b['fps']:.0f}</p></div></div>
<p class="foot">Drag k = air density × drag coefficient × ball area ÷ (2 × mass), so each change above raises k by 10%. 3 g .685 at 290 fps, 70°F at sea level, aimed shots to a 3.5 ft target.</p>
</section>''')
# ---------- shot tilt ----------
def tilt():
    T=R['tilt']; tl=['-1','-0.5','-0.25','0.25','0.5','1']
    W,H=1664,420; sx=lambda d:120+(d-50)*(W-420)/100; sy=lambda v:H/2-v*(H/2-56)/32
    g=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" aria-label="How far off the hit lands when the barrel is tilted a quarter, a half, or a full degree up or down">',
       f'<line x1="40" x2="{W-80}" y1="{sy(0)}" y2="{sy(0)}" stroke="{MIST}" stroke-opacity="0.5" stroke-width="2" stroke-dasharray="6 8"/>']
    shade={'1':PAINT,'0.5':'#E2661A','0.25':'#F2A36B'}
    for t in ('1','0.5','0.25'):
        for sg in (1,-1):
            k=t if sg>0 else '-'+t; pts=[(sx(d),sy(T[str(d)][k])) for d in D]
            c=shade[t] if sg>0 else {'1':'#2F8FC4','0.5':COOL,'0.25':'#A9DDF7'}[t]
            g.append(f'<path d="M40 {sy(0)} L{" L".join(f"{x:.1f} {y:.1f}" for x,y in pts)}" fill="none" stroke="{c}" stroke-width="{2+2*float(t)*2}"/>')
            for x,y in pts: g.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7" fill="{c}"/>')
            g.append(f'<text x="{pts[-1][0]+18:.1f}" y="{pts[-1][1]+8:.1f}" font-family="Inter,Arial" font-size="24" font-weight="600" fill="{c}">{"+" if sg>0 else "−"}{t}°: {inch(T["150"][k])}</text>')
    g.append(f'<rect x="10" y="{sy(0)-10}" width="60" height="20" rx="10" fill="{MIST}"/>')
    for d in D: g.append(f'<text x="{sx(d):.1f}" y="{H-4}" text-anchor="middle" font-family="Oswald,Arial" font-size="34" font-weight="600" fill="{PAPER}">{d} ft</text>')
    g.append('</svg>')
    w('tilt',f'''<section id="tilt" class="dark" data-transition="fade">
<div style="display:flex;align-items:center;gap:24px;">{ic('tilt',PAINT,72)}<div><p class="eyebrow">Movement · Barrel tilt</p><h2 style="margin-top:4px;">A quarter degree is half a foot at 150 ft</h2></div></div>
<div class="fade" style="position:relative;width:1664px;height:440px;margin-top:40px;--i:1;">{''.join(g)}</div>
<p class="lede rise" style="width:1600px;margin-top:16px;--i:2;">Tilt the barrel up or down from the right aim and the miss grows in a straight line: about {T['150']['0.25']:.0f} inches per quarter degree at 150 ft, {T['50']['0.25']:.0f} at 50 ft. A full degree is {inch(T['150']['1'])} at 150 ft, past a player's whole body.</p>
<p class="foot">Orange: tilted up. Blue: tilted down. Miss in inches, 3 g at 290 fps aimed for a 3.5 ft target, 70°F at sea level. Height drawn larger than life.</p>
</section>''')
# ---------- target heights ----------
def heights():
    H={(h,d):(a,t,v,f) for h,d,a,t,v,f in R['heights']}; hs=[6,5,3.5,2,1.5]
    names={6:'6 ft (standing tall)',5:'5 ft (standing)',3.5:'3.5 ft (crouched)',2:'2 ft (kneeling low)',1.5:'18 inches (lying down)'}
    W,Hh=760,560; EX=9; sx=lambda x:40+x*(W-80)/150; sy=lambda h:Hh-40-h*EX*(W-80)/150
    import sys; sys.path.insert(0,'/mnt/project-files/physics-deck/source/shot-math')
    from model3 import fly,kball
    from data5 import path
    k3=kball(3.0,0.685); cols=['#FFC38A','#FFA25C',PAINT,'#D9560B',PDK]
    g=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{Hh}" viewBox="0 0 {W} {Hh}" aria-label="Side view of five shots at 150 ft to targets 6 ft, 5 ft, 3.5 ft, 2 ft, and 18 inches high">',
       f'<line x1="0" x2="{W}" y1="{sy(0)}" y2="{sy(0)}" stroke="{MIST}" stroke-opacity="0.5" stroke-width="2"/>']
    for i,h in enumerate(hs):
        a=H[(h,150)][0]; p=[(sx(x),sy(y)) for x,y,t,s in thin([q for q in path(290,k3,a,dt=1e-3,xmax=150)],50)]
        g.append(f'<path d="{smooth(p)}" fill="none" stroke="{cols[i]}" stroke-width="4"/>')
        g.append(f'<circle cx="{sx(150)}" cy="{sy(h):.1f}" r="9" fill="{cols[i]}"/>')
    g.append(f'<line x1="{sx(150)}" x2="{sx(150)}" y1="{sy(0)}" y2="{sy(6)}" stroke="{MIST}" stroke-opacity="0.4" stroke-width="4"/><rect x="{sx(0)-6}" y="{sy(5)-6:.1f}" width="30" height="12" rx="6" fill="{MIST}"/></svg>')
    th=''.join(f'<p style="width:118px;text-align:center;font-family:Oswald,Arial,sans-serif;font-size:30px;font-weight:600;">{d} ft</p>' for d in D)
    tb=''.join(f'''<div style="display:flex;align-items:center;margin-top:14px;"><p style="width:300px;font-size:24px;font-weight:600;color:{cols[i]};">{names[h]}</p>{''.join(f'<p style="width:118px;text-align:center;font-size:26px;">{("+" if H[(h,d)][0]>0.05 else ("−" if H[(h,d)][0]<-0.05 else "±"))}{abs(H[(h,d)][0]):.1f}°</p>' for d in D)}</div>''' for i,h in enumerate(hs))
    spread=H[(6,150)][0]-H[(1.5,150)][0]
    w('heights',f'''<section id="heights" class="dark" data-transition="fade">
<div style="display:flex;align-items:center;gap:24px;">{ic('target',PAINT,72)}<div><p class="eyebrow">Movement · Target height</p><h2 style="margin-top:4px;">Tall or flat, the tilt changes</h2></div></div>
<div style="display:flex;gap:56px;margin-top:40px;">
<div class="fade" style="width:{W}px;height:{Hh}px;--i:1;">{''.join(g)}</div>
<div class="rise" style="--i:2;"><p class="lbl">Barrel tilt to hit each target, from a 5 ft shooting height</p>
<div style="display:flex;margin-top:16px;"><p style="width:300px;"></p>{th}</div>{tb}
<p class="lede" style="width:880px;margin-top:36px;font-size:28px;">At 150 ft, a player standing 6 ft tall and a player lying down 18 inches high are only {spread:.1f}° apart in barrel tilt. Time in the air barely changes: {min(H[(h,150)][1] for h in (6,5,3.5,2,1.5)):.2f} to {max(H[(h,150)][1] for h in (6,5,3.5,2,1.5)):.2f} s.</p></div></div>
<p class="foot">3 g .685 at 290 fps, 70°F at sea level. Side view at 150 ft, height drawn 9 times taller than it is. Up is +, down is −.</p>
</section>''')
# ---------- chrono: add time in the air ----------
def chrono():
    f=P+'chrono-swing.html'; s=open(f).read(); C=R['chrono']
    import re; s=re.sub(r'<div id="airtime".*?</div></div>\n','',s,flags=re.S)
    cells=''.join(f'''<div style="width:150px;"><p style="font-family:Oswald,Arial,sans-serif;font-size:44px;font-weight:600;line-height:1;color:{col};">{C[str(dv)]['150']['t']:.2f} s</p><p class="lbl" style="margin-top:6px;">{290+dv} fps</p></div>''' for dv,col in ((10,COOL),(5,'#A9DDF7'),(0,PAPER),(-5,'#F2A36B'),(-10,PAINT)))
    block=f'''<div id="airtime" class="rise" style="position:absolute;left:128px;top:250px;width:760px;--i:4;"><p class="lbl">Time in the air to 150 ft, by chrono speed</p><div style="display:flex;margin-top:10px;">{cells}</div></div>\n'''
    i=s.index('<p class="foot">'); s=s[:i]+block+s[i:]; open(f,'w').write(s)
if __name__=='__main__':
    methods(); cheat()
    atmo('atmo-temp','Air · Temperature','Cold air drags harder','therm',['t20','t40','t70','t95'],[COOL,'#A9DDF7',PAPER,PAINT],
         'Cold air is thicker. A 20°F morning has about 10% more drag than a 70°F day, so the same aim lands over a foot low at 150 ft.','Sea level, dry air, no wind. 3 g .685 at 290 fps.')
    atmo('atmo-alt','Air · Elevation','Thin mountain air carries the ball','mount',['t70','e1','slc','den'],[PAPER,'#F2A36B',PAINT,PDK],
         f'Every 1,000 ft up thins the air about 3 to 4%. In Denver a sea-level aim lands {R["cond"]["den"]["d"]["150"]["miss_in"]:.0f} inches high at 150 ft; in Salt Lake City, {R["cond"]["slc"]["d"]["150"]["miss_in"]:.0f}.','70°F, dry air, no wind, standard pressure for the elevation. Salt Lake City 4,226 ft, Denver 5,280 ft. 3 g .685 at 290 fps.')
    atmo('atmo-humid','Air · Humidity','Humid air is lighter, a little','drop',['h0','h50','h100'],[PAPER,'#A9DDF7',COOL],
         'Water vapor is lighter than air, so a muggy day has slightly less drag. Under 2% at 90°F, even fully humid: two inches at 150 ft, at most.','90°F at sea level, no wind. 3 g .685 at 290 fps.',ymax=12)
    atmo('atmo-head','Air · Head and tail wind','Wind in your face drops the shot','wind',['w10t','w5t','t70','w5h','w10h'],[PAINT,'#F2A36B',PAPER,'#A9DDF7',COOL],
         'A headwind adds to the air the ball has to push through. 10 mph in your face drops a 150 ft shot almost two feet and slows it under 80 fps.','Wind blowing straight along the shot. 70°F at sea level. 3 g .685 at 290 fps. Side wind is on the next slide.')
    drag10(); tilt(); heights(); chrono()
