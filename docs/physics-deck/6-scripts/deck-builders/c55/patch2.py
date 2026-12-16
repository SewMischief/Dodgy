import re,json
exec(open('/tmp/g35/patch1.py').read().split('# ---- paint-wind')[0])
def smooth(q):
    o=f'M{q[0][0]:.1f} {q[0][1]:.1f}'
    for i in range(len(q)-1):
        p0=q[max(i-1,0)];p1=q[i];p2=q[i+1];p3=q[min(i+2,len(q)-1)]
        o+=f' C{p1[0]+(p2[0]-p0[0])/6:.1f} {p1[1]+(p2[1]-p0[1])/6:.1f} {p2[0]-(p3[0]-p1[0])/6:.1f} {p2[1]-(p3[1]-p1[1])/6:.1f} {p2[0]:.1f} {p2[1]:.1f}'
    return o
O=json.load(open('/tmp/g35/old/paint3.json'))['green']
W_,H_=1100,564; sx=lambda x:x/150*W_; sy=lambda v:H_-(v-40)/(300-40)*H_
s=spec(rd('paint-speed'))
oldp=smooth([(sx(x),sy(v)) for x,v in O['along']]); newp=smooth([(sx(x),sy(v)) for x,v in G['along']])
m=list(re.finditer(r'<path d="([^"]*)"([^>]*stroke="#39FF14")',s)); assert len(m)==1,len(m); print('old path end',m[0].group(1)[-30:],'| first',m[0].group(1)[:40],'| mine',oldp[:40])
s=s[:m[0].start(1)]+newp+s[m[0].end(1):]
v150=G['along'][-1][1]; cy=sy(v150)
s=rep(s,'<circle cx="1100.0" cy="344.9" r="10" fill="#0C1A14" stroke="#39FF14"',f'<circle cx="1100.0" cy="{cy:.1f}" r="10" fill="#0C1A14" stroke="#39FF14"')
s=rep(s,'left:1232px;top:325px;font-size:30px;font-weight:600;color:#39FF14;white-space:nowrap;">141 fps',f'left:1232px;top:{cy-20:.0f}px;font-size:30px;font-weight:600;color:#39FF14;white-space:nowrap;">{v150:.0f} fps')
r=v150/R['along'][-1][1]; print('speed ratio',r)
s=rep(s,'>2.9×<',f'>{r:.1f}×<')
s=rep(s,'green arrives at 141 fps, red at 48.',f'green arrives at {v150:.0f} fps, red at 48.')
s=rep(s,'still 141 fps at 150 feet',f'still {v150:.0f} fps at 150 feet')
s=rep(s,'Green is going almost three times as fast at the end.','Green is going more than two and a half times as fast at the end.')
s=re.sub(r'aria-label="Speed along a 150 foot shot for three paintballs: green from 300 to \d+',f'aria-label="Speed along a 150 foot shot for three paintballs: green from 300 to {v150:.0f}',s)
wr('paint-speed',s); print('speed ok')
# ---- paint-bounce (C54 layout): X=d*1000/300, Y=564-v*1.88
T=json.load(open('/tmp/g35/new/three3.json'))['balls']['green']['curve']; TO=json.load(open('/tmp/g35/old/three3.json'))['balls']['green']['curve']
s=rd('paint-bounce'); X=lambda d:d*1000/300; Y=lambda v:564-v*1.88
i=s.index('stroke="#39FF14" stroke-width="7"'); j=s.rindex('<path d="',0,i)
s=s[:j]+f'<path d="{smooth([(X(d),Y(v)) for d,v in T])}" fill="none" '+s[s.index('stroke="#39FF14" stroke-width="7"'):]
Gd=json.load(open('/tmp/g35/new/paint3.json'))['green']['dist']
for d,old in ((100,181.2),(150,141.0),(50,233.2)):
    oy=f'cx="{X(d):.1f}" cy="{Y(old):.1f}" r="9" fill="#39FF14"'; s=rep(s,oy,f'cx="{X(d):.1f}" cy="{Y(Gd[str(d)]["fps"]):.1f}" r="9" fill="#39FF14"')
for d,old in ((100,181.2),(150,141.0)):
    m=re.search(r'top:(\d+)px;width:120px;text-align:center;font-size:24px;font-weight:600;color:#39FF14;">'+f'{old:.0f} fps',s)
    s=s[:m.start()]+f'top:{Y(Gd[str(d)]["fps"])-50:.0f}px;width:120px;text-align:center;font-size:24px;font-weight:600;color:#39FF14;">{Gd[str(d)]["fps"]:.0f} fps'+s[m.end():]
bar=G['barrel_ftlb']; rows=[('300 fps · 12.3 ft·lb · 16.7 J',f'300 fps · {bar:.1f} ft·lb · {bar/0.737562:.1f} J')]
for d,o in (('50','233 fps · 7.5 ft·lb · 10.1 J'),('100','181 fps · 4.5 ft·lb · 6.1 J'),('150','141 fps · 2.7 ft·lb · 3.7 J')):
    r_=Gd[d]; rows.append((o,f'{r_["fps"]:.0f} fps · {r_["ftlb"]:.1f} ft·lb · {r_["ftlb"]/0.737562:.1f} J'))
for a,b in rows: s=rep(s,a,b)
s=spec(s)
s=rep(s,'Out of the barrel, green carries 12.3 foot-pounds',f'Out of the barrel, green carries {bar:.1f} foot-pounds')
s=rep(s,'At 100 feet: green still has 181 fps and 4.5 foot-pounds.',f'At 100 feet: green still has {Gd["100"]["fps"]:.0f} fps and {Gd["100"]["ftlb"]:.1f} foot-pounds.')
s=rep(s,'At 150 feet, green arrives at 141 fps with 2.7 foot-pounds.',f'At 150 feet, green arrives at {Gd["150"]["fps"]:.0f} fps with {Gd["150"]["ftlb"]:.1f} foot-pounds.')
s=re.sub(r'At 150 feet: green \d+ fps',f'At 150 feet: green {Gd["150"]["fps"]:.0f} fps',s)
wr('paint-bounce',s); print('bounce ok', T[-1])
