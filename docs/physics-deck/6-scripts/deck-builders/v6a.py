# C47 (Goldy, Dec 15): barrel push slides. "barrel" = animated 8 ms in the barrel, "barrel-weight" = push by paint weight + paint switch.
import math,json
P='/home/user/deck/project/'
L_IN=14.0; V=290.0; M=3.0
Lm=L_IN*0.0254; vm=V*0.3048; a=vm*vm/2/Lm; T=2*Lm/vm*1000  # ms
DUR=T*0.2  # Goldy (Dec 15, 5:46 PM PT): 0.2 s per millisecond (200x slower), short pause at the start, loops
lbf=lambda m:m/1000*a/4.44822
X0,X1=170,1470; PX=(X1-X0)/L_IN; B0=0.8; HOLD=1.2; R=0.685/2*PX
def xin(t_ms): return L_IN*(t_ms/T)**2
def blink(t): return f'<animate attributeName="opacity" values="0;0;1;1" keyTimes="0;{t/CYC:.4f};{(t+0.08)/CYC:.4f};1" dur="{CYC:.3f}s" repeatCount="indefinite"/>'
dots=lambda: ''.join(f'<g>{blink(B0+DUR*k/T)}<circle cx="{X0+xin(k)*PX:.1f}" cy="262" r="7" fill="#FF7A1F"/><text x="{X0+xin(k)*PX:.1f}" y="304" font-family="Inter,Arial" font-size="24" fill="#B7C8BE" text-anchor="middle">{k}{" ms" if k==8 else ""}</text></g>' for k in range(1,9))
ticks=''.join(f'<line x1="{X0+i*PX:.1f}" x2="{X0+i*PX:.1f}" y1="92" y2="108" stroke="#B7C8BE" stroke-width="2"/><text x="{X0+i*PX:.1f}" y="80" font-family="Inter,Arial" font-size="24" fill="#B7C8BE" text-anchor="middle">{i}{" in" if i==14 else ""}</text>' for i in range(0,15,2))
run=X1-X0-2*R; out=150; vpx=2*run/DUR; tout=out/vpx; CYC=B0+DUR+tout+HOLD
f1=run/(run+out); kt=[0,B0/CYC,(B0+DUR)/CYC,(B0+DUR+tout)/CYC,1]
KT=';'.join(f'{x:.4f}' for x in kt)
svg=f'''<svg xmlns="http://www.w3.org/2000/svg" width="1664" height="320" viewBox="0 0 1664 320" aria-label="A paintball speeding up inside a 14 inch barrel. Dots mark where it is each millisecond: bunched near the start, spread out near the tip. It leaves at 290 fps after 8 milliseconds.">
<defs><linearGradient id="brlg" x1="0" x2="1"><stop offset="0" stop-color="#6CC3F0" stop-opacity="0.15"/><stop offset="1" stop-color="#6CC3F0" stop-opacity="0.55"/></linearGradient>
<radialGradient id="brlb" cx="0.35" cy="0.32" r="0.75"><stop offset="0" stop-color="#FFC9A0"/><stop offset="0.55" stop-color="#FF7A1F"/><stop offset="1" stop-color="#A8430A"/></radialGradient></defs>
<text x="1664" y="32" font-family="Inter,Arial" font-size="24" fill="#B7C8BE" text-anchor="end">Slowed down 200 times · 0.2 seconds per millisecond</text>
{ticks}
<rect x="60" y="124" width="{X0-60}" height="92" rx="10" fill="#2A3F34"/><text x="{(60+X0)/2:.0f}" y="252" font-family="Inter,Arial" font-size="24" fill="#B7C8BE" text-anchor="middle">valve</text>
<rect x="{X0}" y="124" width="{X1-X0}" height="92" fill="#132A20" stroke="#B7C8BE" stroke-width="3"/>
<rect x="{X0}" y="131" width="{run:.1f}" height="78" fill="url(#brlg)"><animate attributeName="width" values="0;0;{run:.1f};{run:.1f};{run:.1f}" keyTimes="{KT}" calcMode="spline" keySplines="0 0 1 1;0.333 0 0.667 0.333;0 0 1 1;0 0 1 1" dur="{CYC:.3f}s" repeatCount="indefinite"/></rect>
<circle cx="{X0+R:.1f}" cy="170" r="{R:.1f}" fill="url(#brlb)">
<animateMotion path="M0,0 H{run+out:.1f}" keyPoints="0;0;{f1:.4f};1;1" keyTimes="{KT}" calcMode="spline" keySplines="0 0 1 1;0.333 0 0.667 0.333;0 0 1 1;0 0 1 1" dur="{CYC:.3f}s" repeatCount="indefinite"/>
<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;{0.25/CYC:.4f};{(CYC-0.3)/CYC:.4f};1" dur="{CYC:.3f}s" repeatCount="indefinite"/>
</circle>
<line x1="{X0}" x2="{X1}" y1="262" y2="262" stroke="#B7C8BE" stroke-opacity="0.35" stroke-width="2"/>
<circle cx="{X0}" cy="262" r="7" fill="#F2EEE6"/>
{dots()}
</svg>'''
cards=[('0 ms','Air hits',f'The valve opens. Air shoves the 3 g ball from a standstill with about {lbf(M):.1f} lb, around {a/9.80665:,.0f} times its own weight.',B0),
 (f'{T/2:.0f} ms · 3.5 in','Still slow',f'Half the time is gone but only a quarter of the barrel. It’s at {V/2:.0f} fps, gaining {V/T:.0f} fps every millisecond.',B0+DUR/2),
 (f'{T:.0f} ms · 14 in','Out the tip',f'Leaves at {V:.0f} fps (198 mph) with 8.6 ft·lb (11.7 J). Every bit of that came from these 14 inches.',B0+DUR),
 ('After the tip','No more push','Nothing speeds it up again. From here air drag slows it and gravity pulls it down, all the way to the target.',B0+DUR+0.4)]
C=''.join(f'<div class="brl-card" style="--d:{d:.2f}s;flex:1;border-top:4px solid {"#FF7A1F" if j<3 else "#6CC3F0"};padding-top:20px;"><p style="font-size:24px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:{"#FF7A1F" if j<3 else "#6CC3F0"};">{t}</p><h3 style="font-family:Oswald,Arial,sans-serif;font-size:44px;font-weight:600;margin-top:6px;">{h}</h3><p class="lbl" style="font-size:26px;margin-top:10px;">{b}</p></div>' for j,(t,h,b,d) in enumerate(cards))
s1=f'''<section id="barrel" class="dark" data-transition="fade" style="padding:104px 128px 150px;">
<p class="eyebrow">Launch · Inside the barrel</p>
<h2>0 to 290 fps in 8 milliseconds</h2>
<div style="margin-top:28px;">{svg}</div>
<div style="display:flex;gap:48px;margin-top:8px;">{C}</div>
<p class="foot">3 g ball, 290 fps, 14 in barrel. Assumes an even push the whole way. A real marker pushes harder at first, so its first inches go faster than shown; the exit speed is the same.</p>
<aside>This all happens in 8 thousandths of a second, so we slowed it down 200 times: each millisecond takes a fifth of a second, and it loops.
The valve opens and air shoves the ball from a dead stop with about 7 and a half pounds of force. That sounds small, but the ball weighs 3 grams, so it's about 1,100 times its own weight.
Look at the dots: one per millisecond. They're bunched at the start and spread out at the end. After 4 milliseconds, half the time, it has only gone 3 and a half inches, a quarter of the barrel, and it's doing 145 fps.
At 8 milliseconds it leaves the tip at 290 fps with 8.6 foot-pounds. That's the most energy it will ever have.
And then the push stops. Nothing speeds it up again; for the rest of the flight the air only takes speed away. (This assumes an even push; real markers push harder at first, but the ball still leaves at the same speed.)</aside>
</section>
'''
W=[3.0,3.25,3.5,3.75,4.0]
def bars(vals,fmt,col,vmax,unit,startidx):
    out=''
    for j,(m,v) in enumerate(zip(W,vals)):
        out+=f'<div style="display:flex;align-items:center;gap:20px;"><p style="width:110px;font-size:30px;font-weight:600;">{m:g} g</p><div style="width:560px;height:44px;"><div class="brl-bar" style="--i:{startidx+j};width:{v/vmax*560:.0f}px;height:44px;border-radius:0 8px 8px 0;background:{col if j in (0,len(W)-1) else col+"99"};"></div></div><p style="font-family:Oswald,Arial,sans-serif;font-size:38px;font-weight:600;width:170px;">{fmt(v)}<span class="lbl" style="font-family:Inter,Arial;font-size:24px;"> {unit}</span></p></div>'
    return out
F=[lbf(m) for m in W]; S=[V*math.sqrt(M/m) for m in W]
s2=f'''<section id="barrel-weight" class="dark" data-transition="fade" style="padding:104px 128px 150px;">
<p class="eyebrow">Launch · Heavier paint</p>
<h2>Heavier paint needs a harder push</h2>
<div style="display:flex;gap:96px;margin-top:48px;">
<div style="display:flex;flex-direction:column;gap:18px;width:850px;"><h3 style="font-family:Oswald,Arial,sans-serif;font-size:40px;font-weight:600;">Push needed for 290 fps</h3>
{bars(F,lambda v:f"{v:.1f}","#FF7A1F",10.5,"lb",1)}
<p class="lbl" style="margin-top:10px;width:820px;">4 g needs {F[-1]/F[0]*100-100:.0f}% more push than 3 g. Each extra 10 fps takes about 7% more.</p></div>
<div style="display:flex;flex-direction:column;gap:18px;width:850px;"><h3 style="font-family:Oswald,Arial,sans-serif;font-size:40px;font-weight:600;">Same marker, switch paint</h3>
{bars(S,lambda v:f"{v:.0f}","#6CC3F0",300,"fps",6)}
<p class="lbl" style="margin-top:10px;width:820px;">Chronoed at 290 with 3 g, then loaded with heavier paint and not chronoed again. Worst case: the real drop is usually smaller.</p></div>
</div>
<p class="foot">Average push over a 14 in barrel; same barrel fit and air leakage; the ball doesn’t break. Push = force on the ball, in pounds.</p>
<aside>Heavier paint is harder to get moving. To leave at 290 fps, a 3 gram ball needs about 7.4 pounds of push. A 4 gram ball needs almost 10, a third more.
Now flip it: you chrono at 290 with 3 gram paint, then switch to heavier paint and don't chrono again. With the same push, 3.5 gram paint comes out around 268 and 4 gram around 251.
That's the worst case. Real markers often lose less, because heavier paint seals the barrel a little better. The lesson: chrono again whenever you change paint.</aside>
</section>
'''
open(P+'slides/barrel.html','w').write(s1); open(P+'slides/barrel-weight.html','w').write(s2)
css=open(P+'deck.css').read()
add='''.brl-card{animation:brlrise 500ms cubic-bezier(.2,.8,.2,1) both;animation-delay:var(--d,0s);}
@keyframes brlrise{from{opacity:0;transform:translateY(20px);}to{opacity:1;transform:translateY(0);}}
.brl-bar{transform-origin:left center;animation:brlgrow 800ms cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0) * 110ms);}
@keyframes brlgrow{from{transform:scaleX(0);}to{transform:scaleX(1);}}
'''
if '.brl-card' not in css: open(P+'deck.css','w').write(css.rstrip('\n')+'\n'+add)
d=json.load(open(P+'deck.json'))
for i in ('barrel','barrel-weight'):
    if i in d['order']: d['order'].remove(i)
k=d['order'].index('launch'); d['order'][k+1:k+1]=['barrel','barrel-weight']
json.dump(d,open(P+'deck.json','w'),ensure_ascii=False,indent=1)
print('T',T,'a g',a/9.80665,'F',[round(f,2) for f in F],'S',[round(s,1) for s in S],'tout',tout)
