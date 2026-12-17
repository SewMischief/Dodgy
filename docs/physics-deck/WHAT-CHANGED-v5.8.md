# What changed since v1 (copy-ready, v5.8, Dec 17, 2026)

```
Paintball physics review package v5.8 (76 slides). Full log: CHANGES-since-v1.md (C1-C67).
v2 C1-C7: bad-day/perfect-day ending, structure A-H, talking notes.
v3 C8-C16: model3 (Cd fit to chrono, dry air), three reference balls (green/white/red), audit F1-F30 fixes.
v4 C17-C20: high lobs, lead the runner, chrono swing, weather, balls in the air; J volume 235 cu ft.
v4.1 C21: 2D snake slides at one 5 ft shooting height (5.6 / 9.7 / 12.9 ft).
v5:
- C22-C29 Goldy's full review: cover at 300 fps; flight time as true-scale legs + dials; level shot lands 117 ft; air section one variable per slide (temp, elevation, humidity, head/tail wind, side wind, 10% more drag, weather, hot-day twist); movement (1 mm tip, barrel tilt, target heights); chrono adds time in the air; "inches" spelled out; methods, cheat sheet, and bad day as infographics.
- C30 Elevation: sea level, 1,000 ft, Salt Lake City 4,226 ft (+16.2 in at 150 ft), Denver 5,280 ft (+19.5 in).
- C31 Rate of fire 10 / 10.5 / 15.4 bps: gaps 100 / 95 / 65 ms; space gap shrinks in flight (10 bps: 29 ft at the barrel, 9.9 ft at 150 ft); sprinters 30/25/20 ft/s at 100 ft: chance through 46/43/16%, 37/34/3%, 24/20/0%; never through above 18.4 / 15.9 / 13.2 bps.
- C32 Paint size .680 -> .690 = +4.5% weight; checker summary compared (match).
- C33 Same at 150 ft (never through above 17.0 / 14.8 / 12.4 bps) and off the break (every lane full before a runner arrives).
- C34 "Things that surprised us" slide.
- C35 Checker bundles A+B: 288 rows recomputed, all match; stall guard for steep headwind lobs.
- C36 Blooper on the high-lob slide: a near-vertical lob into a 10 mph headwind lands 78 ft behind the shooter.
- C37 Drag-fit fix: fit now ends exactly at 50 ft. Cd 0.497466 -> 0.497503 (+0.007%). No slide number changes; CSVs change in the last decimals. Checker rows now agree within 0.003 inch.
- C38 Error limit: 0.02 inch at 50 ft and beyond (methods slide). All 288 compared shots pass.
v5.1:
- C39 Fun page "Can you shoot yourself?": 1 inch target at the barrel tip. Calm 290 fps straight up (0.004 deg east for Earth's spin); 5 mph: 5.1 deg into the wind; 10 mph Denver 280 fps: 9.2 deg. Infinite combos, ~1 deg per mph; window 0.01 deg; +0.1 mph = 10 in miss. Coriolis (3D model, drag): 0.36 in west in Seattle 47.6 N, 0.54 at the equator. Back down at 65 fps after 7.3 s.
- C40 Fun page: we missed our own 0.02 in limit by 0.09 in (C37 bug).
- C41 Last slide: three rough manim animations (legs, lane closes sooner, ball that never arrives).
- C42 Discoveries: 9th card, the Earth's spin moves the paint.
- C43 Animation A in real time (0.93 s for 150 ft, 60 fps).
v5.2:
- C44 Checker F36: target-height slide says time in the air is "0.93 to 0.94 s" at 150 ft (was "0.94 s either way").
- C45 Checker F35 (Goldy confirmed): "X% as fast" = X% as fast at every moment. Off the break, 5 yd out: 21.2 / 20.1 / 19.0 ft/s; chance through at 10.5 bps: 50 ft lane 28 / 24 / 20% (were 28 / 20 / 11%), 100 ft 24 / 21 / 16%, 150 ft 19 / 16 / 12%. 10 yd+ rows unchanged.
- C46 Joules next to ft-lb on both impact slides: 11.7 / 5.7 / 4.0 / 2.8 / 1.9 / 1.4 J (3 g 290 fps, barrel to 150 ft); three balls at the barrel 16.7 / 11.3 / 8.5 J.
v5.3:
- C47 Two barrel slides after "The ball and the barrel": 0 to 290 fps in 8 ms (3 g, 14 in, even push: 7.4 lb, 1,120 g; 145 fps at 4 ms / 3.5 in; 8.6 ft-lb at the tip), and heavier paint needs a harder push (290 fps: 7.4 / 8.0 / 8.6 / 9.3 / 9.9 lb for 3 to 4 g; same push after a paint switch: 290 / 279 / 268 / 259 / 251 fps, worst case). Data 18 and 19.
- C48-C49 Barrel animation: 0.2 s per millisecond, short pause, loops (the picture shows its last frame).
v5.4:
- C50-C51 Eleven looping films made with Lemo-Opuscar (real model paths, true scale or a stated stretch): arcs-live, lob-live, wind-live, lead-live, stream-lane-live (100 vs 150 ft), paint-race; manim examples page retired.
- C52 Launch: 14-inch PE barrel, 200 mph = 293.3 fps, 2.5-4 g range, 8.6 -> 1.0 ft-lb (11.7 J ~ baseball dropped 27 ft; 1.4 J ~ 3 ft). Flight time as a film + to-scale bars; ft grid and to-scale shooter on arcs; high-lob table 89 -> 0 deg; new lob-wind-3d (1 mph from 24 directions; landing patch 1x1 ft flat to 17x17 ft straight up).
- C53 Barrel film (real time, then 250x slower). Snake slides 10/20/30 ft merged into one film (beam 10 -> 50 ft: 5.6 / 9.7 / 12.9 / 15.1 / 16.2 ft dead zone). New wind-joystick slide (100 ft, 5 s loop, wind 1-5 mph from every direction, up to ~12 in sideways). Heights rebuilt from model paths with ft scale. Rule: only real or true-to-scale curves.
v5.5:
- C54 Paint slides: most real shots land between green and white; lines = 300 / 285 / 270 fps (rental + cheap paint = red). Speed-and-punch slide without the 80 fps band, lines labeled with fps, ft-lb, and J. New true-scale splatter chart (3.5 g .690, 290 fps, 120 ft, 5 ft target): 5 mph side wind 17.9 in, corners 12-13 in, head/tail ~2 in, +/-10 fps ~4 in, 35F -2.7 in, 95F +1.6 in, Denver +6.1 in (data 20). Last slide is now the Dodgy logo.
v5.6:
- C55 Green best ball capped at 3.5 g .690 300 fps (ASTM F1979 max; was 4 g): at 150 ft 0.80 s, 127 fps, 1.9 ft-lb; under 80 fps past 234 ft; 5 mph crosswind 26 in. Launch and paint-weight slides now 2.5-3.5 g (2.5 g after a 3 g chrono leaves ~318 fps). New slides: rules (ASTM + NXL 2026), drop/throw/shoot (dropped ball tops out at 67 fps; 80 mph throw 115 fps; shot at 150 ft 99 fps; data 21), .685 vs .693 at 150 ft (.693 lands 1.4-2.5 in lower; data 22). App Shot tile: Best 3.5 g, Good 3.25 g.
v5.7:
- C56 First and last slide: massive Dodgy face stamped ROUGH DRAFT and NOT FOR PUBLIC RELEASE (replaces the logo end slide).
v5.8:
- C57 Wording fixes F37-F44: tilt title 8 inches per quarter degree at 150 ft; 15 deg = steepest on the no-lob slide, aimed shots up to 15 deg and lobs to 90 deg; green +0.5 g row = 4 g, over the legal max; cover = a mild, calm day; lob table 89.3 deg; .718 paint not legal, for scale; aimed shots landed up to 0.09 inch off; legs rounded, total 0.934 s.
- C58 New slide: 10 mph cones in green next to the 1 mph ones (0° 10x7 ft ... straight up 168x168 ft), with an NXL 6.8.5 rule check on bubble levels. Flat-shot slide adds a blue level (0°) line: target height at 73 ft, ground at 117 ft.
- C59 Rule card adds the Bunkerkings CTRL light bar (an active aiming aid) as worse than a fixed bubble level; launch slide says "3 g, average".
- C60 Every slide's talking notes now end with its full test setup and every number on the slide (sightline slides 22-27 pending their redo).
```
- C61 (sightline thread) Shadow map redone for 3 v 3 at Cincinnati (19% of their half dead, 15% after one step each); new 3D slow-motion flyover film after shadows-step.
- C62 Review fixes R1-R9 (R1 later reversed in C64); snake 3D slides "1 of 3" to "3 of 3"; notes fixed on drop-throw (115 fps ~ 130 ft), snake-beam (10-50 ft film), balls-air, wind-live, lob-wind-10, no-lob, wind, and speed; order: no-lob after arcs-live, discoveries and fun slides before paint, paint/bore size before "how big of a deal is paint?", so the deck ends on "Same gun. Same aim. A different sport."
- C63 (sightline thread) Slides 22-27 redone for 3 v 3 at Cincinnati: stand-and-shoot and one-step dead zones (about 12 ft, then 14 ft), 3D shadows, what one step buys (~326 sq ft), and "Shadows in 3D: three starters, one step".
- C64 Lying down is 18 in everywhere (Goldy reversed R1): target-height slide back to 18 in, snake film redone (4.8/8.3/11.1/13.1/14.1 ft at 10-50 ft), snake 3D pictures redone (6 in over the player, 98 sq ft gray, 235 cu ft unchanged). Closing line "Same gun. Same aim. One misses the target." Flyover: "potential blind spots" and "We will eventually be able to plot any scenario we want."
- C65 Shadows slide: "Note: These bunkers are not modeled accurately. Everything is approximate. For now."
- C66 10 mph lob slide: the whole RULE CHECK bubble (mortar line, NXL 6.8.5 bubble-level note, and CTRL hopper light-bar comparison) removed, with its notes. Both lob wind cone films (slides 14 and 15) now show a true-scale regulation 150 x 120 ft field outline, shooter at the middle of the back line, dashed 50.
- C67 Shadow slides (24 to 27): one target height everywhere, a crouched player 3'6" (no adjusted heights). Dead on their half 25% from the box (2,098 sq ft), 21% after one step; the step opens about 470 sq ft.
