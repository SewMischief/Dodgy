# v5 slides, part E (Goldy, Dec 12 2:50 PM PT): rate of fire. Balls in the air at 10 / 10.5 / 15.4 bps,
# gaps in time and space, how the crossing math works, and sprinters crossing a stream. Data /tmp/v6/stream6.json.
import json
from v5a import P,PAINT,PDK,COOL,INK,PAPER,MIST,SOFT,TXT,w,smooth,ic
S=json.load(open('/tmp/v6/stream6.json')); A=S['assume']; RATES=['10','10.5','15.4']
RC={'10':'#F2A36B','10.5':PAINT,'15.4':'#D9560B'}; RUN=[('fast','Fast sprinter',PAINT),('medium','Medium sprinter','#F2A36B'),('slow','Slow sprinter',COOL)]
B=S['ball']; G={str(g['rate']).rstrip('0').rstrip('.') if isinstance(g['rate'],float) else str(g['rate']):g for g in S['gaps']}
def rl(r): return f'{r} balls per second'
def balls_air():
    lanes=''
    for j,r in enumerate(RATES):
        pos=S['snap'][r]; dots=''.join(f'<circle cx="{40+x/150*1560:.1f}" cy="32" r="12" fill="{RC[r]}"/>' for x in pos)
        lanes+=f'''<div class="rise" style="margin-top:28px;--i:{j+1};"><p style="font-size:30px;font-weight:600;">{rl(r)}: <span style="color:{RC[r]};">{len(pos)} in the air at this instant</span><span class="lbl" style="margin-left:16px;">one every {1000/float(r):.0f} ms</span></p>
<svg xmlns="http://www.w3.org/2000/svg" width="1640" height="64" viewBox="0 0 1640 64" style="width:1640px;height:64px" aria-label="{len(pos)} balls spread along a 150 ft shot, bunching up toward the target"><line x1="40" x2="1600" y1="32" y2="32" stroke="{SOFT}" stroke-width="3"/>{dots}<rect x="1594" y="2" width="12" height="60" rx="6" fill="{PAPER}"/></svg></div>'''
    tab=' · '.join(f'{d} ft: '+', '.join(f'{G[r][f"inair{d}"]:.1f}' for r in RATES) for d in (50,100,150))
    w('balls-air',f'''<section id="balls-air" class="dark" data-transition="fade">
<p class="eyebrow">Rate of fire</p>
<h2>A wall of paint you can’t see</h2>
<p class="lede" style="width:1500px;margin-top:12px;">A ball takes {B['150']['t']:.2f} s to cross 150 ft, so a steady stream stacks up in the air. The balls bunch up near the end as they slow down.</p>
{lanes}
<p class="lbl" style="margin-top:28px;font-size:28px;">On average (flight time × rate) at 10, 10.5, and 15.4 balls per second: {tab}.</p>
<p class="foot">3 g at 290 fps, aimed at a 3.5 ft target 150 ft away. Dots are where each ball is at one instant. Steady stream, no ramping, no spread.</p>
</section>''')
def gaps():
    pts=[('Leaving the barrel','muzzle_ft',290),('At 50 ft','at50_ft',B['50']['fps']),('At 100 ft','at100_ft',B['100']['fps']),('At 150 ft','at150_ft',B['150']['fps'])]
    SC=300/29
    rows=''
    for r in RATES:
        g=G[r]; cells=''
        for lab,k,v in pts:
            cells+=f'''<div style="width:330px;"><div style="width:{g[k]*SC:.0f}px;height:18px;border-radius:9px;background:{RC[r]};"></div><p style="font-size:30px;font-weight:600;margin-top:8px;">{g[k]:.1f} ft</p></div>'''
        rows+=f'''<div class="rise" style="display:flex;align-items:flex-start;margin-top:26px;"><div style="width:300px;"><p style="font-size:30px;font-weight:600;color:{RC[r]};">{r} per second</p><p class="lbl">{1000*g["gap_s"]:.0f} ms between balls, every distance</p></div>{cells}</div>'''
    head=''.join(f'<p class="lbl" style="width:330px;font-size:26px;">{lab}<br><span style="font-size:22px;">ball at {v:.0f} fps</span></p>' for lab,k,v in pts)
    j=B['150']['dt_per_fps']*A['chrono_sd_fps']*1000
    w('stream-gap',f'''<section id="stream-gap" class="dark" data-transition="fade">
<p class="eyebrow">Rate of fire · The gaps</p>
<h2>The gap in time holds. The gap in space shrinks.</h2>
<div style="display:flex;margin-top:40px;"><div style="width:300px;"></div>{head}</div>
{rows}
<p class="lede" style="width:1640px;margin-top:40px;font-size:28px;">Every ball takes the same time to arrive, so they show up exactly as far apart in time as they left. But each one slows down, so the space between them contracts: a third of what it was at the barrel by 150 ft. A real chrono swing of about ±{A['chrono_sd_fps']:.0f} fps makes the time gaps uneven too, by about ±{abs(j):.0f} ms at 150 ft.</p>
<p class="foot">Distance between one ball and the next, along the shot, at the moment each passes that point. 3 g at 290 fps, aimed at 150 ft, 70°F sea level. Steady stream, no spread.</p>
</section>''')
def how():
    x='100'; c=S['cross'][f'{x}_medium']; te=c['window_s']; r=10.5; gap=1/r; v=B[x]['fps']; u=A['runners_fps']['medium']
    # timeline picture: balls every gap, the runner's window sliding along
    W=1640; sx=lambda t:40+t*(W-80)/0.5
    g=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="160" viewBox="0 0 {W} 160">',f'<line x1="40" x2="{W-40}" y1="70" y2="70" stroke="{SOFT}" stroke-width="3"/>']
    for i in range(6):
        t=i*gap; g.append(f'<circle cx="{sx(t):.1f}" cy="70" r="12" fill="{PAINT}"/>')
    for t0,ok in ((0.020,True),(0.083,False)):
        col=COOL if ok else '#FF2A2A'; g.append(f'<rect x="{sx(t0):.1f}" y="40" width="{sx(te)-40:.1f}" height="60" rx="10" fill="{col}" fill-opacity="0.25" stroke="{col}" stroke-width="3"/>')
        g.append(f'<text x="{sx(t0+te/2):.1f}" y="130" text-anchor="middle" font-family="Inter,Arial" font-size="22" font-weight="600" fill="{col}">{"gets through" if ok else "hit"}</text>')
    for i in range(6): g.append(f'<text x="{sx(i*gap):.1f}" y="30" text-anchor="middle" font-family="Inter,Arial" font-size="20" fill="{MIST}">{i*gap*1000:.0f} ms</text>')
    g.append('</svg>')
    steps=[('1','Time between balls',f'1 ÷ rate. At 10.5 per second: {gap*1000:.0f} ms.'),
           ('2','The runner’s danger window',f'How long the body blocks the line: (body depth {A["body_depth_in"]} inches + ball) ÷ running speed, plus shoulder width ({A["body_width_in"]} inches) ÷ the ball’s speed. Medium sprinter ({u:.0f} ft/s) at 100 ft: {te*1000:.0f} ms.'),
           ('3','Chance to get through',f'The runner arrives at a random moment and is safe only if no ball lands inside the window: 1 − rate × window. Here: 1 − 10.5 × {te:.3f} = {max(0,1-r*te)*100:.0f}%.'),
           ('4','When it becomes impossible',f'When the window is as long as the gap: rate = 1 ÷ window. Here: {1/te:.1f} balls per second.'),
           ('5','Check it',f'We ran 4,000 random crossings for every case, with each ball’s speed off by a typical ±{A["chrono_sd_fps"]:.0f} fps. The results match within a few percent.')]
    st=''.join(f'''<div class="rise" style="display:flex;gap:20px;margin-top:16px;--i:{i+2};"><p style="font-family:Oswald,Arial,sans-serif;font-size:36px;font-weight:600;color:{PAINT};width:36px;">{n}</p><div><p style="font-size:28px;font-weight:600;">{t}</p><p class="lbl" style="font-size:24px;width:1500px;">{s}</p></div></div>''' for i,(n,t,s) in enumerate(steps))
    w('stream-how',f'''<section id="stream-how" class="dark" data-transition="fade" style="padding-top:96px;">
<p class="eyebrow">Rate of fire · How we worked it out</p>
<h2>Can a runner slip between two balls?</h2>
<div class="fade" style="margin-top:20px;--i:1;">{''.join(g)}</div>
{st}
<p class="foot">Assumptions you can change: every ball on one line (no spread); body 15 inches deep along the run and 18 inches wide; runner crosses at a right angle at full speed; 3 g at 290 fps, aimed at 150 ft.</p>
</section>''')
def run(x='100',sid='stream-run',title='15.4 balls a second shuts the lane on most runners',note='At 50 ft it’s a bit easier to slip through; at 150 ft a bit harder.'):
    W,H=900,520; sx=lambda r:90+(r-5)*(W-130)/20; sy=lambda p:H-50-p*(H-80)
    g=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">']
    for p in (0,0.25,0.5,0.75,1): g.append(f'<line x1="90" x2="{W-40}" y1="{sy(p):.1f}" y2="{sy(p):.1f}" stroke="{MIST}" stroke-opacity="0.15" stroke-width="2"/><text x="78" y="{sy(p)+8:.1f}" text-anchor="end" font-family="Inter,Arial" font-size="22" fill="{MIST}">{p*100:.0f}%</text>')
    for r in (5,10,15,20,25): g.append(f'<text x="{sx(r):.1f}" y="{H-14}" text-anchor="middle" font-family="Inter,Arial" font-size="22" fill="{MIST}">{r}</text>')
    for r in RATES: g.append(f'<line x1="{sx(float(r)):.1f}" x2="{sx(float(r)):.1f}" y1="{sy(1):.1f}" y2="{sy(0):.1f}" stroke="{RC[r]}" stroke-opacity="0.5" stroke-width="2" stroke-dasharray="6 6"/>')
    for k,lab,col in RUN:
        te=S['cross'][f'{x}_{k}']['window_s']; rs=[5+i*0.25 for i in range(81)]
        pts=[(sx(r),sy(max(0,1-r*te))) for r in rs]
        g.append(f'<polyline points="{" ".join(f"{a:.1f},{b:.1f}" for a,b in pts)}" fill="none" stroke="{col}" stroke-width="5"/>')
        g.append(f'<circle cx="{sx(1/te):.1f}" cy="{sy(0):.1f}" r="9" fill="{col}"/>')
    g.append('</svg>')
    head=''.join(f'<p style="width:150px;text-align:center;font-size:24px;font-weight:600;color:{RC[r]};">{r}/s</p>' for r in RATES)
    body=''
    for k,lab,col in RUN:
        c=S['cross'][f'{x}_{k}']; u=A['runners_fps'][k]
        cells=''.join(f'<p style="width:150px;text-align:center;font-family:Oswald,Arial,sans-serif;font-size:44px;font-weight:600;">{max(0,c["p"][r]["exact"])*100:.0f}%</p>' for r in RATES)
        body+=f'''<div style="display:flex;align-items:center;margin-top:14px;"><div style="width:260px;"><p style="font-size:26px;font-weight:600;color:{col};">{lab}</p><p class="lbl">{u:.0f} ft/s ({u*0.6818:.0f} mph)</p></div>{cells}</div>
<p class="lbl" style="margin-left:260px;">Never gets through above {c["never_through_bps"]:.1f} balls per second</p>'''
    w(sid,f'''<section id="{sid}" class="dark" data-transition="fade">
<p class="eyebrow">Rate of fire · Running through a lane</p>
<h2>{title}</h2>
<div style="display:flex;gap:56px;margin-top:32px;">
<div class="fade" style="position:relative;width:{W}px;--i:1;"><p class="lbl">Chance to cross unhit, by balls per second, {x} ft from the gun</p><div style="margin-top:10px;">{''.join(g)}</div></div>
<div class="rise" style="--i:2;"><div style="display:flex;"><p style="width:260px;"></p>{head}</div>{body}
<p class="lede" style="width:700px;margin-top:28px;font-size:26px;">Each dot on the chart is where that runner can no longer get through. {note}</p></div></div>
<p class="foot">Runner crosses a perfect stream at a right angle, {x} ft from the gun, at full speed. Body 15 inches deep, 18 inches wide. 3 g at 290 fps. Real spread thins the stream, so real chances are better than this.</p>
</section>''')
def brk():
    K=json.load(open('/tmp/v6/break7.json')); R7=['10.5','15.4']
    def row(d,sft,nm): return next(r for r in K if r['lane_ft']==d and r['ran_ft']==sft and r['runner']==nm)
    # race picture: when the first ball reaches each lane vs when the fast runner reaches 5, 10, 20, 40 yd
    W=1640; sx=lambda t:60+t*(W-120)/5.2
    g=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="170" viewBox="0 0 {W} 170">',f'<line x1="60" x2="{W-60}" y1="80" y2="80" stroke="{SOFT}" stroke-width="3"/>']
    for t in range(6): g.append(f'<text x="{sx(t):.1f}" y="160" text-anchor="middle" font-family="Inter,Arial" font-size="22" fill="{MIST}">{t} s</text><line x1="{sx(t):.1f}" x2="{sx(t):.1f}" y1="72" y2="88" stroke="{SOFT}" stroke-width="3"/>')
    g.append(f'<rect x="{sx(0):.1f}" y="66" width="{sx(0.5)-sx(0):.1f}" height="28" rx="6" fill="{MIST}" fill-opacity="0.3"/><text x="{sx(0.25):.1f}" y="87" text-anchor="middle" font-family="Inter,Arial" font-size="18" fill="{PAPER}">aim</text>')
    for d,c in ((50,'#F2A36B'),(100,PAINT),(150,'#D9560B')):
        t=row(d,30,'fast')['first_ball']; g.append(f'<circle cx="{sx(t):.1f}" cy="80" r="11" fill="{c}"/><line x1="{sx(t):.1f}" x2="{sx(t):.1f}" y1="{ {50:20,100:40,150:60}[d]+4}" y2="70" stroke="{c}" stroke-width="2"/><text x="{sx(t)+8:.1f}" y="{ {50:20,100:40,150:60}[d]}" font-family="Inter,Arial" font-size="20" font-weight="600" fill="{c}">first ball at the {d} ft lane, {t:.2f} s</text>')
    for sft,lab in ((15,'5 yd'),(30,'10 yd'),(60,'20 yd'),(120,'40 yd')):
        t=row(50,sft,'fast')['t_cross']; g.append(f'<path d="M{sx(t):.1f} 98 l-10 18 h20 z" fill="{COOL}"/><text x="{sx(t):.1f}" y="134" text-anchor="middle" font-family="Inter,Arial" font-size="20" font-weight="600" fill="{COOL}">{lab}</text>')
    g.append('</svg>')
    head=''.join(f'<p style="width:170px;text-align:center;font-size:22px;font-weight:600;">{d} ft lane<br><span style="color:{RC[r]};">{r}/s</span></p>' for d in (50,100,150) for r in R7)
    body=''
    for sft,lab in ((15,'5 yd out of the box'),(30,'10 yd or more')):
        for nm,lb,col in RUN:
            cells=''.join(f'<p style="width:170px;text-align:center;font-family:Oswald,Arial,sans-serif;font-size:36px;font-weight:600;">{row(d,sft,nm)[r]*100:.0f}%</p>' for d in (50,100,150) for r in R7)
            body+=f'<div style="display:flex;align-items:center;margin-top:6px;"><p style="width:200px;font-size:22px;font-weight:600;color:{COOL if sft==15 else PAPER};">{lab if nm=="fast" else ""}</p><p style="width:200px;font-size:22px;color:{col};font-weight:600;">{lb}</p>{cells}</div>'
    w('stream-break',f'''<section id="stream-break" class="dark" data-transition="fade" style="padding-top:96px;">
<p class="eyebrow">Rate of fire · Off the break</p>
<h2>Off the break, the lane is full before you get there</h2>
<div class="fade" style="margin-top:12px;--i:1;"><p class="lbl">The race: first ball reaching each lane (shot at 0.5 s) vs a fast runner reaching 5, 10, 20, and 40 yd</p>{''.join(g)}</div>
<div class="rise" style="margin-top:8px;--i:2;"><div style="display:flex;"><p style="width:400px;"></p>{head}</div>{body}</div>
<p class="foot">Goldy’s break runner: 10 yd in 2.0 s, 20 yd in 3.0 s, 40 yd in 5.0 s (top speed 30 ft/s); medium and slow runners are 90% and 80% as fast at every moment. 5 yd out they’re still speeding up (21, 20, and 19 ft/s), so they block the line longer. Perfect stream, body 15 by 18 inches, 3 g at 290 fps.</p>
</section>''')
if __name__=='__main__':
    balls_air(); gaps(); how(); run()
    run('150','stream-run-150','At 150 ft the lane closes even sooner','The ball is slower out here, so it spends longer crossing the body. Only the fast sprinter has a chance at 15.4.')
    brk()
