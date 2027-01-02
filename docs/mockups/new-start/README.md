# New match start, mockup only (base: dodgy main 52a7c97, v5.16)
Why they overlap (src/play/game.js):
1. In the countdown: boxSpot() and spawn() put them 1.9 ft apart, all facing straight ahead. The bodies are wider than that, so each neighbor overlaps the next (still.cjs, "now, clash").
2. Off the break: nothing keeps teammates apart, and bots' runs aren't matched to their spot on the box, so they cross. In 60 of 60 test breaks, two or more bots came within 1 ft of each other in the first 1.5 s (cross.cjs; World Cup 2026, no drawn breakout picked).
What Dodgy would change:
1. tick(): the count is 3 steps of .75 s. The mockup is 5 s: 2 quiet, then 3, 2, 1, one second each, then the same buzzer. The fly-in before it (2.2 s) is as today.
2. Spots, in feet (x from our end, y across): 1 (1.05, 54.98), 2 (3.9, 57.25), 3 (3.68, 60), 4 (3.92, 62.75), 5 (1.05, 65.18). Bodies turned -85, -45, 0, 45, 85 degrees; heads downfield. Mirror it for the opps.
   Spots read y today in pickSpot, spotRow, newPoint, deal, and standBox (within 2 ft of x 4, and 6 ft of y 60), so they need x too.
3. Poses: cfg.cjs (numbers), start.js (poseStart; solveStart puts the barrel tip on the box). They blend into the run over .38 s (film.cjs). Yours turns too, while your view stays downfield.
4. Give the outside spots to the runs with the widest angle, so lanes don't cross.

Worked out since (suggestions, all mockup only):
5. Other hand and crouching: cfg.cjs pose(spot, right hand, crouched) has all 20. variants.cjs tests them on both boxes: the barrel touches the box every time, arms and legs reach, and no one overlaps a neighbor in any mix of hands and crouching. Crouched, the longest reach is .99 of the arm (spot 2 right, spot 4 left). Switching hands or crouching moves a player up to .17 ft, so ease it. The drawn crouch is 4.2 ft tall; the game's own is 4.1.
6. Bots: 1, 2, and 3 hold it in the right hand, 4 and 5 in the left, so the marker is on the downfield side at the ends. Yours stays whichever hand you picked.
7. Opps' side: the same five, turned half way round: x becomes 150 - x, and y becomes 120 - y. So their spot 1 is at y 65.2, and spot 5 at 55. Keep that in mind where players are sorted by y. start.js solveStart(cfg, true) gives the exact numbers.
8. 3v3 and 1v1: keep today's rule. Bots take 2, 3, and 4 in 3v3, and 3 in 1v1. You can still pick any of the five, and a bot whose spot you take gets yours, or in 3v3 the one left over. Any set of the five is clear of overlaps.
9. Your own view (views.cjs, first and third person): it stays downfield from every spot, and your marker shows as it does today. So turn only the body, not p.a's aim or view.yaw. draw() leaves out a teammate within 3.8 ft of your eyes. From 1 and 5 your neighbor is right at that distance (shown from 1, hidden from 5), so choose one for the countdown. Hidden gives the clearer view; shown covers about a fifth of the screen.
10. Sprinting: from every spot you cover 11.6 ft in the first .8 s, as today. Two exceptions: 10.9 ft if you cut across the front of the box from 1 or 5, and straight ahead from 3 you meet the home bunker on this layout.

Not checked: a real phone or tablet, the blend into a run from a crouch or the other hand, and players who aren't 6 ft tall (scale the pose, then slide it so the barrel still touches).

Run from the repo root: node docs/mockups/new-start/still.cjs 2 (also variants.cjs and views.cjs); film.cjs front 45; film.cjs you 50. Pictures go to /tmp/w.
