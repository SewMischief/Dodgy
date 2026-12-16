#!/usr/bin/env python3
"""Refresh the Library's physics deck from docs/physics-deck/ (the review package).

Run from the repo root after a new package lands in docs/physics-deck/:
    python3 scripts/build-deck.py
Needs Pillow (pip install pillow). Writes public/deck/:
  slides/NN.webp   1280 px slide pictures, review frame cropped off (opened one at a time)
  thumbs/NN.webp   400 px pictures for the slide grid
  anim/<id>.mp4    each video slide's film, with a <id>.webp poster (played only when tapped)
  deck.json        titles, slide words, and talking notes
  shot-data.json   every CSV in 1-shot-data, as columns and rows
None of it is in the offline precache; each file is cached the first time it is opened.
"""
import csv, json, re, shutil, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PKG = ROOT / 'docs' / 'physics-deck'
PICS = PKG / '5-deck-text-and-pictures'
OUT = ROOT / 'public' / 'deck'
SLIDE_BOX = (40, 40, 1960, 1120)

def sections(md):
    """'## N. Title ...' blocks -> {N: (heading, body)}."""
    out = {}
    for m in re.finditer(r'^## (\d+)\. (.+?)\n(.*?)(?=^## \d+\. |\Z)', md, re.S | re.M):
        out[int(m.group(1))] = (m.group(2).strip(), m.group(3).strip())
    return out

def num(s):
    try:
        f = float(s)
    except ValueError:
        return s
    if f == int(f) and abs(f) < 1e15 and '.' not in s:
        return int(f)
    return float(f'{f:.6g}')

def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    for d in ('slides', 'thumbs', 'anim'):
        (OUT / d).mkdir(parents=True)
    text = sections((PICS / 'slide-text.md').read_text())
    notes = sections((PICS / 'talking-notes.md').read_text())
    pics = {int(re.match(r'[A-Z]+-(\d+)-', p.name).group(1)): p for p in PICS.glob('*.jpg')}
    slides = []
    for n in sorted(text):
        head, body = text[n]
        m = re.match(r'(.+?) \(`([^`]+)`, picture ([A-Z]+)\)$', head)
        title, sid, letter = (m.group(1), m.group(2), m.group(3)) if m else (head, f's{n}', '')
        # The package pictures carry Goldy's review frame (40 px border, caption strip); the app shows the bare 1920x1080 slide.
        im = Image.open(pics[n]).convert('RGB').crop(SLIDE_BOX)
        im.resize((1280, round(1280 * im.height / im.width)), Image.LANCZOS).save(OUT / 'slides' / f'{n:02d}.webp', quality=74, method=6)
        im.resize((400, round(400 * im.height / im.width)), Image.LANCZOS).save(OUT / 'thumbs' / f'{n:02d}.webp', quality=60, method=6)
        slide = {'n': n, 'id': sid, 'title': title, 'text': body, 'notes': notes.get(n, ('', ''))[1]}
        # A video slide's film is 7-animations/<id>.mp4, with still-<id>.jpg as its poster.
        mp4 = PKG / '7-animations' / f'{sid}.mp4'
        if mp4.exists():
            shutil.copy(mp4, OUT / 'anim' / mp4.name)
            still = Image.open(mp4.with_name(f'still-{sid}.jpg')).convert('RGB')
            still.resize((960, round(960 * still.height / still.width)), Image.LANCZOS).save(OUT / 'anim' / f'{sid}.webp', quality=65)
            slide['clip'] = True
        slides.append(slide)
    version = re.search(r'v[\d.]+', (PKG / 'README.md').read_text()).group(0)
    (OUT / 'deck.json').write_text(json.dumps({'version': version, 'slides': slides}, ensure_ascii=False, separators=(',', ':')))
    data = {}
    for f in sorted((PKG / '1-shot-data').glob('*.csv')):
        rows = list(csv.reader(f.open()))
        data[f.stem] = {'cols': rows[0], 'rows': [[num(c) for c in r] for r in rows[1:] if r]}
    (OUT / 'shot-data.json').write_text(json.dumps({'version': version, 'tables': data}, separators=(',', ':')))
    size = sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())
    print(f'{len(slides)} slides, {len(data)} data tables, {sum(1 for x in slides if x.get('clip'))} films, {size / 1e6:.1f} MB in public/deck/')

if __name__ == '__main__':
    sys.exit(main())
