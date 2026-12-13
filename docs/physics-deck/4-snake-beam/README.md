# Snake beam dead zone (2D side view), v3
Audit F7: the beam now has its real depth (2.3 ft, from snake-3d-layout.json) and the dead zone is measured from the BACK face.
Method: shot-math/snake3.py. Lowest launch angle whose path stays at or above 2.5 ft over the whole top (front face to back face), then the first point behind the back face where that path drops to 16 in (a player lying down in gear).
Ball 3 g .685 at 290 fps, 70F sea level, dry air, Cd 0.4975 (k 0.00721 per ft). Shooting height 5 ft (the slides, since v4.1 / C21). The CSV keeps the 5 ft 8 in column as reference data only; Goldy dropped it from the deck.
The 1 ft target table from v1/v2 is dropped (Goldy set the prone target to 16 in).

Sensitivity at 40 ft from 5 ft: 3 g 260/300 fps 14.4/15.3 ft, 3.5 g 260/300 fps 14.6/15.5 ft (about a foot of spread).
