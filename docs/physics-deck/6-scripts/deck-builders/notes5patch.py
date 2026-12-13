# v5: rewrite/add talking notes inside notes3.py (one source for all notes).
import re,json
R=json.load(open('/tmp/v5/data5.json')); RC=R['race']['steps']; s=open('notes3.py').read()
c=R['cover']; T=R['seg']['t']
NEW={
'fun-self':"""Just for fun. Goldy asked: can you shoot a ball straight up and have it come back and hit you? Target: a one inch circle at your barrel tip.
Yes, three ways. On a calm day, straight up. In a 5 mph breeze, lean about 5 degrees into the wind and the wind carries it back to you. In 10 mph of wind in Denver at 280, lean about 9 degrees.
How many combinations? Infinite. Every speed and every steady wind has exactly one tilt that works, about one degree into the wind per mile an hour.
But look how exact it is: a hundredth of a degree. Your barrel tip has to hold still to three hundredths of a millimeter, and the wind has to hold to five thousandths of a mile an hour.
And yes, the Coriolis effect matters, a little. While the ball is up there for seven seconds, the Earth turns under it. In Seattle it lands about a third of an inch west. At the equator it's half an inch, enough to miss a one inch target all by itself.
It comes back down at about 65 fps, so it would probably just bounce off your mask.""",
'fun-limit':"""One more confession. We set our own error limit: two hundredths of an inch, for every shot 50 feet and out, checked against a second AI that rebuilt all the math on its own.
Then we missed it. By nine hundredths of an inch, on aim angles way out at 230 to 280 feet.
The culprit: when we fit the drag to the chrono test, our math stopped one tiny time step, a ten-thousandth of a second, past the 50 foot mark. Drag came out seven thousandths of a percent low.
We fixed it. Now all 288 shots agree within three thousandths of an inch, and not one number on any slide changed.""",
'anim-examples':"""For review only: three rough animations made with manim, the free animation library, from the deck's own numbers. A: the three 50 foot legs in real time. B: why the lane closes sooner at 150 feet. C: the ball that never arrives.""",
'cover':f"""Open quiet. Point at the dots.
"This is one paintball on an ideal day: fired at 300 feet per second, no wind. Each dot is a tenth of a second. Watch the spacing: wide at the start, tight at the end. It's slowing down the whole way."
"It takes {c['t']:.2f} seconds to cross 150 feet. In that time a player can take three steps. Tonight is about everything that happens in that second, and why most of it is decided before you pull the trigger."
For the rest of the talk we use 290 fps, a typical tournament speed, unless a slide says otherwise.""",
'flight-time':f"""Time, first. This is one 150 foot shot at 290, drawn to true scale. Height and distance are the same scale, so you can see how flat it really is.
Split it into three 50 foot legs. The first takes {T['50']:.2f} seconds. The middle takes {T['100']-T['50']:.2f}. The last takes {T['150']-T['100']:.2f}.
Each white dot is a tenth of a second. Watch them crowd together at the far end.""",
'flight-time-2':f"""Same idea, as clocks. Each dial is half a second.
"Every leg is the same 50 feet. The last one takes {(T['150']-T['100'])/T['50']:.1f} times as long as the first." The ball is slower out there, so the far end of the field eats almost half the clock.
That's why long shots feel like you're leading a runner forever: you are.""",
'arcs':f"""Gravity. To hit a target at chest height, you aim slightly down at 50 feet, about level at 75, and tilt up as you go farther: 3.3 degrees at 150 feet.
The dashed blue line is the barrel dead level. Gravity pulls it into the dirt at {R['level']['land']:.0f} feet.
The height here is stretched 6 times so you can see it. In real life, at 150 feet the ball rises to about 7.8 feet, under three feet over the shooting height. Small angles, big results.""",
'methods':"""Quick word on how we know all this. Nobody fired thousands of balls here. We calculated them.
Once the ball leaves the barrel, only two things act on it: drag pushes back along its path, gravity pulls it down. We add those up ten thousand times a second.
Drag comes from a real chronograph test: a 3 gram ball went from 290.5 to 205.7 fps over 50 feet. We fit the drag to that, then scaled it for each ball's size, weight, and the air it flies in.
Be honest about the limits. No spin: that's probably the biggest missing piece past 100 feet. No shot-to-shot speed swing. Drag is held steady; if it's 10% off, a 150 foot shot lands about 13 inches off. Crush depth and spread are estimates.
The blue line under the check is our error limit: 0.02 inch, for every shot 50 feet and beyond. A second AI rebuilt all of this math on its own, without our code. We compared 288 shots, and every one lands within that limit of ours.
All the data and code are in the package if you want to check us.""",
'cheat-sheet':"""Here's everything on one page, for a 3 gram ball at 290. Each row has its own icon and bar: tilt, time, arrival speed, energy, how far a 5 mph side wind pushes it, and what 1 millimeter at the barrel tip costs you.
Don't read it all. Point at the 150 ft column: almost a second in the air, 99 fps, about one foot-pound left, and three feet of wind drift.
"Now let's use this to find where you can't be shot." """,
'chrono-swing':"""Your gun isn't perfect either. Every chrono has some swing from shot to shot.
Aim for 290. If a ball comes out 5 fps fast or slow, it lands about 4 inches high or low at 150 feet. 10 fps off, about 8 or 9 inches. Up close it barely matters: half an inch at 50 feet.
Now look at the top: time in the air. 300 fps gets there in 0.90 seconds, 280 takes 0.97. That's 7 hundredths of a second, and a running player covers about 2 feet in that time.
Keep that in mind for the next slide: time in the air is what you lead a runner by.""",
'weather':"""Here's the whole air section in one table. A cold 40 degree morning has about 6% more drag: the same aim lands 8 inches low at 150 feet.
A hot day helps a little. But altitude is the big one. At 5,000 feet, a hot day has a fifth less drag, the ball arrives 23 fps faster, and a shot aimed like at home goes almost 2 feet high.""",
'atmo-temp':f"""Now the air, one thing at a time. Temperature first.
Cold air is thicker, so the ball has to push through more of it. A 20 degree morning has about 10% more drag than a 70 degree day. Aim like it's a nice day and you land {abs(R['cond']['t20']['d']['150']['miss_in']):.0f} inches low at 150 feet.
A 95 degree afternoon goes the other way: about 5 inches high.""",
'atmo-alt':f"""Elevation above sea level. Every thousand feet up, the air gets about 3 to 4% thinner.
Two places teams really play: Salt Lake City, about 4,200 feet, and Denver, about 5,300. In Denver the drag is about 18% lower. A shot aimed like at sea level lands {R['cond']['den']['d']['150']['miss_in']:.0f} inches high at 150 feet, and the ball stays over 80 fps out to {R['cond']['den']['x80']:.0f} feet instead of 181. Salt Lake City: {R['cond']['slc']['d']['150']['miss_in']:.0f} inches high.
"If you travel to a mountain event, your long shots will sail." """,
'atmo-humid':"""Humidity. Everyone thinks muggy air is heavy. It's actually a little lighter: water vapor weighs less than the air it replaces.
But it barely matters. Even fully humid at 90 degrees, it's under 2% less drag: about two inches at 150 feet.""",
'atmo-head':f"""Wind blowing along the shot. A headwind adds to the air the ball has to push through.
10 mph in your face drops a 150 foot shot {abs(R['cond']['w10h']['d']['150']['miss_in']):.0f} inches and slows it to {R['cond']['w10h']['d']['150']['fps']:.0f} fps, under the bounce line. A 10 mph tailwind carries it {R['cond']['w10t']['d']['150']['miss_in']:.0f} inches high.
Next: the same breeze from the side.""",
'atmo-drag':f"""We keep saying "10% more drag." What does that actually mean?
Any one of these does it: a 22 degree day instead of 70; a fatter ball, .718 instead of .685; a lighter ball, 2.73 grams instead of 3; or a rougher shell with seams and dents.
Each one alone puts a 150 foot shot about {abs(R['cond']['d10']['d']['150']['miss_in']):.0f} inches low and slows it to {R['cond']['d10']['d']['150']['fps']:.0f} fps.""",
'air-twist':"""One twist, because it surprises everyone.
Which day is worse for paint: a 35 degree morning at sea level, or a 95 degree afternoon a thousand feet up? It's the cold one. Same cheap paint, no wind: 70 fps versus 84.
Cold air is about 16% denser, so it drags harder. Humidity barely matters. The sweaty summer day is the easier day for the ball.""",
'tilt':f"""Now movement. Tilt the barrel off the right aim, up or down.
A quarter of a degree is about {R['tilt']['150']['0.25']:.0f} inches at 150 feet. Half a degree, {R['tilt']['150']['0.5']:.0f}. A full degree, {R['tilt']['150']['1']:.0f} inches: past a player's whole body.
At 50 feet the same quarter degree is only {R['tilt']['50']['0.25']:.0f} inches. The farther the target, the steadier you have to be.""",
'heights':"""Target height. A player standing 6 feet tall, standing, crouched, kneeling low, or lying down at 18 inches.
At 150 feet, from a 5 foot shooting height, the tilt goes from 4.3 degrees for the tall player down to 2.6 for the one lying down. Only 1.7 degrees apart.
Time in the air barely changes. The distance sets the clock, not the height.""",
'bad-0':"""Now let's stack the deck, one thing at a time.
Start with the green ball: 4 gram, .690 paint at 300, on a hot day, 95 degrees, 1,000 feet up, no wind. At 150 feet: 0.75 seconds, 141 fps, 2.7 foot-pounds. It stays over 80 fps out to 270 feet.
The lane on top is a race: we'll freeze it the moment green lands, and see where the other ball is. "Now let's ruin it." """,
'bad-1':f"""Step one: cheap, light paint. 2.5 grams, .680, same 300 fps, same hot air.
When green lands, the orange ball is still {150-RC[1]['x_at_green']:.0f} feet out. It arrives at 93 fps, and energy drops by almost three-quarters. One change.""",
'bad-2':f"""Step two: the gun's a little slow. 270 fps.
Now it's {150-RC[2]['x_at_green']:.0f} feet behind, over a second in the air, arriving at 84 fps. Look at the dial: right on top of the bounce line.""",
'bad-3':f"""Step three: the air. We leave the hot day for a 35 degree morning at sea level. Cold air is dense: about 16% more drag.
{150-RC[3]['x_at_green']:.0f} feet behind. It takes 1.2 seconds and arrives at 70 fps, in the blue band, under 80 fps. On a mask, maybe it breaks. On a pod or a vest, it's more likely bouncing.""",
'bad-4':f"""Step four: a 10 mph wind, blowing straight at you. This is now the red ball.
When green lands, red is still {150-RC[4]['x_at_green']:.0f} feet out. 1.48 seconds. 48 fps. A fifth of a foot-pound. It's under 80 fps from just 110 feet.
Pause on this one.""",
}
S6=json.load(open('/tmp/v6/stream6.json'))
NEW.update({
'balls-air':"""Rate of fire. A ball takes almost a second to cross 150 feet, so a steady stream stacks up in the air.
At 10 balls a second there are about 9 in the air on a 150 foot shot; at 10.5, about 10; at 15.4, about 14. And they bunch up near the end, because they slow down.""",
'stream-gap':"""Here's the subtle part. The gap in time never changes: at 10 a second, the balls arrive 100 milliseconds apart, same as they left the barrel.
But the gap in space shrinks. Leaving the barrel they're 29 feet apart. By 150 feet, under 10. The stream gets denser as it goes.
And a real gun's chrono swing makes the gaps uneven, by about 10 milliseconds at 150 feet, so sometimes a bigger hole opens up.""",
'stream-how':"""How did we work out whether a runner gets through? Five steps.
One: time between balls is 1 divided by the rate. Two: the runner's danger window is how long the body blocks the line, about 60 milliseconds for a medium sprinter. Three: the runner arrives at a random moment, so the chance to get through is 1 minus rate times window. Four: when the window is as long as the gap, nobody gets through. Five: we checked it with 4,000 random crossings per case, with a real chrono swing, and it matched.""",
'stream-run':"""So, can you run through a lane? At 10 balls a second, 100 feet out, a fast sprinter gets through about half the time. A slow one, about a quarter.
At 15.4 a second, the slow sprinter never makes it, the medium one almost never, and even a fast sprinter only about one time in six.
Big caveat: this is a perfect stream. Real spread thins it out, so real chances are better. But it shows why a fast, steady lane shuts down runners.""",
})
NEW['paint-size']="""Here's a number that surprises people. Go from .680 to .690 paint. That's only one and a half percent wider.
But with the same shell and fill, the ball is about four and a half percent heavier: a 3 gram ball becomes 3.13 grams. Weight grows with the cube of the size. The face the air pushes on only grows with the square: 3%.
So a bigger ball with the same fill flies like a slightly heavier ball, about 1 fps faster at 150 feet per percent. But a bigger ball at the same weight is slower: about 2 fps per percent. Size hurts about twice as much as weight helps."""
NEW['stream-run-150']="""Same question at 150 feet. The ball is slower out here, about 99 fps, so it spends longer crossing a body, and the window grows.
At 10.5 a second: fast sprinter 38%, medium 29%, slow 15%. At 15.4, only the fast sprinter has any chance, about one in ten."""
NEW['stream-break']="""Now off the break. The shooter's first ball leaves at half a second. It reaches a 50 foot lane at 0.71 seconds, a 100 foot lane at 1.01, a 150 foot lane at 1.43.
A fast runner is only 5 yards out at 1.41 seconds. So every lane is already full by the time anyone gets there.
And 5 yards out, runners are still speeding up, so they're in the line longer. At 15.4 balls a second, nobody crosses a lane that close to the box. Ten yards or more out, they're at top speed and the chances look like the last two slides."""
NEW['discoveries']="""Before we wrap up, the things that surprised us most.
The one I like best: a lane is harder to run through at 150 feet than at 100. You'd think the far end is easier, but the ball is slower out there, so it spends longer crossing your body.
The last 50 feet take twice as long as the first. Hot days help the paint. Humid air is lighter. .690 paint is four and a half percent heavier than .680. A level barrel puts the ball in the dirt. The stream gets denser as it flies. And a crosswind moves the ball without slowing it down. Even the Earth's spin shows up: shoot straight up in Seattle and the ball lands a third of an inch west."""
def put_src(s,k,v):
    v=v.strip()+'\n'; pat=re.compile(r"^'"+re.escape(k)+r"':\"\"\".*?\"\"\",\n",re.S|re.M)
    new="'"+k+"':\"\"\""+v+"\"\"\",\n"
    if pat.search(s): return pat.sub(lambda m:new,s,count=1)
    i=s.index('\n}\n')+1; return s[:i]+new+s[i:]
for k,v in NEW.items(): s=put_src(s,k,v)
open('notes3.py','w').write(s)
