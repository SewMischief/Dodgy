# Talking notes (v5.8)

## 1. Dodgy: rough draft, not for public release

Rough draft of the paintball physics deck, from Dodgy, our team's app. Not for public release.

## 2. 0.90 seconds, 150 feet

Open quiet. Point at the dots.
"This is one paintball on a mild, calm day: fired at 300 feet per second, no wind. Each dot is a tenth of a second. Watch the spacing: wide at the start, tight at the end. It's slowing down the whole way."
"It takes 0.90 seconds to cross 150 feet. In that time a player can take three steps. Tonight is about everything that happens in that second, and why most of it is decided before you pull the trigger."
For the rest of the talk we use 290 fps, a typical tournament speed, unless a slide says otherwise.

## 3. The ball and the barrel

Meet the ball. Just over two-thirds of an inch across, about 3 grams, a gelatin shell full of fill.
It leaves the barrel at 290 fps, about 198 mph, from a 5 ft shooting height. For reference, 200 mph would be 293.3 fps.
At the barrel it carries 8.6 foot-pounds of energy, 11.7 joules. That's about the same as a baseball dropped off a two-story roof, 27 feet. By the time it reaches someone 150 feet away off the break, it's down to 1 foot-pound: a baseball dropped from waist height. "The air takes it away, and it never gives it back."
One more thing: paint varies. The balls in this deck run from 2.5 to 3.5 grams, and 3.5 is the most the paintball standard allows, and all our math uses a standard 14 inch barrel.

## 4. 0 to 290 fps in 8 milliseconds

First, real time. Blink and you miss it: the whole trip takes 8 thousandths of a second, and a blink takes 100 to 400. So we slow it down 250 times: each millisecond takes a quarter of a second.
The valve opens and air shoves the ball from a dead stop with about 7 and a half pounds of force. That sounds small, but the ball weighs 3 grams, so it's about 1,100 times its own weight.
Look at the dots: one per millisecond. They're bunched at the start and spread out at the end. After 4 milliseconds, half the time, it has only gone 3 and a half inches, a quarter of the barrel, and it's doing 145 fps.
At 8 milliseconds it leaves the tip at 290 fps with 8.6 foot-pounds. That's the most energy it will ever have.
And then the push stops. Nothing speeds it up again; for the rest of the flight the air only takes speed away. (This assumes an even push; real markers push harder at first, but the ball still leaves at the same speed.)

## 5. Heavier paint needs a harder push

Heavier paint is harder to get moving. To leave at 290 fps, a 3 gram ball needs about 7.4 pounds of push. A 3.5 gram ball, the heaviest legal paint, needs about 8.6, a sixth more.
Now flip it: you chrono at 290 with 3 gram paint, then switch paint and don't chrono again. With the same push, 3.5 gram paint comes out around 268. Go the other way, to light 2.5 gram paint, and it can leave around 318: over a 300 fps limit without touching the gun.
That's the worst case. Real markers often lose less, because heavier paint seals the barrel a little better. The lesson: chrono again whenever you change paint.

## 6. What the paint and the gun are allowed to do

Two sets of rules shape every number in this deck.
The paint: the ASTM standard says a .68 ball is 0.650 to 0.709 inches across and weighs no more than 3.5 grams. That's why our best ball is 3.5 grams. And it has to break: 10 out of 10 on plywood at 80 feet, shot at 260 to 300 fps. By our math those balls hit at roughly 150 to 170 fps. So the standard promises a break at that speed, not at the 80 or 100 fps a ball has at long range.
The gun: in the NXL, 300 fps is the limit. One over is a minor penalty, 315 a major, 330 a gross major. And 10.5 balls a second, one every 95 milliseconds.
And the rule that matters most: a ball that hits you and doesn't break doesn't count.

## 7. Same 50 feet, more and more time

Time, first. This is one 150 foot shot at 290, drawn to true scale. Height and distance are the same scale, so you can see how flat it really is.
Split it into three 50 foot legs. The first takes 0.21 seconds. The middle takes 0.30. The last takes 0.43.
Each white dot is a tenth of a second. Watch them crowd together at the far end.

## 8. The last 50 feet take 2.1× as long as the first

Same idea, side by side. The top bar is distance: three equal 50 foot legs.
The bottom bar is time, drawn to scale. The first 50 feet take 0.21 seconds. The middle, 0.30. The last, 0.43. "Same distance, 2.1 times as long."
The ball is slower out there, so the far end of the field eats almost half the clock. That's why long shots feel like you're leading a runner forever: you are.

## 9. Aim higher to reach farther

Gravity. To hit a target at chest height, you aim slightly down at 50 feet, about level at 75, and tilt up as you go farther: 3.3 degrees at 150 feet.
The dashed blue line is the barrel dead level. Gravity pulls it into the dirt at 117 feet.
The height here is stretched 6 times so you can see it. In real life, at 150 feet the ball rises to about 7.8 feet, under three feet over the shooting height. Small angles, big results.

## 10. Aim higher to reach farther

Watch them all leave together. The 50 foot shot is there in a fifth of a second. The 150 foot shot takes almost a full second, nearly five times as long for three times the distance, because the ball keeps slowing down.
The blue one is aimed dead level. Gravity puts it in the dirt at 117 feet after 0.63 seconds.
Then the same thing again, four times slower, so you can see the long shots float up and come back down.

## 11. But a high lob does come down steep

"But what if you really lob it?" Fair question. Same ball, same 290 fps, now tilted way up.
At 30 degrees it climbs 81 feet, stays up more than 4 seconds, and comes down at 67 degrees. That is steep enough to drop behind cover. It just lands 282 feet away.
Point straight up and it climbs over 200 feet and hangs for 7 seconds. So yes, paint can fall steeply. Just never on a target you can see from a normal lane, in any time that matters.
One more, for fun. We tried this lob into a 10 mph headwind and our computer just... hung. It was waiting for the ball to reach the target, and it never does. The wind blows it back and it lands 78 feet behind you. We had to teach the math to give up.

## 12. Every lob, in real time

Here they all are, live. The flat shot is in the dirt before the others have even started to turn over.
The 30 degree lob goes farthest, 282 feet, but it takes more than four seconds.
And the dashed one is our blooper: nearly straight up into a 10 mph headwind. It comes down 78 feet behind you.

## 13. Add a 1 mph breeze, from any direction

Same lobs, now in 3D, with the faintest breeze you can imagine: 1 mile an hour, from any direction.
Every cone is 24 flights, one for each wind direction. A flat shot barely notices; it lands inside a one foot patch. The 30 degree lob lands anywhere in an 11 by 9 foot patch. Straight up, 17 by 17.
The longer the ball hangs, the more the air gets to move it. Lobs don't just come down late. They come down somewhere you can't predict.

## 14. Now make it 10 mph

Same picture, same lobs. Now turn the breeze up to 10 miles an hour, still from any direction. The green cones are the 10 mile an hour ones.
Ten times the wind, about ten times the patch. The flat shot's one foot patch grows to 10 by 7. The 30 degree lob lands anywhere in 113 by 93 feet. Straight up, 168 by 168: from 78 feet behind you to 90 feet in front.
So could you read the wind, bolt a bubble level to your marker, and lob paint like a mortar? NXL rule 6.8.5 says any equipment the rules don't expressly allow is banned unless the Ultimate Referee OKs it. So the level needs a ref's yes. Reading the wind with your own eyes is fine.
And the Bunkerkings CTRL hopper's light bar is worse than a bubble level. A 3D bubble level is a mechanical, fixed device. The CTRL's light bar senses the angle from the back center to the corner: an active aiming aid. Bunkerkings calls it a training tool, not something to use while playing.

## 15. Why a flat shot can’t drop behind a bunker

The blue line is a level barrel: it drops to target height at 73 feet and hits the ground at 117.
A myth: "just lob it over the bunker." Here's every normal tilt drawn to true scale, no stretch.
A 150 foot shot comes down at only about 8 degrees. Flat. Even at 15 degrees it only falls at about 41 degrees, and it lands 250 feet away, way past your target.
With the flat shots players really use, you can only hit what sticks out.

## 16. Speed bleeds away

Here's why. The ball starts at 290 fps and arrives at 150 feet doing 99. It has lost two-thirds of its speed.
Energy goes with speed squared, so only 12% of the energy is left at 150 feet.
The dashed blue line is 3.5 gram paint: heavier paint holds its speed better, 115 fps at 150 feet. Keep that in mind. It comes back at the end.

## 17. How hard it hits

How hard does it hit? At the barrel, 8.6 foot-pounds. At 50 feet, 4.2. At 150 feet, just 1.0.
The small numbers underneath are average force while the ball squishes. We guessed a third of an inch of crush; nobody has measured it, so treat those as rough. 311 pounds-force at the barrel, 36 at 150 feet.
"That's why a close shot leaves a welt, and a long one sometimes just taps you."

## 18. Drop it, throw it, shoot it

How do you test paint? Most people drop it, or throw it at the ground.
Here's how gentle that is. Dropped from 4 feet, a ball lands at 16 fps with about three hundredths of a foot-pound. Even off a 20 foot roof it's only 33 fps. And no matter how high you drop it, air drag caps it at about 67 fps.
A hard throw at the ground does better: 80 mph lands at about 115 fps, with 1.3 foot-pounds. That's like a shot arriving a bit past 100 feet.
A real shot leaves at 290 fps with 8.6 foot-pounds, and still has a full foot-pound at 150 feet.
And the paint standard's own break test is shot at 80 feet, hitting at about 146 to 169 fps. So if a ball survives a drop, that tells you almost nothing. If it survives a hard throw, now you're learning something.

## 19. Break or bounce

And that leads to the big problem: paint that bounces.
Brass Fetcher, a ballistics tester, reports that about 80 fps is enough to break JT Elite on a polycarbonate face shield. That's the white line. It's one anecdotal source, not a rule. Our guess is that hard targets break paint easier than skin or soft gear.
Fired at 290, light 2.5 gram paint drops under 80 fps at about 150 feet. 3 gram at 181. 3.5 gram at 213. Each extra 10 fps buys about 5 feet. Angles matter too: a 45 degree glancing hit keeps 71% of the speed into the target, but only half the energy.

## 20. Thousands of shots, none of them fired

Quick word on how we know all this. Nobody fired thousands of balls here. We calculated them.
Once the ball leaves the barrel, only two things act on it: drag pushes back along its path, gravity pulls it down. We add those up ten thousand times a second.
Drag comes from a real chronograph test: a 3 gram ball went from 290.5 to 205.7 fps over 50 feet. We fit the drag to that, then scaled it for each ball's size, weight, and the air it flies in.
Be honest about the limits. No spin: that's probably the biggest missing piece past 100 feet. No shot-to-shot speed swing. Drag is held steady; if it's 10% off, a 150 foot shot lands about 13 inches off. Crush depth and spread are estimates.
The blue line under the check is our error limit: 0.02 inch, for every shot 50 feet and beyond. A second AI rebuilt all of this math on its own, without our code. We compared 288 shots, and every one lands within that limit of ours.
All the data and code are in the package if you want to check us.

## 21. Every distance at a glance

Here's everything on one page, for a 3 gram ball at 290. Each row has its own icon and bar: tilt, time, arrival speed, energy, how far a 5 mph side wind pushes it, and what 1 millimeter at the barrel tip costs you.
Don't read it all. Point at the 150 ft column: almost a second in the air, 99 fps, about one foot-pound left, and three feet of wind drift.
"Now let's use this to find where you can't be shot."

## 22. Stand and shoot

Off the break at the Midwest Open in Cincinnati. Both teams' shooters stand within a foot of their spot and fire their first ball at half a second.
Blue is the dead zone: places a runner reaches before the first ball can. It's about 12 feet out from their box.
Orange is where you can hit them; brighter means more time to spare. Black bands are blocked by tall bunkers. These timing pictures use a simple flat sight line, because the question is "who gets there first"; the shadow slides coming up use full ball paths, because the question there is "can paint reach this spot at all".

## 23. One step first, then shoot

Now the shooters take one step first, two and a half feet, to get a better lane. Even one step costs time: the first shot goes at 0.65 seconds instead of 0.5.
The dead zone grows from about 12 feet to about 15. Every step you take before you shoot is ground the runner gets for free.

## 24. Shadows: where paint can’t reach

Different question: forget timing. Where can paint never reach at all?
Shooters lined all along both start boxes fire at once. Solid blue is a shadow no one on the box can hit. Soft blue, only some spots can. Near a bunker, within 4 feet, the target is a player tucked in: crouched behind tall bunkers, lower behind small ones, 2 feet behind a snake beam. Out in the open, it's a standing player, 5 feet.
About 19% of their half is dead from a lined-up start.

## 25. Shadows in 3D: one side

Same thing in 3D, one side only, using the real bunker shapes from our app.
Look how far some shadows stretch behind tall bunkers, and how the Dorito shadows follow the slope: the tip blocks, the slanted sides get shot over.

## 26. What one step buys you

Here's exactly what that one step opened: orange. About 330 square feet, mostly thin slivers along shadow edges and behind tall bunkers near the box.
Blue is still dead no matter what. "Know which is which, and you know where to run, and where to shoot."

## 27. Shadows in 3D: five starters, one step

Now give five starters one step: two and a half feet forward or sideways, in 0.65 seconds, before they fire.
The dead area on their half drops from 19% to 15%. One step changes the picture.

## 28. The farther the beam, the bigger its dead zone

The snake beam. Two and a half feet tall, about 2.3 feet deep, and a player lying behind it is about 16 inches high in gear.
The shooter is 10 feet from the front of the beam. The lowest ball that clears the whole top needs 5.6 feet past the back of the beam to come down to 16 inches, shooting from 5 feet.
Back up to 20 feet and the dead zone grows to almost 10 feet. The farther you are, the flatter the ball comes in, and the more ground hides behind the beam.
At 30 feet it's almost 13 feet of safe ground behind the beam. That's a whole player plus room to crawl.
The table on the right goes out to 75 feet. Past about 50, it stops growing much. Paint weight and speed matter only a little here: about a foot of difference at 40 feet.

## 29. What the shooter sees

Let's see it for real. This is what the shooter sees: two snake beams and a cake. A player is lying right there behind the beam, and there's nothing to shoot at.

## 30. What’s really there

Drop down to his level. Here's what's really there. The lowest ball that can clear the beam flies right over his back, about 8 inches over.
It only gets down to his height about 4 feet past him.

## 31. Flat on the ground, out of reach

Pull back and you see the whole thing. 15 balls along the lowest possible path: it passes 8 inches over the player.
That gray patch is the dead zone, about 235 cubic feet of space behind the beams and the cake, from the ground up to the lowest ball path, where a lying player simply cannot be hit from that spot. Paint lands 10-plus feet straight back.
"Flat on the ground, out of reach."

## 32. Cold air drags harder

Now the air, one thing at a time. Temperature first.
Cold air is thicker, so the ball has to push through more of it. A 20 degree morning has about 10% more drag than a 70 degree day. Aim like it's a nice day and you land 14 inches low at 150 feet.
A 95 degree afternoon goes the other way: about 5 inches high.

## 33. Thin mountain air carries the ball

Elevation above sea level. Every thousand feet up, the air gets about 3 to 4% thinner.
Two places teams really play: Salt Lake City, about 4,200 feet, and Denver, about 5,300. In Denver the drag is about 18% lower. A shot aimed like at sea level lands 20 inches high at 150 feet, and the ball stays over 80 fps out to 222 feet instead of 181. Salt Lake City: 16 inches high.
"If you travel to a mountain event, your long shots will sail."

## 34. Humid air is lighter, a little

Humidity. Everyone thinks muggy air is heavy. It's actually a little lighter: water vapor weighs less than the air it replaces.
But it barely matters. Even fully humid at 90 degrees, it's under 2% less drag: about two inches at 150 feet.

## 35. Wind in your face drops the shot

Wind blowing along the shot. A headwind adds to the air the ball has to push through.
10 mph in your face drops a 150 foot shot 22 inches and slows it to 79 fps, under the bounce line. A 10 mph tailwind carries it 14 inches high.
Next: the same breeze from the side.

## 36. A 5 mph breeze

Now, what moves your shot. Start with a light 5 mph breeze, from the side.
Circles are a typical field estimate of the gun's spread, not measured, all to one scale. The orange dot is where the center shot lands: 3 inches at 50 feet, 14 at 100, 37 at 150.
From 100 feet out, a breeze you can barely feel moves the paint more than the gun's own spread.

## 37. Wind that won’t sit still

Real wind doesn't hold still. Here's five seconds of a light, shifty breeze, between one and five miles an hour, coming from every direction in turn.
The dot is where your ball lands at 100 feet if you fire at that moment. Watch it wander: up to a foot to either side, but hardly up or down.
That's why a ball that hit last time can miss this time, with the same aim.

## 38. Watch the breeze push it

Same breeze, now moving. The wind doesn't shove the ball at the end. It pushes the whole way, and the longer the ball is up, the more it bends.
3 inches at 50 feet, 14 at 100, and 37 at 150. That last one is a full body width.

## 39. What does “10% more drag” look like?

We keep saying "10% more drag." What does that actually mean?
Any one of these does it: a 22 degree day instead of 70; a fatter ball, .718 instead of .685, which isn't legal, just for scale; a lighter ball, 2.73 grams instead of 3; or a rougher shell with seams and dents.
Each one alone puts a 150 foot shot about 13 inches low and slows it to 89 fps.

## 40. Cold, hot, and high fields

Here's the whole air section in one table. A cold 40 degree morning has about 6% more drag: the same aim lands 8 inches low at 150 feet.
A hot day helps a little. But altitude is the big one. At 5,000 feet, a hot day has a fifth less drag, the ball arrives 23 fps faster, and a shot aimed like at home goes almost 2 feet high.

## 41. A hot day helps the paint

One twist, because it surprises everyone.
Which day is worse for paint: a 35 degree morning at sea level, or a 95 degree afternoon a thousand feet up? It's the cold one. Same cheap paint, no wind: 70 fps versus 84.
Cold air is about 16% denser, so it drags harder. Humidity barely matters. The sweaty summer day is the easier day for the ball.

## 42. One millimeter at the barrel tip

Now the barrel. Move the tip one millimeter, about the thickness of a credit card.
That's 1.7 inches of miss at 50 feet and 5 at 150. Rule of thumb: 1 mm is about an inch for every 30 feet. A 5 mm twitch while you snap out is 25 inches at 150 feet.
Fine print: that assumes the barrel pivots at its back end. In real life you pivot at your hands or body, so the same tip movement misses a bit less.

## 43. A quarter degree is 8 inches at 150 ft

Now movement. Tilt the barrel off the right aim, up or down.
A quarter of a degree is about 8 inches at 150 feet. Half a degree, 16. A full degree, 31 inches: past a player's whole body.
At 50 feet the same quarter degree is only 3 inches. The farther the target, the steadier you have to be.

## 44. Tall or flat, the tilt changes

Target height. A player standing 6 feet tall, standing, crouched, kneeling low, or lying down at 18 inches.
At 150 feet, from a 5 foot shooting height, the tilt goes from 4.3 degrees for the tall player down to 2.6 for the one lying down. Only 1.7 degrees apart.
Time in the air barely changes. The distance sets the clock, not the height.

## 45. A chrono swing moves the hit up and down

Your gun isn't perfect either. Every chrono has some swing from shot to shot.
Aim for 290. If a ball comes out 5 fps fast or slow, it lands about 4 inches high or low at 150 feet. 10 fps off, about 8 or 9 inches. Up close it barely matters: half an inch at 50 feet.
Now look at the top: time in the air. 300 fps gets there in 0.90 seconds, 280 takes 0.97. That's 7 hundredths of a second, and a running player covers about 2 feet in that time.
Keep that in mind for the next slide: time in the air is what you lead a runner by.

## 46. Lead the runner, a lot

Now the target moves. A player at a full sprint covers about 30 feet every second.
While your ball flies 100 feet, he moves 15 feet. At 150 feet, 28 feet. That's not a small lead, it's several body lengths.
Shoot where he's going, not where he is.

## 47. Shoot where he’s going

Now watch it happen. Every ball is aimed at the X, where the runner will be, not where he is.
At 50 feet that's 6 feet ahead of him. At 150 feet it's 28 feet, a long way in front of someone you can see right now.

## 48. A wall of paint you can’t see

Rate of fire. A ball takes almost a second to cross 150 feet, so a steady stream stacks up in the air.
At 10 balls a second there are about 9 in the air on a 150 foot shot; at 10.5, about 10; at 15.4, about 14. And they bunch up near the end, because they slow down.

## 49. The gap in time holds. The gap in space shrinks.

Here's the subtle part. The gap in time never changes: at 10 a second, the balls arrive 100 milliseconds apart, same as they left the barrel.
But the gap in space shrinks. Leaving the barrel they're 29 feet apart. By 150 feet, under 10. The stream gets denser as it goes.
And a real gun's chrono swing makes the gaps uneven, by about 10 milliseconds at 150 feet, so sometimes a bigger hole opens up.

## 50. Can a runner slip between two balls?

How did we work out whether a runner gets through? Five steps.
One: time between balls is 1 divided by the rate. Two: the runner's danger window is how long the body blocks the line, about 60 milliseconds for a medium sprinter. Three: the runner arrives at a random moment, so the chance to get through is 1 minus rate times window. Four: when the window is as long as the gap, nobody gets through. Five: we checked it with 4,000 random crossings per case, with a real chrono swing, and it matched.

## 51. 15.4 balls a second shuts the lane on most runners

So, can you run through a lane? At 10 balls a second, 100 feet out, a fast sprinter gets through about half the time. A slow one, about a quarter.
At 15.4 a second, the slow sprinter never makes it, the medium one almost never, and even a fast sprinter only about one time in six.
Big caveat: this is a perfect stream. Real spread thins it out, so real chances are better. But it shows why a fast, steady lane shuts down runners.

## 52. At 150 ft the lane closes even sooner

Same question at 150 feet. The ball is slower out here, about 99 fps, so it spends longer crossing a body, and the window grows.
At 10.5 a second: fast sprinter 38%, medium 29%, slow 15%. At 15.4, only the fast sprinter has any chance, about one in ten.

## 53. Why the lane closes sooner at 150 ft

Same runner, same timing, three tries, at 100 feet and at 150 feet.
Watch try two. At 100 feet the ball zips past his shoulders just before he gets there. At 150 feet the ball is slower, still crossing in front of him, and he's hit.
Out of every gap between balls, the lane is shut 57 percent of the time at 100 feet, and 62 percent at 150.

## 54. Off the break, the lane is full before you get there

Now off the break. The shooter's first ball leaves at half a second. It reaches a 50 foot lane at 0.71 seconds, a 100 foot lane at 1.01, a 150 foot lane at 1.43.
A fast runner is only 5 yards out at 1.41 seconds. So every lane is already full by the time anyone gets there.
And 5 yards out, runners are still speeding up, so they're in the line longer. At 15.4 balls a second, nobody crosses a lane that close to the box. Ten yards or more out, they're at top speed and the chances look like the last two slides.

## 55. What moves your shot at 150 ft

Put it all side by side, at 150 feet, for a 3 gram ball at 290.
Crosswind: 37 inches. Heavier 3.5 gram paint with the same aim: 16. Half a degree of tilt: 16. A batch with 10% more drag: 13. Headwind: 10. Ten fps slower: 9. One millimeter at the tip: 5.
Every one of these is bigger than most people think. Pause here.

## 56. A perfect shot still moves

Here's what the field does to a perfect shot. Same ball, same marker, same aim, every time: a 3.5 gram .690 at 290, dead center on a 5 foot target 120 feet away.
Wind first. A 5 mph breeze straight across moves it about 18 inches, two heads wide. From a front or back corner, about 12 to 13 inches. A head or tail wind barely moves it sideways, but it drops it about 2 inches, or lifts it 2.
Now the right side, same scale. 10 fps slow on the chrono: 4 inches low. 10 fast: almost 4 high. A cold 35 degree morning: almost 3 inches low. A 95 degree afternoon: an inch and a half high. Denver: 6 inches high.
None of that is the player. The shot was perfect.

## 57. So, just how big of a deal is paint?

Pause. Then ask it straight.
"So, just how big of a deal is paint?"
Meet three balls. Green, the best: 3.5 gram, .690 paint at 300 fps on a hot day, 95 degrees, 1,000 feet up. White, the middle: 3 gram, .685 at 285, a mild 70 degree day at sea level. Red, the worst: 2.5 gram, .680 at 270, a cold 35 degree morning at sea level, into a 10 mph wind.
Same gun, same aim. Every slide from here shows all three.
Most of our real shots land somewhere between green and white. Think of the lines as 300, 285, and 270 fps too: best, good, and horrible. A rental marker with Walmart paint shoots the red line.

## 58. A slightly bigger ball is a lot heavier

Here's a number that surprises people. Go from .680 to .690 paint. That's only one and a half percent wider.
But with the same shell and fill, the ball is about four and a half percent heavier: a 3 gram ball becomes 3.13 grams. Weight grows with the cube of the size. The face the air pushes on only grows with the square: 3%.
So a bigger ball with the same fill flies like a slightly heavier ball, about 1 fps faster at 150 feet per percent. But a bigger ball at the same weight is slower: about 2 fps per percent. Size hurts about twice as much as weight helps.

## 59. Same weight, a bit bigger: .685 vs .693

Same weight, 3.5 grams, but one ball is .685 and the other .693. That's 8 thousandths of an inch, about the thickness of two sheets of paper.
Shoot both with the same aim at 150 feet. The bigger ball has a bit more air to push through, so it slows a bit more and drops a bit more: about 2 inches lower on a calm day.
Add a 5 mph crosswind and they land about 30 inches off to the side, the .693 about an inch farther. Headwind, cold air, a slow chrono: the gap grows to about two and a half inches. Thin air in Denver shrinks it to about an inch and a half.
So bore size matters a little. Wind, speed, and air matter a lot more.

## 60. Light paint is a kite

Wind. Green and white get the same 5 mph crosswind; red gets 10.
At 150 feet: green moves 26 inches, white 37, red 113. That's over nine feet. Light paint is a kite.

## 61. Better paint is harder to push around

The same list of troubles, now for all three balls, each in its own air.
The light red ball gets pushed around by almost everything: 38 inches from paint half a gram heavier than you expected, 29 from 10% more drag, 27 from a 5 mph headwind. Green shrugs most of those off: 8 inches or less.
The barrel tilt is the one thing paint can't fix: half a degree is still about 16 inches for every ball. Aim is still on you.

## 62. Good paint holds its speed

Speed. Green holds on: still 127 fps at 150 feet. White, 97. Red, 48.
Red only started 30 fps slower. Light paint, cold air, and a headwind did the rest. Green is going more than two and a half times as fast at the end.

## 63. The race to 150 ft

Think of a racing game with ghost cars. Green leads. At every checkpoint, white and red show how far behind green they are.
At 50 feet red is only five hundredths of a second back. By 150 feet it's more than two thirds of a second back.
Green gets there in 0.80 seconds. Red takes 1.48, almost twice as long.

## 64. 10× the hit at 150 ft

Hit. Each bar has its own number. At the barrel, green carries 10.8 foot-pounds, red 6.2. At 150 feet green still has 1.9. Red has 0.2.
Ten times the hit. That's the difference between a mark and a bounce.

## 65. Good paint keeps its speed and its punch

Same three balls, aimed at each distance. Watch the speed and the punch.
Out of the barrel, green carries 10.8 foot-pounds, white 8.3, red 6.2.
At 100 feet: green still has 169 fps and 3.4 foot-pounds. White 139 and 2. Red is down to 90 fps and under 1 foot-pound.
At 150 feet, green arrives at 127 fps with 1.9 foot-pounds. Red barely gets there at 48 fps with a fifth of a foot-pound. That's a ball that's going to bounce.

## 66. Good paint, perfect day

Now let's stack the deck, one thing at a time.
Start with the green ball: 3.5 gram, .690 paint at 300, on a hot day, 95 degrees, 1,000 feet up, no wind. At 150 feet: 0.80 seconds, 127 fps, 1.9 foot-pounds. It stays over 80 fps out to 234 feet.
The lane on top is a race: we'll freeze it the moment green lands, and see where the other ball is. "Now let's ruin it."

## 67. Step 1: lighter paint

Step one: cheap, light paint. 2.5 grams, .680, same 300 fps, same hot air.
When green lands, the orange ball is still 16 feet out. It arrives at 93 fps, and energy drops by more than half. One change.

## 68. Step 2: slower

Step two: the gun's a little slow. 270 fps.
Now it's 24 feet behind, over a second in the air, arriving at 84 fps. Look at the dial: right on top of the bounce line.

## 69. Step 3: cold, dense air

Step three: the air. We leave the hot day for a 35 degree morning at sea level. Cold air is dense: about 16% more drag.
32 feet behind. It takes 1.2 seconds and arrives at 70 fps, in the blue band, under 80 fps. On a mask, maybe it breaks. On a pod or a vest, it's more likely bouncing.

## 70. Step 4: a 10 mph headwind

Step four: a 10 mph wind, blowing straight at you. This is now the red ball.
When green lands, red is still 40 feet out. 1.48 seconds. 48 fps. A fifth of a foot-pound. It's under 80 fps from just 110 feet.
Pause on this one.

## 71. Same gun. Same aim. A different sport.

All of it, side by side.
Green, good paint on a good day: 0.80 seconds, 127 fps, 1.9 foot-pounds, breaks out to 234 feet.
Red, bad paint on a bad day: 1.48 seconds, 48 fps, 0.2 foot-pounds, under 80 fps past 110 feet. Turn that wind sideways and red lands over 9 feet off target; green, about 4.
Ten times less energy. Same gun, same aim. It's a different sport.

## 72. Things that surprised us

Before we wrap up, the things that surprised us most.
The one I like best: a lane is harder to run through at 150 feet than at 100. You'd think the far end is easier, but the ball is slower out there, so it spends longer crossing your body.
The last 50 feet take twice as long as the first. Hot days help the paint. Humid air is lighter. .690 paint is four and a half percent heavier than .680. A level barrel puts the ball in the dirt. The stream gets denser as it flies. And a crosswind moves the ball without slowing it down. Even the Earth's spin shows up: shoot straight up in Seattle and the ball lands a third of an inch west.

## 73. Can you shoot yourself? Three ways

Just for fun. Goldy asked: can you shoot a ball straight up and have it come back and hit you? Target: a one inch circle at your barrel tip.
Yes, three ways. On a calm day, straight up. In a 5 mph breeze, lean about 5 degrees into the wind and the wind carries it back to you. In 10 mph of wind in Denver at 280, lean about 9 degrees.
How many combinations? Infinite. Every speed and every steady wind has exactly one tilt that works, about one degree into the wind per mile an hour.
But look how exact it is: a hundredth of a degree. Your barrel tip has to hold still to three hundredths of a millimeter, and the wind has to hold to five thousandths of a mile an hour.
And yes, the Coriolis effect matters, a little. While the ball is up there for seven seconds, the Earth turns under it. In Seattle it lands about a third of an inch west. At the equator it's half an inch, enough to miss a one inch target all by itself.
It comes back down at about 65 fps, so it would probably just bounce off your mask.

## 74. We missed our own error limit

One more confession. We set our own error limit: two hundredths of an inch, for every shot 50 feet and out, checked against a second AI that rebuilt all the math on its own.
Then we missed it. By nine hundredths of an inch, on aim angles way out at 230 to 280 feet.
The culprit: when we fit the drag to the chrono test, our math stopped one tiny time step, a ten-thousandth of a second, past the 50 foot mark. Drag came out seven thousandths of a percent low.
We fixed it. Now all 288 shots agree within three thousandths of an inch, and not one number on any slide changed.

## 75. Dodgy: rough draft, not for public release

That's the flight of a paintball. Thank them.
Everything in this deck lives in Dodgy, our team's app, under Library, Physics deck.
