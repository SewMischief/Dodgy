# v5 part G: "Interesting discoveries" (Goldy, Dec 12, 3:08 PM PT). Collects surprising findings already in the deck.
import json
from v5a import P,PAINT,PDK,COOL,PAPER,MIST,SOFT,TXT,w,ic
R=json.load(open('/tmp/v5/data5.json')); S=json.load(open('/tmp/v6/stream6.json')); C=json.load(open('/tmp/v6/checker7.json')); H=json.load(open('/tmp/v8/hitself.json'))
T=R['seg']['t']; g=S['gaps'][0]
F=[('run','At 150 ft the lane closes sooner',f"Slower paint ({S['ball']['150']['fps']:.0f} fps) spends longer crossing a runner. Fast sprinter at 10.5 balls a second: 43% through at 100 ft, 38% at 150.",'Slides 41 and 42'),
   ('watch','The last 50 ft take twice as long',f"{T['50']:.2f} s for the first 50 ft, {T['150']-T['100']:.2f} s for the last 50. Same distance, {(T['150']-T['100'])/T['50']:.1f}× the time.",'Slides 3 and 4'),
   ('therm','A hot day helps the paint','Cold air is denser and drags harder. Cheap paint arrives at 70 fps on a 35°F morning and 84 fps on a 95°F afternoon.','Slide 32'),
   ('drop','Humid air is lighter, not heavier','Water vapor weighs less than the air it replaces. Muggy air has slightly less drag, but under 2%.','Slide 27'),
   ('scale','.690 paint is 4.5% heavier than .680',f"Only 1.5% wider, but weight grows with the cube of the size: 3 g becomes {C['wt690']['g']:.2f} g.",'Slide 47'),
   ('tilt','A level barrel hits the dirt',f"Shoot from 5 ft with the barrel dead level and the ball lands at {R['level']['land']:.0f} ft. You always aim up past about 75 ft.",'Slide 5'),
   ('gauge','The stream gets denser as it flies',f"At 10 balls a second the gap stays 100 ms the whole way, but the space shrinks from {g['muzzle_ft']:.0f} ft at the barrel to {g['at150_ft']:.0f} ft at 150 ft.",'Slide 39'),
   ('target','The Earth’s spin moves the paint',f"Shoot straight up and the planet turns under the ball for 7 seconds: it lands {H['straight_up_calm']['coriolis_miss_in']:.2f} inch west in Seattle, {H['coriolis_by_lat']['0']:.2f} at the equator.",'Slide 59'),
   ('wind','A crosswind moves the ball, not its speed',f"A 10 mph side wind pushes a 150 ft shot {C['cross10_in']:.0f} inches sideways but slows it only {C['rank']['crosswind 10 mph']:.1f} fps.",'Slide 29')]
def build():
    O=json.load(open('/home/user/deck/project/deck.json'))['order']
    num=lambda i:O.index(i)+1 if i in O else None
    refs={'Slides 41 and 42':f"Slides {num('stream-run')} and {num('stream-run-150')}",'Slides 3 and 4':f"Slides {num('flight-time')} and {num('flight-time-2')}",'Slide 32':f"Slide {num('air-twist')}",
          'Slide 27':f"Slide {num('atmo-humid')}",'Slide 47':f"Slide {num('paint-size')}",'Slide 5':f"Slide {num('arcs')}",'Slide 39':f"Slide {num('stream-gap')}",'Slide 29':f"Slide {num('wind')}",'Slide 59':f"Slide {num('fun-self')}"}
    cards=''.join(f'''<div class="rise" style="width:316px;height:372px;background:#132A20;border-radius:24px;padding:24px;box-sizing:border-box;position:relative;--i:{1+i};">{ic(k,PAINT,52)}
<p style="font-size:25px;font-weight:600;margin-top:12px;line-height:1.2;">{t}</p><p class="lbl" style="margin-top:8px;font-size:19px;">{s}</p><p style="position:absolute;left:28px;bottom:22px;font-size:18px;color:{SOFT};">{refs[r]}</p></div>''' for i,(k,t,s,r) in enumerate(F))
    w('discoveries',f'''<section id="discoveries" class="dark" data-transition="fade" style="padding-top:90px;">
<p class="eyebrow">Interesting discoveries</p>
<h2>Things that surprised us</h2>
<div style="display:flex;flex-wrap:wrap;gap:20px;margin-top:32px;width:1664px;">{cards}</div>
</section>''')
if __name__=='__main__':
    O=json.load(open('/home/user/deck/project/deck.json'))
    if 'discoveries' not in O['order']: O['order'].insert(O['order'].index('close'),'discoveries')
    json.dump(O,open('/home/user/deck/project/deck.json','w'),indent=1,ensure_ascii=False)
    build()
