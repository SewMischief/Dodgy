# Snake-beam dead zone slide (side view), v4.1: one 5 ft shooting height (Goldy, Dec 12, 2:05 PM PT). Model: shot-math/snake3.py.
import sys,json
sys.path.insert(0,'/mnt/project-files/physics-deck/source/shot-math')
from snake3 import dead,DEPTH
P='/home/user/deck/project/slides/'
B=int(sys.argv[1]) if len(sys.argv)>1 else 30; SID='snake-dead' if B==30 else f'snake-{B}'; H0=5.0; T=16/12; BK=B+DEPTH
d,a,p=dead(B,H0,tgt=T)
TAB={int(b):v[1] for b,v in json.load(open('/tmp/v3/snake.json'))['table'].items()}  # 5 ft 0 in column from snake3.py
W,H=1180,420; XM=50; YM=7; OR='#FF7A1F'
ax=lambda x:x/XM*W; ay=lambda y:H-y/YM*H
def pth(p,xend):
    q=[(x,y) for x,y in p if x<=xend]; q=q[::40]+q[-1:]
    return 'M'+' L'.join(f'{ax(x):.1f} {ay(y):.1f}' for x,y in q)
def area(p,xa,xb):
    q=[(x,y) for x,y in p if xa<=x<=xb][::40]
    return f'M{ax(xa):.1f} {ay(0):.1f} '+' '.join(f'L{ax(x):.1f} {ay(y):.1f}' for x,y in q)+f' L{ax(xb):.1f} {ay(T):.1f} L{ax(xb):.1f} {ay(0):.1f} Z'
g=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" style="width:{W}px;height:{H}px;overflow:visible" aria-label="Side view: a snake beam 2.5 ft tall and 2.3 ft deep, its front face {B} ft from the shooter. From a 5 ft shooting height, the lowest shot that clears it comes back down to 16 in high {d:.1f} ft behind its back face.">']
g.append(f'<path d="{area(p,BK,BK+d)}" fill="{OR}" fill-opacity="0.22"/>')
g.append(f'<line x1="0" x2="{W}" y1="{ay(T):.1f}" y2="{ay(T):.1f}" stroke="#B7C8BE" stroke-opacity="0.6" stroke-width="2" stroke-dasharray="4 10" stroke-linecap="round"/>')
g.append(f'<line x1="0" x2="{W}" y1="{ay(0):.1f}" y2="{ay(0):.1f}" stroke="#4A5A50" stroke-width="3"/>')
g.append(f'<rect x="{ax(B):.1f}" y="{ay(2.5):.1f}" width="{ax(DEPTH):.1f}" height="{ay(0)-ay(2.5):.1f}" rx="10" fill="#B7C8BE"/>')
g.append(f'<path d="{pth(p,BK+d)}" fill="none" stroke="{OR}" stroke-width="6" stroke-linecap="round"/>')
g.append(f'<circle cx="0" cy="{ay(H0):.1f}" r="10" fill="{OR}"/><circle cx="{ax(BK+d):.1f}" cy="{ay(T):.1f}" r="10" fill="#0C1A14" stroke="{OR}" stroke-width="5"/></svg>')
L=110
lab=[f'<p class="lbl" style="position:absolute;left:{L-110}px;top:{ay(H0)-18:.0f}px;width:94px;text-align:right;color:{OR};font-weight:600;">5 ft</p>',
 f'<p class="lbl" style="position:absolute;left:{L-110}px;top:{ay(T)-16:.0f}px;width:94px;text-align:right;">16 in</p>',
 f'<p class="lbl" style="position:absolute;left:{L+ax(B)-252:.0f}px;top:{H+12}px;width:240px;text-align:right;">Snake beam, 2&#8242;6&#8243; tall<br>front face {B} ft out</p>',
 f'<p style="position:absolute;left:{L+ax(BK)+4:.0f}px;top:{H+12}px;font-size:26px;font-weight:600;color:#F2EEE6;white-space:nowrap;">&#8592; Dead zone &#8594;</p>',
 f'<p style="position:absolute;left:{L+ax(BK+d)-80:.0f}px;top:{ay(T)-66:.0f}px;width:160px;text-align:center;font-size:30px;font-weight:600;color:{OR};">{d:.1f} ft</p>',
 f'<p class="lbl" style="position:absolute;left:{L+ax(2):.0f}px;top:{ay(7.2):.0f}px;width:520px;">Lowest shot that clears the beam, from a 5 ft shooting height</p>']
nums=''.join(f'<p style="margin:0;font-size:32px;display:grid;grid-template-columns:120px 120px;{"color:"+OR+";" if b==B else ""}"><b style="color:{OR if b==B else "#F2EEE6"};">{b} ft</b><span>{v:.1f} ft</span></p>' for b,v in TAB.items())
html=f'''<section id="{SID}" class="dark" data-transition="fade">
<p class="eyebrow">Blind zones · Snake beam {B} ft out</p>
<h2>The farther the beam, the bigger its dead zone</h2>
<div style="display:flex;gap:24px;margin-top:64px;flex:1;">
<div class="fade" style="position:relative;width:{W+L}px;height:{H+80}px;--i:1;">
<div style="position:absolute;left:{L}px;top:0;">{''.join(g)}</div>
{''.join(lab)}
</div>
<div class="rise" style="display:flex;flex-direction:column;gap:14px;width:400px;--i:2;">
<p style="font-size:28px;font-weight:600;">Beam distance vs dead zone</p>
<p class="lbl" style="margin-top:-6px;">5 ft shooting height</p>
<div style="display:flex;flex-direction:column;gap:10px;margin-top:10px;">{nums}</div>
</div>
</div>
<p class="foot">Feet behind the beam’s back face (beam 2.3 ft deep) where the lowest shot that clears its whole top first drops to 16 in, a player lying down in gear. 3 g at 290 fps from a 5 ft shooting height; 3 to 3.5 g at 260 to 300 fps changes it by about a foot at 40 ft. Height stretched about 2.3×.</p>
</section>'''
open(P+SID+'.html','w').write(html); print(B,round(d,1))
