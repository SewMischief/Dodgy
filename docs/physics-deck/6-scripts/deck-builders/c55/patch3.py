import re,json,math
exec(open('/tmp/g35/patch1.py').read().split('# ---- paint-wind')[0])
S=json.load(open('/tmp/g35/new/bad-day-v3.json'))['steps']; g=S[0]['d']['150']; gx80=S[0]['x80']
tg=g['t']; gf=g['fps']; ge=g['ftlb']
xs={'bad-1':134.3,'bad-2':125.6,'bad-3':118.5,'bad-4':110.3}
ang=math.radians(180-gf/300*180); nx,ny=150+128*math.cos(ang),150-128*math.sin(ang)
lit=round(ge/0.25)
def common(s):
    s=rep(s,'<line x1="150" y1="150" x2="137.9" y2="22.6" stroke="#39FF14"',f'<line x1="150" y1="150" x2="{nx:.1f}" y2="{ny:.1f}" stroke="#39FF14"')
    big='font-family:Oswald,Arial,sans-serif;font-size:48px;font-weight:600;color:#39FF14;line-height:1;">'
    s=rep(s,big+'141<',big+f'{gf:.0f}<'); s=rep(s,big+'2.7<',big+f'{ge:.1f}<'); s=rep(s,big+'270<',big+f'{gx80:.0f}<')
    s=rep(s,'top:8px;width:396px;height:22px;border-radius:11px;background:#39FF14;',f'top:8px;width:{gx80/300*440:.0f}px;height:22px;border-radius:11px;background:#39FF14;')
    m=re.search(r'(<div style="display:flex;gap:4px;padding:6px;border:3px solid #39FF14;border-radius:10px;width:max-content;">)((?:<div style="width:22px;height:56px;border-radius:4px;background:#[0-9A-F]+;"></div>)+)',s)
    n=m.group(2).count('<div'); assert n==12
    blk=''.join(f'<div style="width:22px;height:56px;border-radius:4px;background:{"#39FF14" if i<lit else "#132A20"};"></div>' for i in range(12))
    return s[:m.start(2)]+blk+s[m.end(2):]
s=spec(common(rd('bad-0')))
s=rep(s,'Green covers 150 ft in 0.75 s.',f'Green covers 150 ft in {tg:.2f} s.')
s=rep(s,'At 150 feet: 0.75 seconds, 141 fps, 2.7 foot-pounds. It stays over 80 fps out to 270 feet.',f'At 150 feet: {tg:.2f} seconds, {gf:.0f} fps, {ge:.1f} foot-pounds. It stays over 80 fps out to {gx80:.0f} feet.')
wr('bad-0',s)
old_behind={'bad-1':21,'bad-2':29,'bad-3':36,'bad-4':43}
for f,x in xs.items():
    s=common(rd(f)); cx=40+x/150*1544; b=round(150-x)
    m=re.search(r'<circle cx="([\d.]+)" cy="85" r="24" fill="#FF7A1F"/>',s); s=s[:m.start(1)]+f'{cx:.1f}'+s[m.end(1):]
    m=re.search(r'<line x1="([\d.]+)" x2="1554.0" y1="40" y2="40" stroke="#FF7A1F"',s); s=s[:m.start(1)]+f'{cx+26:.1f}'+s[m.end(1):]
    m=re.search(r'<text x="([\d.]+)" y="28" text-anchor="middle"[^>]*>(\d+) ft behind</text>',s)
    s=s[:m.start(1)]+f'{(cx+26+1554)/2:.1f}'+s[m.end(1):m.start(2)]+str(b)+s[m.end(2):]
    o=old_behind[f]
    s=rep(s,f'When green lands at 0.75 s, the bad-day ball is still {o} ft short.',f'When green lands at {tg:.2f} s, the bad-day ball is still {b} ft short.')
    s=s.replace(f'still {o} feet out',f'still {b} feet out').replace(f"Now it's {o} feet behind",f"Now it's {b} feet behind").replace(f'\n{o} feet behind.',f'\n{b} feet behind.')
    if f=='bad-1': s=rep(s,'and energy drops by almost three-quarters','and energy drops by more than half')
    wr(f,s); print(f,b)
# bad-final
R=S[4]['d']['150']; s=spec(rd('bad-final')); cx=40+110.3/150*1544
m=re.search(r'<circle cx="([\d.]+)" cy="53" r="22" fill="#FF2A2A"/><text x="([\d.]+)"',s)
s=s[:m.start(1)]+f'{cx:.1f}'+s[m.end(1):m.start(2)]+f'{cx-34:.1f}'+s[m.end(2):]
s=rep(s,'>red at 0.75 s<',f'>red at {tg:.2f} s<')
for a,b in (('0.75','%.2f'%tg),('141','%.0f'%gf),('2.7','%.1f'%ge)):
    big='font-size:64px;font-weight:600;color:#39FF14;line-height:1;">'; s=rep(s,big+a+'<',big+b+'<')
gd=g['cross10_in']/12; s=rep(s,'Green drifts 3.6 ft.',f'Green drifts {gd:.1f} ft.')
tr=R['t']/tg; er=ge/R['ftlb']; print('final',tr,er,gd)
s=rep(s,'The red shot takes 2.0× as long, hits with 14× less energy',f'The red shot takes {tr:.1f}× as long, hits with {er:.0f}× less energy')
s=rep(s,'Green, good paint on a good day: 0.75 seconds, 141 fps, 2.7 foot-pounds, breaks out to 270 feet.',f'Green, good paint on a good day: {tg:.2f} seconds, {gf:.0f} fps, {ge:.1f} foot-pounds, breaks out to {gx80:.0f} feet.')
s=rep(s,'green, about 3 and a half.','green, about 4.')
s=rep(s,'Fourteen times less energy.','Ten times less energy.')
wr('bad-final',s)
