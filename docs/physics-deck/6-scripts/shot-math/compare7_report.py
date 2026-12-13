# Summarize compare7.json: largest difference per file and field.
import json,math,sys,csv
R=json.load(open(sys.argv[1])); F={'1-target-heights':['aim_deg','flight_s','fps'],'2-barrel-tip-1mm':['side_in','up_in','down_in'],'4-shooting-heights':['aim_deg','flight_s','fps'],
 'full-grid':['aim_deg','flight_s','fps','up_in','right_in'],'extended-table':['aim_deg','flight_s','fps','up_in','right_in']}
out={}; rows=[]
for r in R:
    f=r['file']; o,t=r['ours'],r['theirs']
    s=out.setdefault(f,dict(n=0,reach_mismatch=0,max={}))
    if o is None or t is None:
        s['n']+=1; s['reach_mismatch']+=(o is None)!=(t is None); continue
    s['n']+=1
    for name,a,b in zip(F[f],o,t):
        if isinstance(b,float) and math.isnan(b): continue
        dd=abs(a-b); m=s['max'].get(name,(0,''))
        if dd>m[0]: s['max'][name]=(dd,r['key'])
        rows.append([f,r['key'],name,a,b,a-b])
for f,s in out.items():
    print(f,'rows',s['n'],'reach mismatches',s['reach_mismatch'])
    for k,(dd,key) in s['max'].items(): print('   max |diff|',k,f'{dd:.5f}','at',key)
with open(sys.argv[2],'w',newline='') as fh:
    w=csv.writer(fh); w.writerow(['file','row','field','ours','checker','diff'])
    for r in rows: w.writerow(r[:3]+[f'{r[3]:.5f}',f'{r[4]:.5f}',f'{r[5]:.5f}'])
