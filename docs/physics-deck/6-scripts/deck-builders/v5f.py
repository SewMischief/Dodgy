# v5 part F: paint size vs weight (Goldy asked for the checker's .680 to .690 = +4.5% weight stat). Data /tmp/v6/checker7.json.
import json
from v5a import P,PAINT,PDK,COOL,PAPER,MIST,SOFT,TXT,w,ic
C=json.load(open('/tmp/v6/checker7.json')); W=C['wt690']; S=C['sens']
d=0.690/0.680-1; f=W['face']-1; v=W['ratio']-1
bars=[('Diameter','.680 to .690 inches',d,MIST),('Front face','what the air pushes on',f,COOL),('Weight','same shell and fill',v,PAINT)]
mx=0.05
rows=''.join(f'''<div class="rise" style="display:flex;align-items:center;gap:28px;margin-top:26px;--i:{i+2};"><div style="width:300px;"><p style="font-size:32px;font-weight:600;">{t}</p><p class="lbl">{s}</p></div>
<div style="width:{x/mx*760:.0f}px;height:44px;border-radius:0 22px 22px 0;background:{c};"></div><p style="font-family:Oswald,Arial,sans-serif;font-size:56px;font-weight:600;color:{c};">+{x*100:.1f}%</p></div>''' for i,(t,s,x,c) in enumerate(bars))
def sg(x): return ('+' if x>0 else '−')+f'{abs(x):.1f}'
w('paint-size',f'''<section id="paint-size" class="dark" data-transition="fade">
<p class="eyebrow">Paint · Size and weight</p>
<h2>A slightly bigger ball is a lot heavier</h2>
<p class="lede" style="width:1600px;margin-top:12px;">Going from .680 to .690 paint, with the same shell and fill, a 3 g ball becomes {W['g']:.2f} g. Weight grows with the cube of the size; the face the air pushes on only grows with the square.</p>
{rows}
<div class="rise" style="display:flex;gap:72px;margin-top:56px;--i:6;">
<div style="width:480px;"><p class="big paint" style="font-size:72px;">{sg(S['heavier1'])} fps</p><p class="lbl" style="margin-top:8px;">1% heavier, same size, at 150 ft</p></div>
<div style="width:480px;"><p class="big" style="font-size:72px;color:{COOL};">{sg(S['wider1_same_m'])} fps</p><p class="lbl" style="margin-top:8px;">1% wider, same weight: size hurts about twice as much as weight helps</p></div>
<div style="width:480px;"><p class="big" style="font-size:72px;">{sg(S['wider1_same_fill'])} fps</p><p class="lbl" style="margin-top:8px;">1% wider with the same fill: it flies like a 1% heavier ball</p></div></div>
<p class="foot">(0.690 ÷ 0.680)³ = {W['ratio']:.3f}; (0.690 ÷ 0.680)² = {W['face']:.3f}. Speed changes at 150 ft for 3 g .685 at 290 fps, aimed, 70°F sea level. Same numbers as the checker AI’s bundle.</p>
</section>''')
