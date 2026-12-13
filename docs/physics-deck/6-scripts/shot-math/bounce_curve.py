# Arrival speed of AIMED low-arc shots (3.5 ft target, 5 ft barrel, 15 deg cap) every 10 ft. argv: mass fps
import sys,json
from precise import solve,k,S
m=float(sys.argv[1]); v=float(sys.argv[2]); out=[]
for d in range(10,251,10):
    a,t,vi=solve(v,k(m)*S,3.5,float(d))
    if a>14.99: break
    out.append((d,vi))
json.dump(out,open(f'/tmp/bc_{m}_{int(v)}.json','w'))
