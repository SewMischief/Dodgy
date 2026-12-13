import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt, json, glob, os, csv
from plot import frame
D=[]
for f in glob.glob('wind_*.json'): D+=json.load(open(f))
WC={'none':('#111827','no wind'),'tail':('#16a34a','tailwind'),'head':('#dc2626','headwind'),'left':('#2563eb','wind from right'),'right':('#f59e0b','wind from left')}
X=(-42,42); Y=(-16,14); OUT='/tmp/windrun/22-wind-frames/'; os.makedirs(OUT,exist_ok=True)
def size(lbf): return lbf*4.0
for m in (3.0,3.5):
  for v in (260,270,280,290,300):
    for d in (50,75,100,125,150):
      rs={r['wind']:r for r in D if r['d']==d and r['m']==m and r['v']==v}
      fig=plt.figure(figsize=(10,4.6),dpi=70); ax=fig.add_axes([0.06,0.12,0.66,0.78]); tx=fig.add_axes([0.74,0.12,0.25,0.78]); tx.axis('off')
      for i in range(X[0],X[1]+1): ax.axvline(i,c='#000',alpha=.05 if i%6 else .14,lw=.5)
      for j in range(Y[0],Y[1]+1): ax.axhline(j,c='#000',alpha=.05 if j%6 else .14,lw=.5)
      ax.axhline(0,c='#000',alpha=.35,lw=.8); ax.axvline(0,c='#000',alpha=.35,lw=.8)
      for w in ('tail','head','left','right','none'):
          r=rs[w]; ax.scatter(r['right_in'],r['up_in'],s=size(r['lbf']),c=WC[w][0],alpha=.6,edgecolors='white',linewidths=.6)
      ax.set_xlim(*X); ax.set_ylim(*Y); ax.set_aspect('equal'); ax.set_xticks(range(X[0],X[1]+1,6)); ax.set_yticks(range(-12,13,6)); ax.tick_params(labelsize=7)
      ax.set_xlabel('inches left / right',fontsize=8); ax.set_ylabel('inches up / down',fontsize=8)
      ax.set_title(f'{m:g} g · {v} fps · {d} ft target · 5 mph wind · dot size = force',fontsize=9,pad=6)
      a=rs['none']; y=0.97
      tx.text(0,y,f"aim {a['aim']:+.5f}°",fontsize=8,va='top',transform=tx.transAxes); y-=0.08
      for w in ('none','tail','head','left','right'):
          r=rs[w]; c,lab=WC[w]
          tx.text(0,y,'●',color=c,fontsize=10,va='top',transform=tx.transAxes); tx.text(0.07,y,lab,fontsize=8,weight='bold',va='top',transform=tx.transAxes); y-=0.07
          tx.text(0.07,y,f"up {r['up_in']:+.5f} in, right {r['right_in']:+.5f} in",fontsize=7,va='top',transform=tx.transAxes); y-=0.06
          tx.text(0.07,y,f"{r['t']:.5f} s, {r['fps']:.5f} fps, {r['lbf']:.5f} lbf",fontsize=7,va='top',transform=tx.transAxes); y-=0.075
      fig.savefig('fr.png'); plt.close()
      frame('fr.png',OUT+f'{m:g}g-{v}fps-{d:03d}ft.jpg','R',f'{m:g} g, {v} fps, {d} ft: where 5 mph wind moves the shot')
with open('/tmp/windrun/23-wind-numbers.csv','w',newline='') as fh:
    w=csv.writer(fh); w.writerow(['target_ft','ball_g','muzzle_fps','wind_5mph','aim_up_deg','up_in','right_in','flight_s','arrives_fps','energy_ftlb','energy_J','force_lbf','force_N','force_kgf'])
    for r in sorted(D,key=lambda r:(r['m'],r['v'],r['d'],r['wind'])):
        w.writerow([r['d'],r['m'],r['v'],{'none':'no wind','tail':'tailwind','head':'headwind','left':'from right (pushes left)','right':'from left (pushes right)'}[r['wind']]]+[f'{x:.5f}' for x in (r['aim'],r['up_in'],r['right_in'],r['t'],r['fps'],r['ftlb'],r['ftlb']/0.737562,r['lbf'],r['lbf']/0.224809,r['lbf']/0.224809/9.80665)])
