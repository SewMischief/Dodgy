# v5 part I (after v5 package): fun pages + manim example animations (Goldy, Dec 12, 4:17-4:21 PM PT).
# fun-self: shoot a ball up so it comes back onto the shooter (shot-math/hitself.py -> /tmp/v8/hitself.json).
# fun-limit: we missed our own 0.02 inch error limit (C37). anim-examples: three manim clips (source/anim/examples.py), last slide.
import json, os, base64
from v5a import PAINT, PDK, COOL, PAPER, MIST, SOFT, TXT, w, ic
H = json.load(open('/tmp/v8/hitself.json')); W = H['ways']; C0 = H['straight_up_calm']
BLOB = {'legs': ('/_blob/cba4bc12d569f74591ce602f3f89e85a', '/_blob/14dff9bcee7902600c743bde4cc680dc'),
        'lane': ('/_blob/5b764fcb4e953f7fc267947e807e20d2', '/_blob/68ab43a35a9294f65b6ba951db41ac3b'),
        'blooper': ('/_blob/14a20cf4c3e8752f9bfff98b99058377', '/_blob/dd12bad26cbe2e301c5aff3969341937')}
PREVIEW = os.environ.get('PREVIEW')  # set to embed stills as data URLs for local pictures only (never published)
def still(k):
    if PREVIEW: return 'data:image/jpeg;base64,'+base64.b64encode(open(f'/home/user/anim/still-{k.capitalize()}.jpg','rb').read()).decode()
    return BLOB[k][0]
def card(title, big, body, col=PAINT, i=1, wd=520):
    return f'''<div class="rise" style="width:{wd}px;background:#132A20;border-radius:24px;padding:26px 30px;box-sizing:border-box;--i:{i};">
<p style="font-size:26px;font-weight:600;color:{MIST};">{title}</p><p style="font-family:Oswald,Arial,sans-serif;font-size:56px;font-weight:600;color:{col};line-height:1.1;margin-top:6px;">{big}</p>
<p style="font-size:23px;line-height:1.35;margin-top:8px;">{body}</p></div>'''
def fun_self():
    c, b, d = W
    ways = card('1. Calm day, 290 fps', 'Straight up', f'Lean it just {c["tilt"]:.3f}° east to cancel the Earth\'s spin. Up {c["top"]:.0f} ft and back in {c["t"]:.1f} s.', PAPER, 1) + \
           card('2. 5 mph breeze, 290 fps', f'{b["tilt"]:.1f}° into the wind', f'The wind carries it back to you. Up {b["top"]:.0f} ft, back in {b["t"]:.1f} s.', PAINT, 2) + \
           card('3. 10 mph wind in Denver, 280 fps', f'{d["tilt"]:.1f}° into the wind', f'Thin air, higher climb: {d["top"]:.0f} ft, back in {d["t"]:.1f} s.', PAINT, 3)
    tight = [('How many combos?', 'Infinite', 'Every speed and every steady wind has exactly one tilt that works: about 1° into the wind per mph. All 42 we tried (270 to 300 fps, 0 to 10 mph) work.'),
             ('How exact?', f'{W[0]["window_deg"]:.2f}°', f'The whole 1 inch target is a {W[0]["window_deg"]:.2f}° window. The barrel tip must hold still to {W[0]["tip_mm_half_window"]:.2f} mm, under half a hair. The wind must hold to 0.005 mph: 0.1 mph more misses by {W[1]["miss_if_wind_plus_0p1mph"]:.0f} inches.'),
             ('Coriolis?', f'{C0["coriolis_miss_in"]:.2f} inch', f'Yes, a little. The Earth turns under the ball while it is up, so a straight-up shot lands {C0["coriolis_miss_in"]:.2f} inch west in Seattle. At the equator it is {H["coriolis_by_lat"]["0"]:.2f} inch: enough to miss a 1 inch target on its own.')]
    t2 = ''.join(card(a, b_, c_, COOL, 4+i) for i, (a, b_, c_) in enumerate(tight))
    w('fun-self', f'''<section id="fun-self" class="dark" data-transition="fade" style="padding-top:84px;">
<p class="eyebrow">Just for fun</p>
<h2>Can you shoot yourself? Three ways</h2>
<div style="display:flex;gap:32px;margin-top:30px;">{ways}</div>
<div style="display:flex;gap:32px;margin-top:28px;">{t2}</div>
<p class="foot">Target: a 1 inch circle at the barrel tip, 5 ft up. 3 g .685 paint, 70°F unless stated. Wind is steady and the same at every height (real wind is not). Seattle, 47.6° N. It comes back down at about {c["fps"]:.0f} fps, slow enough to probably bounce off your mask.</p>
</section>''')
def fun_limit():
    steps = card('We set the bar', '0.02 inch', 'Our own error limit for every shot 50 ft and out, checked against a second AI that rebuilt the math on its own.', COOL, 1) + \
            card('Then we missed it', '0.09 inch', 'Our aim angles were off by up to 0.09 inch at 230 to 280 ft. Not much, but more than our own limit.', PAINT, 2) + \
            card('The culprit', '0.0001 s', 'Our drag fit stopped one tiny time step past the 50 ft chrono mark, so drag came out 0.007% low.', PAPER, 3)
    w('fun-limit', f'''<section id="fun-limit" class="dark" data-transition="fade" style="padding-top:84px;">
<p class="eyebrow">Just for fun</p>
<h2>We missed our own error limit</h2>
<div style="display:flex;gap:32px;margin-top:40px;">{steps}</div>
<div class="rise" style="margin-top:36px;display:flex;align-items:center;gap:36px;--i:4;"><p style="font-family:Oswald,Arial,sans-serif;font-size:96px;font-weight:600;color:{COOL};line-height:1;">0.003 inch</p>
<p style="font-size:30px;line-height:1.35;width:900px;">After the fix, all 288 shots we compared agree within 0.003 inch. Not one number on any slide changed.</p></div>
</section>''')
def examples():
    clips = [('legs', 'A. Three 50 ft legs', 'One ball in real time: 0.93 s for 150 ft. Each leg times itself; dots every 0.05 s crowd together.'),
             ('lane', 'B. The lane closes sooner', 'Body depth (gray) is the same; the slow ball crossing your width (orange) grows at 150 ft.'),
             ('blooper', 'C. The ball that never arrives', 'True scale, 2× speed. Calm air, then a 10 mph headwind blows it back behind you.')]
    cells = ''.join(f'''<div class="rise" style="width:528px;--i:{i+1};"><img src="{still(k)}" data-video="{BLOB[k][1]}" alt="{t}: {d}" style="width:528px;height:297px;border-radius:14px;object-fit:cover;">
<p style="font-size:28px;font-weight:600;margin-top:16px;">{t}</p><p class="lbl" style="font-size:22px;margin-top:6px;">{d}</p></div>''' for i, (k, t, d) in enumerate(clips))
    w('anim-examples', f'''<section id="anim-examples" class="dark" data-transition="fade" style="padding-top:90px;">
<p class="eyebrow">For review · Animation examples</p>
<h2>Three rough animations, made with manim</h2>
<div style="display:flex;gap:40px;margin-top:44px;">{cells}</div>
<p class="foot">Rough examples for Goldy to review, not part of the talk yet. Made with manim (free, open source) from the deck's own numbers. 720p, 7 to 16 s each.</p>
</section>''')
if __name__ == '__main__':
    D = '/home/user/deck/project/deck.json'; O = json.load(open(D)); o = O['order']
    for sid in ('fun-self', 'fun-limit'):
        if sid not in o: o.insert(o.index('close'), sid)
    if 'anim-examples' not in o: o.append('anim-examples')
    O['sections']['s9'] = {'description': 'Just for fun: shooting yourself, and the error limit we missed.', 'start': 'fun-self'}
    O['sections']['s10'] = {'description': 'For review: animation examples made with manim.', 'start': 'anim-examples'}
    json.dump(O, open(D, 'w'), indent=1, ensure_ascii=False)
    fun_self(); fun_limit(); examples()
