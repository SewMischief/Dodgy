Shot data v5. Model: 6-scripts/shot-math/model3.py (Cd 0.497503 chrono fit, dry air; re-run after the C37 drag-fit fix). Standard grid: .685 balls at 70F, sea level, no wind.
1-shot-numbers.csv   aim, flight time, arrival speed, peak, energy (ft*lb, J), force (lbf, N, kgf) at 50/75/100/125/150 ft; 2.5/3/3.5/4 g; 260-300 fps. Rows needing >15 deg are left out.
2-shot-arcs.csv      height, time, speed, energy, force every 10 ft along each shot.
3-wind-5mph.csv      3 and 3.5 g, 5 mph from each direction, aimed for calm air; up_in / right_in = miss.
4-aim-and-spread.csv barrel tip moves 1-10 mm (pivot at back of 14 in barrel); spread = typical field estimate, not measured.
5-cause-and-effect-150ft.csv  3 g at 290: one change at a time.
7-break-or-bounce.csv aimed arrival speed 50-400 ft for 2.5/3/3.5 g at 270-300 fps; each list stops at the 15 deg limit.
8-three-balls-key-numbers.csv / 8-three-balls-curves.json  green (3.5 g since v5.6, the ASTM max), white, red, and the 3 g 290 standard.
8-three-balls-cause-effect-150ft.csv / paint3.json  paint-section numbers.
9-bad-day-steps.csv / bad-day-v3.json  green made worse one step at a time until it is red; air twist.
10-high-lobs.csv     tilts 0-89.3 deg at 290 fps: peak, landing, hang time, fall angle.
11-lead-runner.csv   how far a runner moves while the ball flies (30/20/10 ft/s).
12-chrono-swing.csv  miss at each distance when the ball leaves 5 or 10 fps off the 290 aim.
13-weather.csv       5 field conditions at 150 ft (10-extras.json has all of 10-14 as JSON).
14-balls-in-air.csv  10 / 10.5 / 15.4 balls per second: balls in the air, time gap, space gap at the target.
15-air-one-variable.csv  one air change at a time (temperature, elevation incl. Salt Lake City and Denver, humidity at 90F, head/tail wind, 10% more drag) vs the 70F sea-level calm aim.
16-rate-of-fire-crossing.csv  sprinters 30/25/20 ft/s crossing a perfect stream at 50/100/150 ft: chance through (formula and 4,000-run Monte Carlo).
18-barrel-force-by-weight.csv  push needed in a 14 in barrel by ball weight (2.5 to 4 g) and exit speed: average force (lb), acceleration (g), time in barrel (ms), energy. Even push assumed.
19-paint-switch-expected-fps.csv  chronoed with 3 g, switched to heavier paint, same push: expected fps (worst case).
20-splatter-120ft.csv  v5.5 splatter chart: where one 3.5 g .690 290 fps shot lands at 120 ft (5 ft target) when one thing changes (wind 8 sides at 5 and 2.5 mph, fps, air temp, elevation, humidity). Inches high and right as the shooter sees it.
17-off-the-break.csv Goldy's break runner (15 ft/s^2 to 30 ft/s) crossing lanes after 15/30/60/120 ft of running; first ball at 0.5 s.
v5-*.json            raw outputs of data5.py, stream6.py, break7.py, checker7.py.
shot-data-v5.xlsx    every CSV as a sheet.
v5-hitself.json      shoot-yourself fun page (hitself.py): three ways, 42-combo grid, Coriolis by latitude.
21-drop-throw-shoot.csv  v5.6: a 3 g ball dropped (3-20 ft, terminal), thrown straight down from 5 ft (40/60/80 mph), and shot (290 fps, at 50/100/150 ft and the barrel): fps, ft-lb, J, force (1/3 in crush guess).
22-bore-685-vs-693-150ft.csv  v5.6: two 3.5 g balls (.685 and .693) at 290 fps, same aim, 150 ft: where each lands per scenario, inches.
18/19 (v5.6) now cover 2.5-3.5 g (3.5 g is the ASTM F1979 maximum).
