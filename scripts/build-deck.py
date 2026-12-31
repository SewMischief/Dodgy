#!/usr/bin/env python3
"""Refresh the Library's physics deck from docs/physics-deck/ (the review package).

Run from the repo root after a new package lands in docs/physics-deck/:
    python3 scripts/build-deck.py
Needs Pillow (pip install pillow). Writes public/deck/:
  slides/NN.webp   1280 px slide pictures, review frame cropped off (opened one at a time)
  slides/NN-safe.webp   the same slide with dark = safe, for the flat shadow slide (from <picture>.safe.jpg)
  thumbs/NN.webp   400 px pictures for the slide grid
  anim/<id>.mp4    each video slide's film (the slideshow plays it in place on its slide)
  deck.json        titles, slide words, talking notes, and where each film sits on its slide
  shot-data.json   every CSV in 1-shot-data, as columns and rows
None of it is in the offline precache; each file is cached the first time it is opened.
"""
import csv, hashlib, json, re, shutil, sys
from pathlib import Path
from PIL import Image
import numpy as np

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

def film_box(slide, still):
    """Where the film's still sits on the 1920x1080 slide, as [x, y, w, h] fractions, so the slideshow plays the film
    in place. Stills are drawn 1:1 on the slide; a full-size still covers the whole slide."""
    W, H = slide.size
    w, h = still.size
    if w >= W or h >= H:
        return [0, 0, 1, 1]
    a = np.asarray(slide.convert('L'), dtype=np.float32)
    b = np.asarray(still.convert('L'), dtype=np.float32)
    def err(x, y, k):
        return np.abs(a[y:y + h:k, x:x + w:k] - b[::k, ::k]).mean()
    _, x0, y0 = min((err(x, y, 4), x, y) for y in range(0, H - h + 1, 4) for x in range(0, W - w + 1, 8))
    _, x, y = min((err(x, y, 2), x, y) for y in range(max(0, y0 - 4), min(H - h, y0 + 4) + 1)
                  for x in range(max(0, x0 - 8), min(W - w, x0 + 8) + 1))
    return [round(x / W, 5), round(y / H, 5), round(w / W, 5), round(h / H, 5)]

def num(s):
    try:
        f = float(s)
    except ValueError:
        return s
    if f == int(f) and abs(f) < 1e15 and '.' not in s:
        return int(f)
    return float(f'{f:.6g}')

def fingerprint():
    """One short code for every picture and film, checked again by src/library/deck.test.ts."""
    h = hashlib.sha256()
    for p in sorted(p.relative_to(OUT).as_posix() for d in ('slides', 'thumbs', 'anim') for p in (OUT / d).iterdir()):
        h.update(p.encode() + hashlib.sha256((OUT / p).read_bytes()).digest())
    return h.hexdigest()[:16]

def main():
    old = json.loads((OUT / 'deck.json').read_text()) if (OUT / 'deck.json').exists() else {}
    if OUT.exists():
        shutil.rmtree(OUT)
    for d in ('slides', 'thumbs', 'anim'):
        (OUT / d).mkdir(parents=True)
    text = sections((PICS / 'slide-text.md').read_text())
    notes = sections((PICS / 'talking-notes.md').read_text())
    # The flat shadow slide's words and notes with dark = safe.
    text_safe = sections((PICS / 'slide-text.safe.md').read_text())
    notes_safe = sections((PICS / 'talking-notes.safe.md').read_text())
    pics = {int(re.match(r'[A-Z]+-(\d+)-', p.name).group(1)): p for p in PICS.glob('*.jpg') if not p.name.endswith('.safe.jpg')}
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
        # A shadow slide has a second picture, with dark = safe; the slideshow's menu switches to it.
        other = pics[n].with_suffix('.safe.jpg')
        if other.exists():
            o = Image.open(other).convert('RGB').crop(SLIDE_BOX)
            o.resize((1280, round(1280 * o.height / o.width)), Image.LANCZOS).save(OUT / 'slides' / f'{n:02d}-safe.webp', quality=74, method=6)
            slide['safe'] = {'text': text_safe[n][1], 'notes': notes_safe[n][1]}
        # A video slide's film is 7-animations/<id>.mp4; still-<id>.jpg (a frame of it) finds where it sits on the slide.
        mp4 = PKG / '7-animations' / f'{sid}.mp4'
        if mp4.exists():
            shutil.copy(mp4, OUT / 'anim' / mp4.name)
            still = Image.open(mp4.with_name(f'still-{sid}.jpg')).convert('RGB')
            slide['clip'] = True
            slide['box'] = film_box(im, still)
        slides.append(slide)
    version = re.search(r'v[\d.]+', (PKG / 'README.md').read_text()).group(0)
    # Devices keep pictures and films under the package number, so new ones need a new number.
    # The old code stays until then, and deck.test.ts fails.
    files = fingerprint()
    stale = version == old.get('version') and files != old.get('files', files)
    (OUT / 'deck.json').write_text(json.dumps({'version': version, 'files': old['files'] if stale else files, 'slides': slides}, ensure_ascii=False, separators=(',', ':')))
    data = {}
    for f in sorted((PKG / '1-shot-data').glob('*.csv')):
        rows = list(csv.reader(f.open()))
        data[f.stem] = {'cols': rows[0], 'rows': [[num(c) for c in r] for r in rows[1:] if r]}
    (OUT / 'shot-data.json').write_text(json.dumps({'version': version, 'tables': data}, separators=(',', ':')))
    size = sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file())
    print(f'{len(slides)} slides, {len(data)} data tables, {sum(1 for x in slides if x.get('clip'))} films, {size / 1e6:.1f} MB in public/deck/')
    if stale:
        return f'Pictures or films changed, but the package is still {version}. Raise the number in the first line of docs/physics-deck/README.md, then run this again.'

if __name__ == '__main__':
    sys.exit(main())
