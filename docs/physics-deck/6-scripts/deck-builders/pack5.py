# Build review-package-v5 (Dec 12-13, 2026). Run from /tmp/deckwork after the deck pipeline and `node onehi.js <all ids>`.
# Inputs: regenerated data in /tmp/cdfix/new (after C37), /tmp/v5, /tmp/v6, /tmp/v4, /tmp/red; deck in /home/user/deck; pictures in /tmp/pvhi.
import os, shutil, json, csv, re, string, glob, zipfile, html
from html.parser import HTMLParser
from PIL import Image, ImageDraw, ImageFont
PD='/mnt/project-files/physics-deck'; OLD=f'{PD}/review-package-v4.1'; OUT=f'{PD}/review-package-'+os.environ.get('PKG','v5')
N='/tmp/cdfix/new'; DECK='/home/user/deck/project'; SM=f'{PD}/source/shot-math'; SRC=f'{PD}/source'
if os.path.exists(OUT): shutil.rmtree(OUT)
shutil.copytree(OLD,OUT,ignore=shutil.ignore_patterns('5-deck-text-and-pictures','6-scripts'))
D1=f'{OUT}/1-shot-data'
# --- regenerated v3/v4 data (C37 drag-fit fix)
for f in ('1-shot-numbers.csv','2-shot-arcs.csv','3-wind-5mph.csv','7-break-or-bounce.csv'): shutil.copy(f'{N}/b3/{f}',D1)
for f in ('4-aim-and-spread.csv','5-cause-and-effect-150ft.csv','8-three-balls-cause-effect-150ft.csv','9-bad-day-steps.csv','bad-day-v3.json','paint3.json'): shutil.copy(f'{N}/d3/{f}',D1)
shutil.copy(f'{N}/t3/key-numbers-v3.csv',f'{D1}/8-three-balls-key-numbers.csv'); shutil.copy(f'{N}/t3/three3.json',f'{D1}/8-three-balls-curves.json')
X=json.load(open(f'{N}/x4/extras4.json')); shutil.copy(f'{N}/x4/extras4.json',f'{D1}/10-extras.json')
def wcsv(name,h,rows):
    with open(f'{D1}/{name}','w',newline='') as fh: w=csv.writer(fh); w.writerow(h); w.writerows(rows)
wcsv('10-high-lobs.csv','tilt_deg,peak_ft,peak_at_ft,lands_ft,hang_s,lands_fps,falls_at_deg,passes_3.5ft_down_at_ft'.split(','),
     [[f"{l['a']:.2f}" if l['a']<89 else f"{X['land6_deg']:.2f}",f"{l['peak']:.2f}",f"{l['peak_x']:.1f}",f"{l['land_x']:.2f}",f"{l['hang']:.3f}",f"{l['land_fps']:.1f}",f"{l['fall_deg']:.1f}",f"{(l['down35'][0] if isinstance(l['down35'],list) else l['down35']):.1f}"] for l in X['lobs']])
wcsv('11-lead-runner.csv','target_ft,flight_s,runner_moves_ft_30fps,at_20fps,at_10fps'.split(','),[[r['d'],f"{r['t']:.4f}",f"{r['lead_ft_30fps']:.2f}",f"{r['lead_ft_20fps']:.2f}",f"{r['lead_ft_10fps']:.2f}"] for r in X['lead']])
wcsv('12-chrono-swing.csv','target_ft,minus10fps_in,minus5fps_in,plus5fps_in,plus10fps_in,note'.split(','),[[r['d'],f"{r['-10']:.2f}",f"{r['-5']:.2f}",f"{r['+5']:.2f}",f"{r['+10']:.2f}",'aimed for 290 fps; + = high'] for r in X['swing']])
wcsv('13-weather.csv','field,air_F,elev_ft,air_density_kg_m3,k_per_ft,drag_vs_70F_sea,flight_150ft_s,arrives_150ft_fps,aim_150ft_deg,miss_with_70F_sea_aim_in,first_under_80fps_ft'.split(','),
     [[r['name'],r['TF'],r['elev'],f"{r['rho']:.4f}",f"{r['k']:.6f}",f"{r['drag_vs_mild']*100:+.1f}%",f"{r['t150']:.4f}",f"{r['fps150']:.2f}",f"{r['aim150']:.3f}",f"{r['off_in_mild_aim']:.2f}",f"{r['x80']:.0f}"] for r in X['weather']])
# --- v5 data
R=json.load(open('/tmp/v5/data5.json')); S=json.load(open('/tmp/v6/stream6.json')); BR=json.load(open('/tmp/v6/break7.json'))
os.remove(f'{D1}/14-balls-in-air.csv')
wcsv('14-balls-in-air.csv','target_ft,flight_s,balls_per_s,balls_in_air_avg,time_gap_ms,space_gap_at_target_ft'.split(','),
     [[d,f"{S['ball'][str(d)]['t']:.4f}",g['rate'],f"{g[f'inair{d}']:.2f}",f"{g['gap_s']*1000:.1f}",f"{g[f'at{d}_ft']:.2f}"] for d in (50,100,150) for g in S['gaps']])
rows=[]
for key,c in R['cond'].items():
    for d in c['d']:
        v=c['d'][d]; rows.append([key,c['label'],f"{c['k']:.6f}",d,f"{v['miss_in']:+.2f}",f"{v['t']:.4f}",f"{v['fps']:.2f}",f"{c['x80']:.0f}"])
wcsv('15-air-one-variable.csv','case,label,k_per_ft,target_ft,miss_vs_70F_sea_calm_aim_in,flight_s,arrives_fps,first_under_80fps_ft'.split(','),rows)
rows=[]
for k,c in S['cross'].items():
    x,run=k.split('_')
    for bps,p in c['p'].items(): rows.append([x,run,f"{c['window_s']:.4f}",f"{c['never_through_bps']:.1f}",bps,f"{p['exact']*100:.1f}",f"{p['sim']*100:.1f}"])
wcsv('16-rate-of-fire-crossing.csv','lane_ft,runner,window_s,never_through_above_bps,balls_per_s,chance_through_pct,monte_carlo_pct'.split(','),rows)
wcsv('17-off-the-break.csv','lane_ft,ran_ft,runner,t_cross_s,speed_fps,window_s,first_ball_s,chance_10bps_pct,chance_10.5bps_pct,chance_15.4bps_pct'.split(','),
     [[r['lane_ft'],r['ran_ft'],r['runner'],f"{r['t_cross']:.3f}",f"{r['speed']:.2f}",f"{r['window']:.4f}",f"{r['first_ball']:.3f}",f"{r['10']*100:.1f}",f"{r['10.5']*100:.1f}",f"{r['15.4']*100:.1f}"] for r in BR])
for f in ('data5.json','stream6.json','break7.json','checker7.json'): shutil.copy(f'/tmp/v{5 if f=="data5.json" else 6}/{f}',f'{D1}/v5-{f}')
# --- spreadsheet: one sheet per CSV
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
os.remove(f'{D1}/shot-data-v3.xlsx'); wb=Workbook(); ws=wb.active; ws.title='Read me'
for l in open(f'{D1}/README.txt').read().splitlines(): ws.append([l])
for f in sorted(glob.glob(f'{D1}/*.csv'),key=lambda p:int(os.path.basename(p).split('-')[0])):
    s=wb.create_sheet(os.path.basename(f)[:-4][:31])
    for i,row in enumerate(csv.reader(open(f))):
        s.append([(float(v) if i and re.fullmatch(r'[-+]?\d+(\.\d+)?',v) else v) for v in row])
    for c in s[1]: c.font=Font(bold=True,color='FFFFFF'); c.fill=PatternFill('solid',fgColor='0E2818')
    s.freeze_panes='A2'
wb.save(f'{D1}/shot-data-v5.xlsx')
# --- checker comparison
os.makedirs(f'{OUT}/2-checker-compare',exist_ok=True)
for f in ('compare7.csv','compare7.json'): shutil.copy(f'{PD}/v5/checker-compare/{f}',f'{OUT}/2-checker-compare/')
# --- deck pictures, slide text, talking notes
P5=f'{OUT}/5-deck-text-and-pictures'; os.makedirs(P5)
ids=json.load(open(f'{DECK}/deck.json'))['order']; FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
class TP(HTMLParser):
    def __init__(s): super().__init__(); s.t=[]; s.n=[]; s.skip=0; s.a=0
    def handle_starttag(s,t,a):
        if t in ('style','script'): s.skip+=1
        if t=='aside': s.a+=1
    def handle_endtag(s,t):
        if t in ('style','script'): s.skip-=1
        if t=='aside': s.a-=1
    def handle_data(s,d):
        if s.skip or not d.strip(): return
        (s.n if s.a else s.t).append(d.strip())
st=['# Every word on every slide (v5)\n']; tn=['# Talking notes (v5)\n']
for i,id in enumerate(ids):
    L=string.ascii_uppercase[i] if i<26 else ('A'if i<52 else 'B')+string.ascii_uppercase[i%26]
    src=open(f'{DECK}/slides/{id}.html').read(); p=TP(); p.feed(src)
    h=re.search(r'<h[12][^>]*>(.*?)</h[12]>',src,re.S); cap=html.unescape(re.sub('<[^>]+>','',h.group(1)).strip()) if h else id
    st.append(f'\n## {i+1}. {cap} (`{id}`, picture {L})\n\n'+' | '.join(p.t)+'\n'); tn.append(f'\n## {i+1}. {cap}\n\n'+'\n'.join(p.n)+'\n')
    im=Image.open(f'/tmp/pvhi/prev-{id}.png').convert('RGB').resize((1920,1080),Image.LANCZOS)
    B=40; CH=130; c=Image.new('RGB',(1920+2*B,1080+B+CH),'#0E2818'); c.paste(im,(B,B)); d=ImageDraw.Draw(c)
    f=ImageFont.truetype(FB,52); y=1080+B+CH//2; wb_=80 if len(L)==1 else 116
    d.ellipse((B,y-40,B+wb_,y+40),fill='#F2EEE6'); d.text((B+wb_//2,y),L,font=f,fill='#0E2818',anchor='mm')
    d.text((B+wb_+30,y),f'Slide {i+1}: {cap}'[:70],font=f,fill='white',anchor='lm')
    c.save(f'{P5}/{L}-{i+1:02d}-{id}.jpg',quality=80,optimize=True)
open(f'{P5}/slide-text.md','w').write(''.join(st)); open(f'{P5}/talking-notes.md','w').write(''.join(tn))
# --- scripts
S6=f'{OUT}/6-scripts'; shutil.copytree(f'{OLD}/6-scripts/dead-zone',f'{S6}/dead-zone')
os.makedirs(f'{S6}/shot-math'); os.makedirs(f'{S6}/deck-builders')
for f in glob.glob(f'{SM}/*.py'): shutil.copy(f,f'{S6}/shot-math/')
for f in ['v5a.py','v5b.py','v5c.py','v5d.py','v5e.py','v5f.py','v5g.py','v5h.py','v5i.py','notes3.py','notes5patch.py','slides4.py','build4_4.py','one.js','onehi.js','pack5.py']:
    if os.path.exists(f'{SRC}/{f}'): shutil.copy(f'{SRC}/{f}',f'{S6}/deck-builders/')
shutil.copy(f'{PD}/CHANGES-since-v1.md',OUT)
# after v5: fun pages data, animation clips and their source
if os.path.exists('/tmp/v8/hitself.json'): shutil.copy('/tmp/v8/hitself.json',f'{D1}/v5-hitself.json')
A7=f'{OUT}/7-animations'; os.makedirs(A7,exist_ok=True)
for f in glob.glob(f'{PD}/v5/anim/*'): shutil.copy(f,A7)
shutil.copy(f'{SRC}/anim/examples.py',A7)
if os.path.exists(f'{PD}/FUN-SLIDE-IDEAS.md'): shutil.copy(f'{PD}/FUN-SLIDE-IDEAS.md',OUT)
print('built',OUT)
