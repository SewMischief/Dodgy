# Break dead zone and bunker shadows, NXL Midwest Open (Cincinnati) 2026
Final versions (Dec 12): deck slides 6 to 11 = B, C, D, F, G, H.

## Model (updated Dec 12 for the audit: F6, F9, F10, F11, F12, F25, F27, F28)
- Layout: the league chart with bunker spots read off the 10 ft grid (about ±1 ft). Bunkers are the app's real 3D meshes; sight lines and shadows use a 0.25 ft top-down height map (hmesh.py, each cell labeled by its tallest bunker).
- Paint: 3 g at 290 fps, drag k 0.00715/ft (sea level, 70°F), 5 ft shooting height, low arc only (max 15°). Arc tables every 1 ft out to 200 ft, interpolated.
- Targets (F6): in the open, a standing or running player (5 ft). Within 4 ft of a bunker, the low target set by that bunker: 3'6" behind 5'1"+, 3'0" under 5'1", 2'6" under 4'2", 2'0" behind snake beams. Lying player in the snake scene: 16 in.
- Runners: 7.5 t² ft to 30 ft, then 30 ft/s (10 yd 2.0 s, 20 yd 3.0 s, 40 yd 5.0 s), timed from their box center.
- B: first shot 0.5 s standing at x 3 ft. C (F9): one 2.5 ft step at 80% runner speed (6 t²) = 0.65 s, then fire. Only bunkers 6 ft+ block, where their surface is 5 ft+.
- D/F/G/H: 15 shooters along the box (D/F); G = 5 starters, each with one 2.5 ft step; H = G vs F.

## Key numbers (all in dead-zone-key-numbers.csv with exact inputs)
- Dead zone around their box: about 12 ft standing (B, unchanged), about 15 ft after one step (C, was 22 ft after a 6 ft move).
- Their half dead: 19% lined up (was 34%), 15% with the step (was 27%). About 330 sq ft opens up with the step (was 1,050).
- Snake scene: lowest clearing shot passes about 8 in over his back, reaches 16 in 4.6 ft behind the beam's back face, lands 11.1 ft behind it. Dead volume behind the beams: about 300 cu ft, from the ground up to the lowest ball path.

## Files
- B/C/D-graphic-3328x1240.png and F/G/H-graphic-final.png (3148x1688, cropped): text-free deck graphics.
- X-slide-1920.png: labeled slide mockups. X-rough-slide.jpg: small review copies. B/C-lane-numbers.json: per-lane numbers.
- scripts/ (see scripts/RUN.md): arcs.py (ball arcs), hmesh.py (height map), model.py, shadow.py (reach), render.py, rshadow.py, tex1.py, tex2.py, scene.py, build3d1.py, shot3d1.cjs (3D in three.js), slide2.py.
