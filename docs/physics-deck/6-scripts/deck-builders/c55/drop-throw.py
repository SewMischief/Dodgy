import json
D=json.load(open('/tmp/drop/drop.json'))
rows=[('Dropped from 4 ft','drop',D['drops']['4']),('Dropped from 10 ft','drop',D['drops']['10']),('Dropped off a 20 ft roof','drop',D['drops']['20']),('Falling as fast as it ever can','drop',D['terminal']),
('Thrown at the ground, 40 mph','throw',D['throws']['40']),('Thrown at the ground, 60 mph','throw',D['throws']['60']),('Thrown at the ground, 80 mph','throw',D['throws']['80']),
('Shot, arriving at 150 ft','shot',D['shots']['150']),('Shot, arriving at 100 ft','shot',D['shots']['100']),('Shot, arriving at 50 ft','shot',D['shots']['50']),('Shot, leaving the barrel','shot',D['barrel'])]
C={'drop':'#6CC3F0','throw':'#F2EEE6','shot':'#FF7A1F'}
S=2.9; X0=520; rh=44
band=f'<div style="position:absolute;left:{X0+146.3*S:.0f}px;top:0;width:{(168.7-146.3)*S:.0f}px;height:{len(rows)*rh+10}px;background:#F2EEE6;opacity:.08;"></div><p class="lbl" style="position:absolute;left:{X0+146.3*S-40:.0f}px;top:-30px;width:{(168.7-146.3)*S+80:.0f}px;text-align:center;font-size:18px;white-space:nowrap;">ASTM break test</p>'
ticks=''.join(f'<div style="position:absolute;left:{X0+v*S:.0f}px;top:0;width:2px;height:{len(rows)*rh}px;background:#F2EEE6;opacity:.1;"></div><p class="lbl" style="position:absolute;left:{X0+v*S-40:.0f}px;top:{len(rows)*rh+32}px;width:80px;text-align:center;font-size:20px;">{v} fps</p>' for v in (0,100,200,300))
body=''
for i,(lab,g,r) in enumerate(rows):
    y=i*rh+(14 if i>=4 else 0)+(14 if i>=7 else 0); w=max(3,r['v']*S)
    e=r['ftlb']; ef=f'{e:.2f}' if e<1 else f'{e:.1f}'; j=e/0.737562; jf=f'{j:.2f}' if j<1 else f'{j:.1f}'
    body+=f'<p style="position:absolute;left:0;top:{y+4}px;width:{X0-24}px;text-align:right;font-size:23px;font-weight:600;color:{C[g]};">{lab}</p>'
    body+=f'<div style="position:absolute;left:{X0}px;top:{y+6}px;width:{w:.0f}px;height:26px;border-radius:0 8px 8px 0;background:{C[g]};"></div>'
    body+=f'<p style="position:absolute;left:{X0+w+14:.0f}px;top:{y+6}px;font-size:22px;white-space:nowrap;"><b>{r["v"]:.0f} fps</b> <span class="lbl" style="font-size:20px;">· {ef} ft·lb · {jf} J · {r["lbf"]:.0f} lb</span></p>'
d=D['drops']; s=D['shots']
html=f'''<section id="drop-throw" class="dark" data-transition="fade">
<p class="eyebrow">Impact · Testing paint by hand</p>
<h2>Drop it, throw it, shoot it</h2>
<p class="lede" style="width:1600px;margin-top:6px;">Dropping paint to see if it breaks is a gentle test: from 10 ft it has 1/16 the energy of a shot at 150 ft.</p>
<div class="fade" style="position:relative;width:1680px;height:{len(rows)*rh+28+70}px;margin-top:50px;--i:1;">{band}{ticks}{body}</div>
<p class="foot">Same ball every row: 3 g .685, 70°F, sea level, with air drag. Throws are straight down from 5 ft. Shots are 290 fps, aimed at a 3.5 ft target from a 5 ft shooting height. Bars are true to scale in fps. Force is the average push if the ball squashes 1/3 in as it stops (a guess; real breaks vary). ASTM break test speeds from our model.</p>
<aside>How do you test paint? Most people drop it, or throw it at the ground.
Here's how gentle that is. Dropped from 4 feet, a ball lands at 16 fps with about three hundredths of a foot-pound. Even off a 20 foot roof it's only 33 fps. And no matter how high you drop it, air drag caps it at about 67 fps.
A hard throw at the ground does better: 80 mph lands at about 115 fps, with 1.3 foot-pounds. That's like a shot arriving a bit past 100 feet.
A real shot leaves at 290 fps with 8.6 foot-pounds, and still has a full foot-pound at 150 feet.
And the paint standard's own break test is shot at 80 feet, hitting at about 146 to 169 fps. So if a ball survives a drop, that tells you almost nothing. If it survives a hard throw, now you're learning something.</aside>
</section>'''
open('/home/user/deck/project/slides/drop-throw.html','w').write(html)
print(D['shots']['150']['ftlb']/D['drops']['10']['ftlb'])
