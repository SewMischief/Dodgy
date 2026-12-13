# Re-running the dead zones (audit F25)

Inputs: 3 g ball, .685, 290 fps, drag k = 0.00715 per ft (sea level, 70°F; chrono fit 0.0069 × 1.037), g = 32.174 ft/s², 5 ft shooting height, low arc only (max 15°), no wind, no spin.

The scripts use fixed folders. Copy them like this, then run in order:

1. Copy `scripts/*.py`, `scripts/*.cjs`, `scripts/fly290_5ft.json`, and `scripts/data/*` into `/tmp/dz/`. Copy `scripts/snake3d/*` into `/tmp/dz/snk/`.
2. `python3 hmesh.py` builds the 0.25 ft height map from the app's real bunker meshes in `data/scene.json` (HM, ID, BLOCK, TALL).
3. `for t in 3.5 3.0 2.5 2.0 5.0; do python3 arcs.py $t; done` builds the aimed-arc tables (1 ft steps, 1 to 200 ft).
4. `python3 flyT.py 5.0 /tmp/dz/fly290_5ft.json` builds flight times to a 5 ft target (already included).
5. Break timing (B, C): `V=B python3 render.py 1.0 B.png` and `V=C python3 render.py 1.0 C.png`. Numbers go to info-B.json and info-C.json.
6. Shadows (D, F, G, H): `python3 shadow.py 0.25` and `MODEL=step python3 shadow.py 0.25`, then `rshadow.py` (D), `tex1.py` (F), `tex2.py G` / `tex2.py H`, `build3d1.py`, and `node shot3d1.cjs` (3D pictures; needs three.js in /tmp/dz3/node_modules).
7. Snake beam scene (J): `V0=290 python3 arcsV.py 1.333` (plus 5.0 and the 0.05 to 3.5 ft slices for the volume), then in /tmp/dz/snk: `python3 dz290.py 290`, `python3 shot290.py 290`, `python3 vol.py`, `python3 deadpng.py deadF6_290.npy dead.png`. Pictures: entry.ts bundled with esbuild, rendered with shot.cjs.

Not included: the app's source meshes (already baked into data/scene.json) and node_modules.
