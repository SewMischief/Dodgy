# Paintball physics: review package v5.8 (Dec 16, 2026)

**v5.8** matches the deck as it stands now (76 slides): C57 fixes wording on ten slides (F37 to F44: tilt title, steepest-on-this-slide, lobs to 90°, 4 g row marked over the legal max, mild calm day, 89.3°, .718 not legal, 0.09 inch off, legs rounded to 0.934 s) and C58 adds 10 mph wind cones (with an NXL rule check) and a level 0° shot on the flat-shot slide; C60 puts every test setup and number in the notes; C61 (sightline thread) redoes the shadow map for 3 v 3 and adds a 3D flyover film; C62 applies review fixes R1 to R9 (16 in lying target, snake slide counts, note fixes, and a new order that ends on "Same gun. Same aim. A different sport."). **v5.7** C56 opens and closes the deck with a massive Dodgy face stamped "ROUGH DRAFT" and "NOT FOR PUBLIC RELEASE". **v5.6** C55 caps the green "best" ball at 3.5 g, the ASTM F1979 maximum (was 4 g), redoes every green number, and adds three slides: paint and gun rules (ASTM and NXL 2026), drop vs throw vs shot (data 21), and .685 vs .693 at 150 ft (data 22). **v5.5** C54 adds a true-scale splatter chart at 120 ft (data 20), labels the paint speed lines with fps and energy, and ends on the Dodgy logo. **v5.4** added eleven looping films (C50 to C53; 7-animations/, one per video slide, named by slide id) and Goldy's Dec 15-16 comments (launch, flight time, arcs, lobs in 3D, barrel film, one snake-beam film, wind joystick, real-curve heights). **v5.3** added two barrel slides after "The ball and the barrel" (C47 to C49: the ball's 8 ms in the barrel, animated in the deck, and push by paint weight; data 18 and 19). v5.2 added C44 to C46 (checker F35 and F36, joules on the impact slides). v5.1 added C39 to C43: two fun pages (shoot yourself, with Coriolis; we missed our own error limit), a Coriolis card on "Things that surprised us", and three rough manim animations on the last slide (7-animations/, clip A in real time).

**v5** follows Goldy's full review of v4.1: the deck grew from 44 to 62 slides (air one variable at a time, movement, rate of fire, paint size, discoveries, blooper), the checker's Dec 12 bundles were compared row by row, and that check found and fixed a small bug in our drag fit. Everything that changed since v1 is in CHANGES-since-v1.md (v2: C1 to C7, v3: C8 to C16, v4: C17 to C20, v4.1: C21, **v5: C22 to C38, v5.1: C39 to C43, v5.2: C44 to C46, v5.3: C47 to C49, v5.4: C50 to C53, v5.5: C54, v5.6: C55, v5.7: C56, v5.8: C57 to C62**). WHAT-CHANGED-v5.8.md is a short copy-ready summary.

**Error limit (Goldy, C38): 0.02 inch at every distance of 50 ft or more.** 2-checker-compare/ holds 288 shots recomputed with our model against the checker's independent numbers (target heights, 1 mm tip, shooting heights, 116 grid shots with wind from every clock direction, 40 extended-table rows). After C37, every compared value at 50 ft and beyond agrees within 0.003 inch (aim, hit point, and drift); aim angles match to 0.0001°. The only remaining gaps are humid-air rows (different water-vapor formulas), all under 0.002 inch.

Please check the math, the assumptions, and whether each number on the slides matches the data. Point out anything wrong, unclear, or too confident. New findings start at F35.

**Single-checked numbers** (computed here only; Goldy chose not to have them re-checked): the shadow dead shares (19% lined up, 15% after one step), the 330 sq ft opened by the step, and the snake 3D volume and ground dead-zone areas. The rate-of-fire and off-the-break chances (C31, C33) and the shoot-yourself numbers with Coriolis (C39) are also single-checked so far.

## What's here
| Folder | What it has |
|---|---|
| 0-compare | key-numbers-v3.csv: v3 key numbers with exact inputs and the other AI's first draft (kept from v4.1 for history). |
| 1-shot-data | All shot data, re-run with the fixed drag fit. NEW in v5: 14 (10 / 10.5 / 15.4 balls per second), 15 air one variable at a time, 16 rate-of-fire crossings, 17 off the break, v5-*.json raw outputs, shot-data-v5.xlsx. See its README.txt. |
| 2-checker-compare | NEW: compare7.csv / compare7.json, our model vs the checker's bundle, row by row. |
| 3-dead-zones | Dead-zone thread's key numbers with inputs, lane numbers, README, 3D snake layout (unchanged since v4.1). |
| 4-snake-beam | 2D snake beam dead zones, 5 ft shooting height (unchanged since v4.1). |
| 5-deck-text-and-pictures | Every word on every slide (slide-text.md), talking notes, and a picture of each of the 76 slides. |
| 7-animations | The eleven slide films (mp4, H.264, 60 fps), named by slide id, each with a still. Made with Lemo-Opuscar (free, open source); film sources in 6-scripts/films/. |
| 6-scripts | shot-math (model3.py, test_model3.py, every data script), deck-builders (v5 slide builders and pack5.py), dead-zone (see its RUN.md). |

## The model, in one place
- Point mass, quadratic drag, gravity 32.174 ft/s², 3D with wind (relative airspeed). RK4, 1e-4 s steps.
- Drag: Cd 0.497503, fit so a 3 g .683 ball goes from 290.52 to 205.71 fps over exactly 50 ft at 1,000 ft, 70°F (DXS Silver chrono test; mcarterbrown, First Strike thread). k = ρ·Cd·A/(2m) per ball and air. Dry air unless stated: ρ = p/(287.05·T), p = 101,325·(1 − 2.25577e-5·h)^5.25588; humid air uses a Magnus-type vapor pressure. 3 g .685 at 70°F sea level: k = 0.0072081 per ft.
- Shots leave a 5 ft shooting height and are aimed (lowest arc, 15° max) at a 3.5 ft target. Crosswind drift: aimed for calm air, then the wind is added. Red is aimed into its headwind.
- A shot that stalls short of its target (a steep lob into a strong headwind) counts as "never arrives" after 30 s.
- Force = energy ÷ 1/3 in of crush (a guess, no source). Spread = a typical field estimate, not measured. Rate of fire assumes a perfect stream (no spread), a body 15 in deep and 18 in wide.
- Not modeled: spin, Cd changes with speed, non-round paint.
- Dead-zone pictures use drag k 0.00715 (the dead-zone thread did not re-run; about 0.8% less drag, under 0.1 ft of effect).
