import re,json
P='/home/user/deck/project/slides/'
def rd(f): return open(P+f+'.html').read()
def wr(f,s): open(P+f+'.html','w').write(s)
def rep(s,a,b,n=1):
    c=s.count(a); assert c==n,(a,c); return s.replace(a,b)
N=json.load(open('/tmp/g35/new/paint3.json')); G=N['green']; R=N['red']; W=N['white']
OLDSPEC=['4 g .690 at 300 fps','4 g .690, 300 fps','4 g, .690 paint at 300 fps','4 gram, .690 paint at 300','4 g .690','4 gram, .690']
def spec(s):
    for a,b in (('4 g .690','3.5 g .690'),('4 g, .690','3.5 g, .690'),('4 gram, .690','3.5 gram, .690'),('4 gram .690','3.5 gram .690')): s=s.replace(a,b)
    return s
# ---- paint-wind
s=spec(rd('paint-wind')); g=[G['dist'][d]['cross_in'] for d in ('50','75','100','125','150')]
bars=list(re.finditer(r'<div style="width:(\d+)px;height:18px;background:#39FF14;',s)); assert len(bars)==5
for m,v in sorted(zip(bars,g),key=lambda t:-t[0].start()): s=s[:m.start(1)]+str(round(v*205/21.85))+s[m.end(1):]
labs=list(re.finditer(r'(<p style="font-size:24px;font-weight:600;color:#39FF14;">)(\d+) inches',s)); assert len(labs)==5
for m,v in sorted(zip(labs,g),key=lambda t:-t[0].start()): s=s[:m.start(2)]+str(round(v))+s[m.end(2):]
s=rep(s,'green moves 22 inches','green moves 26 inches')
wr('paint-wind',s)
# ---- paint-cause
s=spec(rd('paint-cause')); ce=G['ce']; vals=[ce['cross5'],ce['tilt'],ce['heavier'],ce['drag10'],ce['head5'],ce['slower10']]
bars=list(re.finditer(r'<div style="width:(\d+)px;height:16px;background:#39FF14;',s)); assert len(bars)==6
labs=list(re.finditer(r'<p style="font-size:22px;color:#39FF14;"><b>(\d+) inches</b>',s)); assert len(labs)==6
ed=[(m.start(1),m.end(1),str(round(abs(v)*314/21.85))) for m,v in zip(bars,vals)]+[(m.start(1),m.end(1),str(round(abs(v)))) for m,v in zip(labs,vals)]
for a,b,t in sorted(ed,key=lambda e:-e[0]): s=s[:a]+t+s[b:]
s=rep(s,'Green shrugs most of those off: 6 inches or less.','Green shrugs most of those off: 8 inches or less.')
wr('paint-cause',s)
# ---- paint-impact
s=spec(rd('paint-impact'))
vals=[G['barrel_ftlb']]+[G['dist'][d]['ftlb'] for d in ('50','100','150')]
hs=list(re.finditer(r'<div style="width:56px;height:(\d+)px;margin-top:10px;background:#39FF14;',s)); assert len(hs)==4
fl=list(re.finditer(r'(color:#39FF14;">)(\d+\.\d)(</p>)',s)); assert len(fl)==4,len(fl)
js=list(re.finditer(r'(color:#39FF14;opacity:\.75;">)(\d+\.\d) J',s)); assert len(js)==4
ed=[(m.start(1),m.end(1),str(round(v*368/12.3339))) for m,v in zip(hs,vals)]+[(m.start(2),m.end(2),f'{v:.1f}') for m,v in zip(fl,vals)]+[(m.start(2),m.end(2),f'{v/0.737562:.1f}') for m,v in zip(js,vals)]
for a,b,t in sorted(ed,key=lambda e:-e[0]): s=s[:a]+t+s[b:]
ratio=G['dist']['150']['ftlb']/R['dist']['150']['ftlb']; print('impact ratio',ratio)
s=rep(s,'14× the hit at 150 ft',f'{ratio:.0f}× the hit at 150 ft')
s=rep(s,'green carries 12.3 foot-pounds',f'green carries {vals[0]:.1f} foot-pounds')
s=rep(s,'At 150 feet green still has 2.7.',f'At 150 feet green still has {vals[3]:.1f}.')
s=rep(s,'Fourteen times the hit.','Ten times the hit.' if round(ratio)==10 else f'{ratio:.0f} times the hit.')
wr('paint-impact',s)
# ---- paint-question
s=spec(rd('paint-question')); s=rep(s,'4 gram, .690 paint at 300','3.5 gram, .690 paint at 300') if '4 gram, .690 paint at 300' in s else s
wr('paint-question',s)
print('ok')
