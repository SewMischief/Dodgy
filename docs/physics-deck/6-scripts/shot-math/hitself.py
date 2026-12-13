# Fun page: shoot a ball up so it comes back down onto the shooter (Goldy, Dec 12, 2026, 4:20 PM PT).
# Target: a 1 inch circle at the launch point, 5 ft up (the barrel tip at shooting height). The ball must come back down
# through the 5 ft level within 0.5 inch of where it left. 3D RK4 with drag (model3 Cd), wind (steady, same at every height),
# and the Coriolis force of the Earth's spin at Seattle's latitude (47.6 N). Axes: x east, y north, z up (ft).
# Usage: python3 hitself.py OUT.json
import math, json, sys
from model3 import kball, G
OMEGA = 7.2921e-5; LAT = 47.6; MPH = 5280/3600
def fly_up(v0, k, tilt_deg, az_deg, wind=(0.0, 0.0), coriolis=True, lat=LAT, dt=2e-4, h0=5.0):
    """Tilt from vertical toward azimuth az (0 = north, 90 = east). Returns where it comes back down through h0, and stats."""
    th = math.radians(tilt_deg); az = math.radians(az_deg)
    v = [v0*math.sin(th)*math.sin(az), v0*math.sin(th)*math.cos(az), v0*math.cos(th)]; p = [0.0, 0.0, h0]
    la = math.radians(lat); W = (0.0, OMEGA*math.cos(la), OMEGA*math.sin(la)) if coriolis else (0.0, 0.0, 0.0)
    def acc(v):
        rx, ry, rz = v[0]-wind[0], v[1]-wind[1], v[2]; r = math.sqrt(rx*rx+ry*ry+rz*rz)
        cx = 2*(W[1]*v[2]-W[2]*v[1]); cy = 2*(W[2]*v[0]-W[0]*v[2]); cz = 2*(W[0]*v[1]-W[1]*v[0])
        return [-k*r*rx-cx, -k*r*ry-cy, -k*r*rz-G-cz]
    t = 0.0; top = h0
    while True:
        s = p+v
        def f(s): a = acc(s[3:]); return s[3:]+a
        k1 = f(s); k2 = f([s[i]+k1[i]*dt/2 for i in range(6)]); k3 = f([s[i]+k2[i]*dt/2 for i in range(6)]); k4 = f([s[i]+k3[i]*dt for i in range(6)])
        n = [s[i]+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6 for i in range(6)]; t += dt
        top = max(top, n[2])
        if n[5] < 0 and n[2] <= h0:
            q = (s[2]-h0)/(s[2]-n[2]); x = s[0]+q*(n[0]-s[0]); y = s[1]+q*(n[1]-s[1])
            sp = math.sqrt(sum((s[3+i]+q*(n[3+i]-s[3+i]))**2 for i in range(3)))
            return dict(x=x, y=y, miss_in=12*math.hypot(x, y), t=t-dt+q*dt, top=top, fps=sp)
        p, v = n[:3], n[3:]
def solve(v0, k, wind_from_az, wind_mph, coriolis=True, lat=LAT):
    """Find the tilt (degrees, any direction) that brings the ball back onto the launch point. Newton on (east, north) tilt."""
    w = wind_mph*MPH; wa = math.radians(wind_from_az); wind = (-w*math.sin(wa), -w*math.cos(wa))  # wind blows FROM wind_from_az
    def land(e, n):  # e, n = tilt components in degrees toward east and north
        tilt = math.hypot(e, n); az = math.degrees(math.atan2(e, n)) if tilt > 0 else 0.0
        r = fly_up(v0, k, tilt, az, wind, coriolis, lat); return r['x'], r['y'], r
    e, n = 0.0, 0.0
    for _ in range(12):
        x, y, r = land(e, n)
        if math.hypot(x, y) < 1e-5: break
        h = 1e-3; x1, y1, _ = land(e+h, n); x2, y2, _ = land(e, n+h)
        a, b, c, d = (x1-x)/h, (x2-x)/h, (y1-y)/h, (y2-y)/h; det = a*d-b*c
        e -= (d*x-b*y)/det; n -= (-c*x+a*y)/det
    tilt = math.hypot(e, n); az = math.degrees(math.atan2(e, n)) % 360
    return dict(tilt=tilt, az=az, east=e, north=n, ft_per_deg=math.hypot(a, c), **{k_: r[k_] for k_ in ('t', 'top', 'fps', 'miss_in')}, wind=(wind_from_az, wind_mph))
if __name__ == '__main__':
    out = {}
    k = kball(3.0, 0.685)
    # Coriolis alone: straight up, calm, Seattle
    r0 = fly_up(290, k, 0.0, 0.0, coriolis=True); r1 = fly_up(290, k, 0.0, 0.0, coriolis=False)
    out['straight_up_calm'] = dict(with_coriolis=r0, without=r1, coriolis_miss_in=r0['miss_in'], coriolis_east_in=r0['x']*12, coriolis_north_in=r0['y']*12)
    out['coriolis_by_lat'] = {lat: fly_up(290, k, 0.0, 0.0, lat=lat)['miss_in'] for lat in (0, 25, 40, 47.6, 60, 90)}
    # three ways (wind from the north = blows south, toward the shooter's face if facing north)
    ways = [('calm', 290, 0.0, 70, 0, 0), ('5 mph breeze', 290, 5.0, 70, 0, 0), ('10 mph wind, Denver', 280, 10.0, 70, 5280, 0)]
    out['ways'] = []
    for name, fps, mph, TF, el, waz in ways:
        kk = kball(3.0, 0.685, TF, el); s = solve(fps, kk, waz, mph)
        # how tight is it? the tilt window for a 1 inch circle (+-0.5 in), and what else breaks it
        win_deg = 2*(0.5/12)/s['ft_per_deg']
        tip_mm = 14*25.4*math.tan(math.radians(win_deg/2))   # barrel tip movement for half the window (14 in barrel)
        def miss_with(fps2=fps, mph2=mph, k2=kk, cor=True):
            w = mph2*MPH; wa = math.radians(waz); wind = (-w*math.sin(wa), -w*math.cos(wa))
            return fly_up(fps2, k2, s['tilt'], s['az'], wind, cor)['miss_in']
        s.update(name=name, fps0=fps, TF=TF, elev=el, window_deg=win_deg, tip_mm_half_window=tip_mm,
                 miss_if_1fps_fast=miss_with(fps2=fps+1), miss_if_wind_plus_0p1mph=miss_with(mph2=mph+0.1),
                 miss_if_no_coriolis_correction=None)
        out['ways'].append(s)
    # the calm-day shot: what the Coriolis correction is worth
    c = out['ways'][0]; out['calm_coriolis_tilt_deg'] = c['tilt']; out['calm_coriolis_az'] = c['az']
    # how many combos: speeds 270-300 every 5 fps x steady winds 0-10 mph every 1 mph x 3 air types -> one tilt each
    grid = []
    for fps in range(270, 301, 5):
        for mph in range(0, 11, 2):
            s = solve(fps, k, 0, mph); grid.append(dict(fps=fps, mph=mph, tilt=s['tilt'], window_deg=2*(0.5/12)/s['ft_per_deg'], t=s['t']))
    out['grid'] = grid
    json.dump(out, open(sys.argv[1], 'w'), indent=1)
    print(json.dumps({k_: v for k_, v in out.items() if k_ != 'grid'}, indent=1)[:4000])
    print('grid tilt range', min(g['tilt'] for g in grid), max(g['tilt'] for g in grid))
