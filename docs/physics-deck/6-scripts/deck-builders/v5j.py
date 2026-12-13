# C46 (Goldy, Dec 12, 7:04 PM PT): add joules next to ft·lb on the impact slides (impact, paint-impact).
import re,json,sys
sys.path.insert(0,'/mnt/project-files/physics-deck/source/shot-math')
from model3 import kball,aim,fly,energy
P='/home/user/deck/project/slides/'
J=1/0.737562
# impact: 3 g, 290 fps, aimed shots
k=kball(3.0,0.685); E=[energy(3,290)]
for d in (50,75,100,125,150):
    a=aim(290,k,d); E.append(energy(3,fly(290,k,a,d)['v']))
t=open(P+'impact.html').read()
old='<p class="lbl" style="margin-bottom:12px;">ft·lb</p>'
assert t.count(old)==6
for e in E:
    t=t.replace(old,f'<p class="lbl" style="margin-bottom:12px;">ft·lb · {e*J:.1f} J</p>',1)
t=t.replace('<p class="foot">Energy (ft·lb) and average force','<p class="foot">Energy (ft·lb and joules) and average force')
open(P+'impact.html','w').write(t)
print('impact J',[round(e*J,2) for e in E])
# paint-impact: three balls, J under each number, bars scaled 0.92 to make room
D=json.load(open('/tmp/v3/paint3.json'))
t=open(P+'paint-impact.html').read()
pat=re.compile(r'(<p style="font-family:Oswald,Arial,sans-serif;font-size:(?:34|30)px;font-weight:600;line-height:1;color:(#[0-9A-F]{6});">)([0-9.]+)(</p><div style="width:56px;height:)(\d+)(px;)')
vals=[]
for key in (None,'50','100','150'):
    for n in ('green','white','red'):
        vals.append(D[n]['barrel_ftlb'] if key is None else D[n]['dist'][key]['ftlb'])
it=iter(vals); seen=[]
def rep(m):
    e=next(it); assert f'{e:.1f}'==m.group(3),(e,m.group(3)); seen.append(round(e*J,2))
    return f'{m.group(1)}{m.group(3)}</p><p style="font-size:20px;font-weight:600;line-height:1;margin-top:6px;color:{m.group(2)};opacity:.75;">{e*J:.1f} J</p>{m.group(4)}{max(3,round(int(m.group(5))*0.92))}{m.group(6)}'
t,n=pat.subn(rep,t); assert n==12,n
t=t.replace('Energy in ft·lb, each bar labeled','Energy in ft·lb (joules under each number), each bar labeled')
open(P+'paint-impact.html','w').write(t); print('paint-impact J',seen)
