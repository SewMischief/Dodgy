# Re-running the dead zones (audit F25)

Inputs: 3 g ball, .685, 290 fps, drag k = 0.00715 per ft (sea level, 70°F; chrono fit 0.0069 × 1.037), g = 32.174 ft/s², 5 ft shooting height, low arc only (max 15°), no wind, no spin.

The scripts use fixed folders. Copy them like this, then run in order:

1. Copy `scripts/*.py`, `scripts/*.cjs`, `scripts/fly290_5ft.json`, and `scripts/data/*` into `/tmp/dz/`. Copy `scripts/snake3d/*` into `/tmp/dz/snk/`.
2. `python3 hmesh.py` builds the 0.25 ft height map from the app's real bunker meshes in `data/scene.json` (HM, ID, BLOCK, TALL).
3. `for t in 3.5 3.0 2.5 2.0 5.0; do python3 arcs.py $t; done` builds the aimed-arc tables (1 ft steps, 1 to 200 ft).
4. `python3 flyT.py 5.0 /tmp/dz/fly290_5ft.json` builds flight times to a 5 ft target (already included).
5. Break timing (B, C): `V=B python3 render.py 1.0 B.png` and `V=C python3 render.py 1.0 C.png`. Numbers go to info-B.json and info-C.json.
6. Shadows (D, F, G, H): `python3 shadow.py 0.25` and `MODEL=step python3 shadow.py 0.25`, then `rshadow.py` (D), `tex1.py` (F), `tex2.py G` / `tex2.py H`, `build3d1.py`, and `node shot3d1.cjs` (3D pictures; needs three.js in /tmp/dz3/node_modules).
7. Snake beam scene (slides 30 to 32; lying player 18 in), as of Dec 29:
   - `for t in 1.5 5.0; do V0=290 python3 arcsV.py $t; done`, then in /tmp/dz/snk: `python3 dz290.py 290` (98 sq ft where the lying player can't be hit) and `python3 shot290.py 290` (the lowest shot; data.js holds its direction). `python3 vol.py` gives the volume; first run arcsV.py for every height in its list (`hs`).
   - The figures and their loader left the app in v3.43, so draw from the commit that still has them: `git worktree add --detach /tmp/oldw 1e792b1`, link node_modules into it, and copy entry.ts to /tmp/oldw/snk/, index.html to /tmp/oldw/snk.html, vite.config.mjs to /tmp/oldw/v.config.mjs, and data.js to /tmp/oldw/public/.
   - `python3 ground.py` writes the lit ground and its exact edge. Start `npx vite --config v.config.mjs --configLoader runner` in /tmp/oldw, run `bash draw.sh "&lit=1&men=161616,161616"`, then `node slides.cjs lit <folder>` for the labeled slides.

Not included: the app's source meshes (already baked into data/scene.json) and node_modules.
