import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunAt } from './sun.ts';
import { bearingToAz, northFromHeading, sunSpotOf, windFor } from './field.ts';
import { driftAlong } from './drift.ts';
import { addMinutes, dateOfDay, to24, venueMoment } from './time.ts';
import { overMatch, type Hourly } from './forecast.ts';
import { ourMatches } from './matches.ts';

const near = (a: number, b: number, tol: number, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} vs ${b}`);

test('sun: Seattle at the June solstice, local noon-ish, is high in the south', () => {
  // Solar noon in Seattle on 2026-06-21 is about 20:12 UTC.
  const s = sunAt(new Date(Date.UTC(2026, 5, 21, 20, 12)), 47.61, -122.33);
  near(s.el, 65.8, 0.7, 'elevation');
  near(s.bearing, 180, 3, 'bearing');
});

test('sun: Kissimmee mid-March 9 AM is low in the east-southeast', () => {
  const s = sunAt(venueMoment('2026-03-14T09:00', 'America/New_York'), 28.29, -81.41);
  // Worked by hand: 9 AM EDT is about 4.5 hours before solar noon there, so about 18° high, bearing about 103°.
  near(s.el, 17.9, 1, 'elevation');
  near(s.bearing, 103, 2, 'bearing');
});

test('venue clock turns into the right moment, with daylight saving', () => {
  assert.equal(venueMoment('2026-03-14T09:00', 'America/New_York').toISOString(), '2026-03-14T13:00:00.000Z');
  assert.equal(venueMoment('2026-01-10T09:00', 'America/New_York').toISOString(), '2026-01-10T14:00:00.000Z');
});

test('schedule days and times', () => {
  assert.equal(dateOfDay('2026-03-13', 'Fri'), '2026-03-13');
  assert.equal(dateOfDay('2026-03-13', 'Sun'), '2026-03-15');
  assert.equal(to24('9:00 AM'), '09:00');
  assert.equal(to24('12:30 PM'), '12:30');
  assert.equal(to24('12:10 am'), '00:10');
  assert.equal(to24('1:45 PM'), '13:45');
  assert.equal(addMinutes('2026-03-14T23:30', 60), '2026-03-15T00:30');
});

test('field angle: compass turns with the field, never plain north/south', () => {
  // North set straight up the 2D screen (az 180): east is then to the right (az 90).
  assert.equal(bearingToAz(0, 180), 180);
  assert.equal(bearingToAz(90, 180), 90);
  // iPad top pointing down the field at a heading of 90° (east): +x is east, so north is up the screen.
  assert.equal(northFromHeading(90), 180);
  // Sun in the east with the field turned that way shines from the right.
  assert.deepEqual(sunSpotOf({ bearing: 90, el: 30.4 }, 180), { az: 90, el: 30 });
  // Always daylight: a sun under the horizon is drawn just above it.
  assert.equal(sunSpotOf({ bearing: 270, el: -5 }, 180).el, 3);
});

test('wind: a west wind is a tailwind shooting east and pushes right when shooting north', () => {
  const north = 180; // north up the screen, east to the right
  const east = windFor(270, 10, north, 90); // from the west, shooting east (+x)
  near(east.tail, 10, 1e-9);
  near(east.right, 0, 1e-9);
  const up = windFor(270, 10, north, 180); // shooting north (up the screen)
  near(up.tail, 0, 1e-9);
  near(up.right, 10, 1e-9);
  // Field turned so north points down the field (+x): shooting down the field is now shooting north.
  const turned = windFor(270, 10, 90, 90);
  near(turned.tail, 0, 1e-9);
  near(turned.right, 10, 1e-9);
  // ...and shooting across (+y) is now shooting east: a tailwind.
  near(windFor(270, 10, 90, 0).tail, 10, 1e-9);
});

test('drift: 10 mph crosswind pushes a 150 ft shot over a foot, calm 70°F barely moves', () => {
  const calm = driftAlong({ tempF: 70, rh: 0, elevFt: 0, windMph: 0, windFrom: 0 }, 180, 90);
  for (const d of calm) {
    near(d.rightIn, 0, 1e-6);
    near(d.upIn, 0, 0.05, 'calm up ' + d.dist);
  }
  const cross = driftAlong({ tempF: 70, rh: 0, elevFt: 0, windMph: 10, windFrom: 180 }, 180, 90); // from the south, shooting east
  assert.ok(cross[0].rightIn < 0 && cross[2].rightIn < cross[1].rightIn, JSON.stringify(cross)); // pushed left (north), more farther out
  assert.ok(Math.abs(cross[2].rightIn) > 12, String(cross[2].rightIn));
  // Cold air is thicker: the ball drops lower than the shooter's used to.
  const cold = driftAlong({ tempF: 40, rh: 0, elevFt: 0, windMph: 0, windFrom: 0 }, 180, 90);
  assert.ok(cold[2].upIn < -1, String(cold[2].upIn));
});

test('match weather: the start hour and the hour after, wind averaged as arrows', () => {
  const h: Hourly = {
    time: ['2026-03-14T08:00', '2026-03-14T09:00', '2026-03-14T10:00'],
    temp: [60, 64, 68], rh: [50, 60, 70], wind: [5, 10, 10], windFrom: [0, 350, 10], gust: [8, 14, 18], rain: [0, 10, 40], cloud: [0, 20, 40], elevFt: 60,
  };
  const w = overMatch(h, '2026-03-14T09:00')!;
  assert.equal(w.tempF, 66);
  near(w.windFrom === 0 ? 0 : w.windFrom - 360, 0, 1e-6);
  near(w.windMph, 10, 1e-9);
  assert.equal(w.gustMph, 18);
  assert.equal(w.rainPct, 40);
  assert.equal(overMatch(h, '2026-03-15T09:00'), null);
});

test('our matches: Uprising games with a time, in order', () => {
  const tour = {
    id: 't', name: 'WC', createdAt: 1, updatedAt: 1,
    teams: [{ id: 'u', name: 'Seattle Uprising', ours: true, players: [] }, { id: 'c', name: 'Jungle Cats', players: [] }, { id: 'x', name: 'Xtreme', players: [] }],
    games: [
      { round: 'Bracket A', a: 'c', b: 'u', sa: 0, sb: 0, day: 'Sat', time: '1:30 PM', upcoming: true },
      { round: 'Bracket A', a: 'u', b: 'x', sa: 0, sb: 0, day: 'Fri', time: '9:00 AM', upcoming: true },
      { round: 'Bracket A', a: 'c', b: 'x', sa: 0, sb: 0, day: 'Fri', time: '10:00 AM', upcoming: true },
    ],
  };
  const m = ourMatches(tour, '2026-03-13');
  assert.deepEqual(m.map((x) => x.label), ['Fri 9:00 AM vs Xtreme', 'Sat 1:30 PM vs Jungle Cats']);
  assert.equal(m[1].start, '2026-03-14T13:30');
});

test('a shared field file keeps a good site and drops a bad one', async () => {
  const { cleanSite } = await import('./site.ts');
  assert.deepEqual(cleanSite({ place: { name: 'Kissimmee', lat: 28.3, lon: -81.4, tz: 'America/New_York' }, north: 370, on: 'x' }), {
    place: { name: 'Kissimmee', lat: 28.3, lon: -81.4, tz: 'America/New_York' }, north: 10, on: 'x',
  });
  assert.equal(cleanSite({ place: { lat: 200, lon: 0, tz: 'x' } }), undefined);
  assert.equal(cleanSite({ place: { name: 'A', lat: 1, lon: 1, tz: 'Not/AZone' } })?.place?.tz, 'UTC');
});

test('lanes bend with the match wind, along the lane, only while a match is on', async () => {
  const { windLane, matchWind, laneAz } = await import('./windLane.ts');
  const air = { tempF: 70, rh: 0, elevFt: 0, windMph: 12, windFrom: 180 };
  assert.equal(matchWind({ air, north: 180 }), null); // no match on
  assert.equal(matchWind({ on: 'x', air }), null); // north not set
  const w = matchWind({ on: 'x', air, north: 180 })!;
  // North up the screen, wind from the south blows up: a lane shot to the right (+x) drifts left (up), more at the end.
  const az = laneAz(10, 60, 110, 60);
  assert.equal(az, 90);
  const p = windLane(100, 4, 3, az, w)!;
  assert.ok(p[p.length - 1].side < -2, String(p[p.length - 1].side));
  assert.ok(Math.abs(p[5].side) < Math.abs(p[p.length - 1].side));
  // Shot straight up the screen into that wind: no sideways drift.
  const into = windLane(100, 4, 3, laneAz(50, 100, 50, 0), w)!;
  assert.ok(Math.abs(into[into.length - 1].side) < 1e-6);
});
