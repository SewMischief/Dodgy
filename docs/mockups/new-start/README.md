# New match start, mockup only (base: dodgy main 52a7c97, v5.16)
Why they overlap (src/play/game.js):
1. In the countdown: boxSpot() and spawn() put them 1.9 ft apart, all facing straight ahead. The bodies are wider than that, so each neighbor overlaps the next (still.cjs, "now, clash").
2. Off the break: nothing keeps teammates apart, and bots' runs aren't matched to their spot on the box, so they cross. In 60 of 60 test breaks, two or more bots came within 1 ft of each other in the first 1.5 s (cross.cjs; World Cup 2026, no drawn breakout picked).
What Dodgy would change:
1. tick(): the count is 3 steps of .75 s. The mockup is 5 s: 2 quiet, then 3, 2, 1, one second each, then the same buzzer. The fly-in before it (2.2 s) is as today.
2. Spots, in feet (x from our end, y across): 1 (1.05, 54.98), 2 (3.9, 57.25), 3 (3.68, 60), 4 (3.92, 62.75), 5 (1.05, 65.18). Bodies turned -85, -45, 0, 45, 85 degrees; heads downfield. Mirror it for the opps.
   Spots read y today in pickSpot, spotRow, newPoint, deal, and standBox (within 2 ft of x 4, and 6 ft of y 60), so they need x too.
3. Poses: cfg.js (numbers), start.js (poseStart; solveStart puts the barrel tip on the box). They blend into the run over .38 s (film.cjs). Yours turns too, while your view stays downfield.
4. Give the outside spots to the runs with the widest angle, so lanes don't cross.
Not worked out: 3v3 and 1v1 spots, crouching at the new spots, switching hands there, the opps' side, and your first-person view.
Run from the repo root: node docs/mockups/new-start/still.cjs 2; node docs/mockups/new-start/film.cjs front 45; node docs/mockups/new-start/film.cjs you 50. Pictures and frames go to /tmp/w.
