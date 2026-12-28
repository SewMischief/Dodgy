#!/bin/sh
# Makes the game's players again: src/play/player.json and src/play/player.webp. About 4 minutes. Needs Python 3.13, and:
#   pip install bpy numpy scipy scikit-image pillow xatlas     (all free; bpy is Blender)
# Work files go in /tmp/players, or wherever WORK says. After a change to the paint alone, run only the last two lines.
set -e
cd "$(dirname "$0")"
PY=${PY:-python3}
$PY cloth.py jersey & $PY cloth.py pants & $PY gear.py
wait
$PY low.py
$PY uv.py
$PY paint.py
$PY pack.py
