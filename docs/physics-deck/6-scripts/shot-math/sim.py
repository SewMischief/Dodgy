import math
RHO=1.2; CD=0.47; D=0.685*0.0254; A=math.pi*(D/2)**2; G=32.174
def k(m_g,cd=CD): return RHO*cd*A/(2*m_g/1000)*0.3048  # per ft
def fly(v0,kk,elev_deg,h0=4.0,dt=0.0005):
    e=math.radians(elev_deg); vx=v0*math.cos(e); vy=v0*math.sin(e); x=0;y=h0;t=0;pts=[(0,h0,v0,0)]
    while y>0:
        v=math.hypot(vx,vy); vx-=kk*v*vx*dt; vy-=(kk*v*vy+G)*dt; x+=vx*dt;y+=vy*dt;t+=dt; pts.append((x,y,math.hypot(vx,vy),t))
    return pts
def at(pts,d):
    for p in pts:
        if p[0]>=d: return p
    return None
def best(v0,kk):
    b=max(((fly(v0,kk,a/2,dt=0.002)[-1][0],a/2) for a in range(10,90)));return b
if __name__=='__main__':
    print('A=%.3e m2'%A)
    for m in (3.0,3.25,3.5): print('mass',m,'k/ft=%.5f'%k(m))
    print('game DRAG 0.014')
    for m in (3.0,3.5):
      kk=k(m)
      for v in (260,270,280,290,300):
        lv=fly(v,kk,0); r=lv[-1]
        p50=at(lv,50);p100=at(lv,100)
        bd,ba=best(v,kk)
        print(f"m{m} v{v}: level lands {r[0]:.0f}ft t{r[3]:.2f}s | drop@50 {4-p50[1]:.1f} v{p50[2]:.0f} t{p50[3]:.2f} | @100 {4-p100[1] if p100 else 0:.1f} v{p100[2] if p100 else 0:.0f} t{p100[3] if p100 else 0:.2f} | max {bd:.0f}ft @{ba}deg")
    for v in (300,):
      print('game',best(v,0.014), 'level',fly(v,0.014,0)[-1][0])
      for cd in (0.5,0.6,0.7): print('cd',cd,best(v,k(3.25,cd)))
