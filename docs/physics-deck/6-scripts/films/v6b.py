# v6b (C51): animated slides made with Lemo-Opuscar (Goldy, Dec 16: "update the whole deck where you can").
import json,re
B={'race':('d82e9bbd2255681dcfa279e82932c67d','d51ddbdd8bebec7e8d7c72fee9a1cc41',640),
 'lane':('852051a21a53f69663ccb14fbdec2922','ebef09e5a9f872dd357a3b6c40202c1e',660),
 'wind':('7c08220b0cc2c3084db30f9115276a17','ea0132feb1b19c2f3d837894f3ca4fe4',640),
 'lob':('fd3bebd484abfddfc0985c47259aff91','1502a87ed2cfc957d5059aa9f23c43ad',680),
 'lead':('170b3ccb2d730d49bdef08565aec3bbd','388c81d2a345e5ed4d4f0eba380e39b3',640)}
S=[ # id, after, film, dark, eyebrow, title, alt, foot, notes
('paint-race','paint-speed','race',1,'Paint · Race','The race to 150 ft',
 'Green, white, and red balls race to 150 feet in real time, then 4 times slower. At each checkpoint green shows its time and the others show how far behind they are. Red finishes 0.73 seconds behind green.',
 'One aimed 150 ft shot for each ball, real time, then 4 times slower. Green: 4 g .690, 300 fps, 95°F at 1,000 ft. White: 3 g .685, 285 fps, 70°F at sea level. Red: 2.5 g .680, 270 fps, 35°F at sea level, 10 mph headwind. Chips: green’s time, and how far behind the others are.',
 "Think of a racing game with ghost cars. Green leads. At every checkpoint, white and red show how far behind green they are.\nAt 50 feet red is only six hundredths of a second back. By 150 feet it's almost three quarters of a second back.\nGreen gets there in 0.75 seconds. Red takes 1.48, nearly twice as long."),
('stream-lane-live','stream-run-150','lane',1,'Rate of fire · Live','Why the lane closes sooner at 150 ft',
 'Side by side, 100 feet and 150 feet from the gun: the same runner crosses the same 10.5 balls a second three times, 6 times slower. Try 2 gets through at 100 feet but is hit at 150 feet.',
 'Seen from above, 6 times slower. Same runner (30 ft/s), same timing, same 10.5 balls a second. Ball passes at 141 fps at 100 ft and 99 fps at 150 ft (3 g at 290 fps, aimed 150 ft shot). Body 18 inches wide, 15 inches deep. Perfect stream, no spread.',
 "Same runner, same timing, three tries, at 100 feet and at 150 feet.\nWatch try two. At 100 feet the ball zips past his shoulders just before he gets there. At 150 feet the ball is slower, still crossing in front of him, and he's hit.\nOut of every gap between balls, the lane is shut 57 percent of the time at 100 feet, and 62 percent at 150."),
('wind-live','wind','wind',1,'Wind · Live','Watch the breeze push it',
 'Seen from above: five shots aimed as if there were no wind drift sideways in a 5 mph crosswind, landing 3, 7, 14, 24, and 37 inches off at 50 to 150 feet.',
 'Seen from above. 5 mph wind from the side; every shot aimed as if there were no wind. Real time, then 4 times slower. Sideways drawn 3 times bigger than downrange. 3 g at 290 fps. Circles are a typical field estimate of spread, not measured.',
 "Same breeze, now moving. The wind doesn't shove the ball at the end. It pushes the whole way, and the longer the ball is up, the more it bends.\n3 inches at 50 feet, 14 at 100, and 37 at 150. That last one is a full body width."),
('lob-live','high-lob','lob',0,'Gravity · Live','Every lob, in real time',
 'All seven lobs from 0 to 89.3 degrees fly together in real time, drawn to true scale, plus the 89.3 degree lob into a 10 mph headwind that lands 78 feet behind the shooter.',
 'True scale, real time. 3 g at 290 fps from a 5 ft shooting height, no wind. Dots mark each second. Dashed: the same 89.3° lob into a 10 mph headwind.',
 "Here they all are, live. The flat shot is in the dirt before the others have even started to turn over.\nThe 30 degree lob goes farthest, 282 feet, but it takes more than four seconds.\nAnd the dashed one is our blooper: nearly straight up into a 10 mph headwind. It comes down 78 feet behind you."),
('lead-live','lead-runner','lead',1,'Moving targets · Live','Shoot where he’s going',
 'Seen from above at true scale: sprinters at 50 to 150 feet run at 30 feet per second while each ball flies to where the runner will be. Leads are 6, 10, 15, 21, and 28 feet.',
 'Seen from above, true scale. Sprinter at 30 ft/s; each ball aimed where he will be when it arrives. Real time, then 4 times slower. 3 g at 290 fps from a 5 ft shooting height.',
 "Now watch it happen. Every ball is aimed at the X, where the runner will be, not where he is.\nAt 50 feet that's 6 feet ahead of him. At 150 feet it's 28 feet, a long way in front of someone you can see right now."),
]
d=json.load(open('deck.json'))
for sid,after,f,dark,eb,title,alt,foot,notes in S:
    st,clip,h=B[f]
    html=f'''<section id="{sid}"{' class="dark"' if dark else ''} data-transition="fade">
<p class="eyebrow">{eb}</p>
<h2>{title}</h2>
<div style="position:relative;width:1760px;height:{h}px;margin:8px 0 0 -48px;">
<img src="/_blob/{st}" data-video="/_blob/{clip}" alt="{alt}" style="width:1760px;height:{h}px;object-fit:contain;">
</div>
<p class="foot">{foot}</p>
<aside>{notes}</aside>
</section>
'''
    open(f'slides/{sid}.html','w').write(html)
    if sid not in d['order']: d['order'].insert(d['order'].index(after)+1,sid)
# retire the rough manim examples page (its three clips are now real slides)
if 'anim-examples' in d['order']: d['order'].remove('anim-examples')
d['sections'].pop('s10',None)
d['sections']['s9']['description']='Just for fun: shooting yourself, and the error limit we missed.'
json.dump(d,open('deck.json','w'),indent=1,ensure_ascii=False)
a=open('slides/arcs-live.html').read().replace('height:640px;margin-top:8px;','height:640px;margin:8px 0 0 -48px;');open('slides/arcs-live.html','w').write(a)
print(len(d['order']),'slides')
