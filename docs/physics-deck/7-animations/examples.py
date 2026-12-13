# Example animations for the paintball physics deck (manim Community 0.22, free/MIT).
# Render: /tmp/mvenv/bin/manim -qm --fps 30 examples.py Legs Lane Blooper   (720p30)
# Numbers come from the same model as the deck (source/shot-math/model3.py).
import sys, math, json
sys.path.insert(0, '/mnt/project-files/physics-deck/source/shot-math')
from model3 import kball, aim, fly, G
from manim import *

INK = '#0C1A14'; PAPER = '#F2EEE6'; PAINT = '#FF7A1F'; COOL = '#6CC3F0'; MIST = '#B7C8BE'; SOFT = '#4A5A50'
config.background_color = INK
HEAD = 'Oswald'; BODY = 'Inter'
def T(s, size=30, color=PAPER, font=BODY, weight=NORMAL): return Text(s, font=font, font_size=size, color=color, weight=weight)
def H(s, size=46, color=PAPER): return Text(s, font=HEAD, font_size=size, color=color, weight=SEMIBOLD)
K3 = kball(3.0, 0.685)

def path(v0, k, a_deg, wind=0.0, dt=1e-3, h0=5.0):
    """x, y, t samples until the ball hits the ground (RK4, same physics as model3). wind = tailwind ft/s (negative = headwind)."""
    a = math.radians(a_deg); s = [0.0, h0, v0*math.cos(a), v0*math.sin(a)]; t = 0.0; out = [(0.0, h0, 0.0)]
    def f(s):
        rx = s[2]-wind; ry = s[3]; r = math.hypot(rx, ry); return [s[2], s[3], -k*r*rx, -k*r*ry-G]
    while True:
        k1 = f(s); k2 = f([s[i]+k1[i]*dt/2 for i in range(4)]); k3 = f([s[i]+k2[i]*dt/2 for i in range(4)]); k4 = f([s[i]+k3[i]*dt for i in range(4)])
        n = [s[i]+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6 for i in range(4)]; t += dt
        if n[1] <= 0:
            q = s[1]/(s[1]-n[1]); out.append((s[0]+q*(n[0]-s[0]), 0.0, t-dt+q*dt)); return out
        s = n; out.append((s[0], s[1], t))
def at(p, t):
    if t >= p[-1][2]: return p[-1]
    lo, hi = 0, len(p)-1
    while hi-lo > 1:
        m = (lo+hi)//2
        if p[m][2] <= t: lo = m
        else: hi = m
    a, b = p[lo], p[hi]; q = (t-a[2])/(b[2]-a[2]); return (a[0]+q*(b[0]-a[0]), a[1]+q*(b[1]-a[1]), t)

class Legs(Scene):
    """A: one 150 ft shot at 290 fps in real time (Goldy, 4:40 PM PT); each 50 ft leg times itself."""
    def construct(self):
        SLOW = 1.0  # real time
        a = aim(290, K3, 150.0); P = path(290, K3, a, dt=2e-4)
        P = [p for p in P if p[0] <= 150.5]
        tl = []
        for x in (50, 100, 150):
            i = next(j for j, p in enumerate(P) if p[0] >= x); A, B = P[i-1], P[i]; tl.append(A[2]+(x-A[0])/(B[0]-A[0])*(B[2]-A[2]))
        legs = [tl[0], tl[1]-tl[0], tl[2]-tl[1]]
        title = H('Same 50 feet, three times').to_edge(UP, buff=0.5).to_edge(LEFT, buff=0.7)
        sub = T('One 3 g ball at 290 fps, in real time', 24, MIST).next_to(title, DOWN, aligned_edge=LEFT, buff=0.15)
        X0, X1, Y = -5.6, 5.6, -0.4; sx = (X1-X0)/150
        X = lambda x: X0+x*sx
        cols = [PAPER, '#F2A36B', PAINT]
        track = VGroup(*[Line([X(50*i), Y, 0], [X(50*i+50), Y, 0], color=cols[i], stroke_width=10, stroke_opacity=0.25) for i in range(3)])
        ticks = VGroup(*[Line([X(x), Y-0.25, 0], [X(x), Y+0.25, 0], color=MIST, stroke_width=3) for x in (0, 50, 100, 150)])
        tl_lab = VGroup(*[T(f'{x} ft', 22, MIST).next_to([X(x), Y-0.25, 0], DOWN, buff=0.12) for x in (0, 50, 100, 150)])
        boxes = VGroup(*[VGroup(T(f'Leg {i+1}', 24, cols[i], weight=BOLD), T('0.00 s', 40, cols[i], font=HEAD)).arrange(DOWN, buff=0.1).move_to([X(50*i+25), 1.3, 0]) for i in range(3)])
        clock = VGroup(T('In the air', 22, MIST), T('0.00 s', 34, PAPER, font=HEAD)).arrange(RIGHT, buff=0.25).to_corner(DR, buff=0.6)
        self.add(title, sub, track, ticks, tl_lab, boxes, clock)
        tt = ValueTracker(0.0)
        ball = always_redraw(lambda: Dot([X(at(P, tt.get_value())[0]), Y, 0], radius=0.13, color=PAINT))
        def upd_box(m, i):
            t = tt.get_value(); start = [0, tl[0], tl[1]][i]; v = min(max(t-start, 0), legs[i])
            new = T(f'{v:.2f} s', 40, cols[i], font=HEAD).move_to(m[1]); m[1].become(new)
        for i, b in enumerate(boxes): b.add_updater(lambda m, i=i: upd_box(m, i))
        clock.add_updater(lambda m: m[1].become(T(f'{tt.get_value():.2f} s', 34, PAPER, font=HEAD).move_to(m[1], aligned_edge=LEFT)))
        # a trail dot every 0.05 s: they crowd together as the ball slows
        trail = VGroup(); self.add(trail)
        marks = [0.05*i for i in range(1, 19)]
        def upd_trail(m):
            t = tt.get_value(); n = len([s for s in marks if s <= t])
            while len(m) < n: m.add(Dot([X(at(P, marks[len(m)])[0]), Y, 0], radius=0.05, color=MIST))
        trail.add_updater(upd_trail)
        self.add(ball); self.wait(1.0)
        self.play(tt.animate.set_value(tl[2]), run_time=tl[2]*SLOW, rate_func=linear)
        for b in boxes: b.clear_updaters()
        clock.clear_updaters(); trail.clear_updaters()
        self.wait(0.4)
        note = T(f'The last leg takes {legs[2]/legs[0]:.1f}× as long as the first. The ball is slower out there.', 28, PAPER).to_edge(DOWN, buff=1.2)
        sub2 = T('Dots: every 0.05 s', 20, MIST).next_to(note, DOWN, buff=0.2)
        self.play(FadeIn(note, shift=UP*0.2), FadeIn(sub2)); self.play(Indicate(boxes[2], color=PAINT, scale_factor=1.15)); self.wait(2.5)

class Lane(Scene):
    """B: why a lane at 150 ft is harder to run through than at 100 ft (10.5 balls a second, fast sprinter 30 ft/s)."""
    def construct(self):
        S = json.load(open('/tmp/v6/stream6.json'))
        gap = 1/10.5; depth = (15+0.685)/12/30
        rows = [(100, S['ball']['100']['fps']), (150, S['ball']['150']['fps'])]
        title = H('Why the lane closes sooner at 150 ft').to_edge(UP, buff=0.5).to_edge(LEFT, buff=0.7)
        sub = T('10.5 balls a second. A fast sprinter (30 ft/s) runs across the stream.', 24, MIST).next_to(title, DOWN, aligned_edge=LEFT, buff=0.15)
        self.add(title, sub)
        X0, W = -3.9, 9.4; SPAN = 0.5   # half a second of the stream
        sx = W/SPAN; X = lambda t: X0+t*sx
        n = int(SPAN/gap)+1
        groups = []
        for r, (d, v) in enumerate(rows):
            y = 0.9-r*2.2
            lab = VGroup(T(f'{d} ft out', 30, PAPER, weight=BOLD), T(f'ball at {v:.0f} fps', 22, MIST)).arrange(DOWN, aligned_edge=LEFT, buff=0.08).next_to([X0-0.6, y, 0], LEFT, buff=0)
            base = Rectangle(width=W, height=0.6, stroke_width=0, fill_color='#1E3A2C', fill_opacity=1).move_to([X0+W/2, y, 0])
            self.add(lab, base)
            groups.append((y, v, base))
        # step 1: balls pass every 95 ms
        ballmarks = VGroup(*[Line([X(i*gap), y-0.38, 0], [X(i*gap), y+0.38, 0], color=PAPER, stroke_width=4) for (y, v, b) in groups for i in range(n)])
        cap = T('A ball passes every 95 ms', 28, PAPER).to_edge(DOWN, buff=0.9)
        self.play(LaggedStart(*[Create(m) for m in ballmarks], lag_ratio=0.05), FadeIn(cap)); self.wait(0.8)
        # step 2: the runner's own body depth: same at both distances
        grey = VGroup(*[Rectangle(width=depth*sx, height=0.6, stroke_width=0, fill_color=MIST, fill_opacity=0.55).move_to([X(i*gap), y, 0]) for (y, v, b) in groups for i in range(n)])
        cap2 = T(f'Your body is 15 inches deep: {depth*1000:.0f} ms to run past each ball. Same at both distances.', 26, PAPER).to_edge(DOWN, buff=0.9)
        self.play(FadeIn(grey), Transform(cap, cap2)); self.wait(1.5)
        # step 3: the ball crossing your 18 inch width: longer when the ball is slow
        ors = VGroup()
        for (y, v, b) in groups:
            cross = 1.5/v
            for i in range(n):
                ors.add(Rectangle(width=cross*sx, height=0.6, stroke_width=0, fill_color=PAINT, fill_opacity=0.9).move_to([X(i*gap)+depth*sx/2+cross*sx/2, y, 0]))
        cap3 = T(f'The ball crosses your 18 inch width: {1.5/rows[0][1]*1000:.0f} ms at 100 ft, {1.5/rows[1][1]*1000:.0f} ms at 150 ft (it is slower).', 26, PAPER).to_edge(DOWN, buff=0.9)
        self.play(GrowFromEdge(ors, LEFT), Transform(cap, cap3), run_time=1.2); self.wait(1.5)
        # step 4: what's left over is your chance
        res = VGroup()
        for (y, v, b), key in zip(groups, ('100_fast', '150_fast')):
            p = S['cross'][key]['p']['10.5']['exact']
            res.add(VGroup(T(f'{p*100:.0f}%', 44, COOL, font=HEAD), T('open', 22, COOL)).arrange(DOWN, buff=0.02).move_to([X0+W+0.85, y, 0]))
        cap4 = T('The dark gaps are your chance to get through. The slow ball leaves less of them.', 26, PAPER).to_edge(DOWN, buff=0.9)
        self.play(FadeIn(res, shift=LEFT*0.2), Transform(cap, cap4)); self.play(Indicate(res[1], color=PAINT)); self.wait(3)

class Blooper(Scene):
    """C: a nearly straight-up lob (89.3°) at 290 fps: calm air vs a 10 mph headwind. True scale, 2x speed."""
    def construct(self):
        a = 89.27871373293684; W = 10*5280/3600
        calm = path(290, K3, a); wind = path(290, K3, a, wind=-W)
        title = H('Blooper: the ball that never arrives').to_edge(UP, buff=0.45).to_edge(LEFT, buff=0.7)
        sub = T('Tilted 89.3°, nearly straight up, 290 fps. Drawn to true scale, 2× speed.', 22, MIST).next_to(title, DOWN, aligned_edge=LEFT, buff=0.12)
        sc = 4.9/215; GX = 4.4; GY = -3.3
        P = lambda x, y: [GX+x*sc, GY+y*sc, 0]
        ground = Line(P(-110, 0), P(60, 0), color=MIST, stroke_width=3)
        gl = VGroup(*[T(f'{x} ft', 18, MIST).next_to(P(x, 0), DOWN, buff=0.1) for x in (-100, -50, 0)])
        shooter = VGroup(Line(P(0, 0), P(0, 5.83), color=PAPER, stroke_width=5), Dot(P(0, 5.83), radius=0.06, color=PAPER))
        hl = T('200 ft up', 18, MIST).next_to(P(-110, 200), UP, buff=0.08, aligned_edge=LEFT); hline = DashedLine(P(-110, 200), P(60, 200), color=SOFT, stroke_width=2)
        self.add(title, sub, ground, gl, shooter, hline, hl)
        tt = ValueTracker(0.0)
        def run(pth, color, label):
            ball = always_redraw(lambda: Dot(P(*at(pth, tt.get_value())[:2]), radius=0.1, color=color))
            trace = always_redraw(lambda: VMobject(stroke_color=color, stroke_width=4).set_points_as_corners([P(x, y) for x, y, t in pth if t <= tt.get_value()] or [P(0, 5), P(0, 5)]))
            self.add(trace, ball); tt.set_value(0)
            self.play(tt.animate.set_value(pth[-1][2]), run_time=pth[-1][2]/2, rate_func=linear)
            self.remove(trace, ball); tr = VMobject(stroke_color=color, stroke_width=4).set_points_as_corners([P(x, y) for x, y, t in pth])
            end = Dot(P(pth[-1][0], 0), radius=0.12, color=color); self.add(tr, end)
            lab = T(label, 22, color).next_to(end, UP+(RIGHT if pth[-1][0] > -20 else LEFT), buff=0.2); self.play(FadeIn(lab)); return VGroup(tr, end, lab)
        c1 = T('Calm air', 26, PAPER, weight=BOLD).to_edge(LEFT, buff=0.7).shift(UP*1.2)
        self.play(FadeIn(c1)); g1 = run(calm, PAPER, f'lands {calm[-1][0]:.0f} ft out'); self.wait(0.5)
        arrows = VGroup(*[Arrow(P(60, y), P(15, y), color=COOL, stroke_width=4, buff=0, max_tip_length_to_length_ratio=0.25) for y in (60, 120, 180)])
        c2 = T('10 mph headwind', 26, COOL, weight=BOLD).next_to(c1, DOWN, aligned_edge=LEFT, buff=0.3)
        self.play(FadeIn(c2), LaggedStart(*[GrowArrow(x) for x in arrows], lag_ratio=0.2)); g2 = run(wind, PAINT, f'lands {-wind[-1][0]:.0f} ft BEHIND you')
        note = VGroup(T('Our aiming math sat waiting', 26, PAPER), T('for it to reach the target.', 26, PAPER), T('It never does.', 26, PAINT, weight=BOLD)).arrange(DOWN, aligned_edge=LEFT, buff=0.12).to_edge(LEFT, buff=0.7).shift(DOWN*1.2)
        self.play(FadeIn(note, shift=UP*0.2)); self.wait(3)
