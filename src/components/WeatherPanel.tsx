import { useEffect, useMemo, useRef, useState } from 'react';
import type { FieldSite, Layout, Settings } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { sunAt } from '../weather/sun';
import { azVec, bearingToAz, compassName, northFromHeading, sunSpotOf } from '../weather/field';
import { driftAlong, type Drift } from '../weather/drift';
import { findPlace, hourly, overMatch, type MatchWeather, type Place } from '../weather/forecast';
import { ourMatches, MATCH_MIN, type MatchSlot } from '../weather/matches';
import { addMinutes, venueMoment } from '../weather/time';
import SunDial from './SunDial';
import { SOLO } from '../lib/solo';
import { Ic, type LineIcon } from '../lib/lineIcons';

/**
 * Weather (list build A3), opened out of the walk's Options card (no new menus, Goldy). It holds the sun and the
 * shadows too (Goldy, Dec 18: "combine them to Weather, and have the sun be a part of it"): the sun is set by hand,
 * or from a date and time. Set up once per field: where it is and which way it lies. Then each of our matches is a
 * weather preset (start to an hour later) that turns on with a tap: real sun and shadows, wind, and shot drift at
 * 50, 100, 150 ft. Field Day (the public field program) has the whole panel too (Goldy, Dec 18, "Full-A Weather"),
 * with any date and time only: it has no teams or events, so no match presets.
 */
export default function WeatherPanel({
  layout,
  onSite,
  settings,
  onSettings,
  shadows,
  onShadows,
  readOnly,
}: {
  layout: Layout;
  onSite?: (s: FieldSite) => void;
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  /** Whether shadows are drawn (2D field, or the 3D walk). */
  shadows: boolean;
  onShadows: (on: boolean) => void;
  readOnly?: boolean;
}) {
  const site = layout.site ?? {};
  const [byTime, setByTime] = useState(() => !!onSite && !!site.on);
  const handSun = (
    <div className="wx-panel">
      <div className="wx-line">
        <button className={'btn toggle' + (shadows ? ' on' : '')} onClick={() => onShadows(!shadows)} aria-pressed={shadows}>
          <span className="dot" />
          Shadows
        </button>
        {onSite && (
          <div className="seg-row wx-seg" role="tablist" aria-label="Set the sun">
            <button className={'btn seg' + (!byTime ? ' on' : '')} role="tab" aria-selected={!byTime} onClick={() => goHand()}>By hand</button>
            <button className={'btn seg' + (byTime ? ' on' : '')} role="tab" aria-selected={byTime} onClick={() => setByTime(true)}>Date & time</button>
          </div>
        )}
      </div>
      {!byTime && <SunDial spot={settings.sun} onChange={(sun) => {
            onSettings({ sun });
            if (!shadows) onShadows(true);
          }} />}
    </div>
  );
  // By hand: the match's weather is let go, and its sun stays where it was as a start.
  const goHand = () => {
    setByTime(false);
    if (site.on && onSite) onSite({ ...site, on: undefined, air: undefined });
  };
  if (!byTime || !onSite) return handSun;
  return <TimePanel layout={layout} onSite={onSite} settings={settings} onSettings={onSettings} readOnly={readOnly} top={handSun} />;
}

function TimePanel({
  layout,
  onSite,
  settings,
  onSettings,
  readOnly,
  top,
}: {
  layout: Layout;
  onSite: (s: FieldSite) => void;
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  readOnly?: boolean;
  top: React.ReactNode;
}) {
  const site = layout.site ?? {};
  const place = site.place;
  const north = site.north;
  const [slots, setSlots] = useState<MatchSlot[]>([]);
  const [wx, setWx] = useState<MatchWeather | null | 'far' | 'off' | 'wait'>('off');
  const [search, setSearch] = useState<Place[] | null>(null);
  const [q, setQ] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);

  // Our scheduled matches at this field's event. Field Day has no teams or events: any date and time only.
  useEffect(() => {
    if (SOLO) return;
    let live = true;
    void (async () => {
      // Loaded only here, so Field Day's build never carries Dodgy's events or scouting.
      const [{ loadEvent }, { loadTournaments }] = await Promise.all([import('../events/store'), import('../track/store')]);
      const ev = layout.eventId ? await loadEvent(layout.eventId) : undefined;
      const tours = await loadTournaments();
      const tour = tours.find((t) => t.id === ev?.tournamentId) ?? tours.find((t) => t.layoutId === layout.id && t.teams.some((x) => x.ours));
      if (live) setSlots(ourMatches(tour, ev?.start ?? layout.event?.start));
    })();
    return () => {
      live = false;
    };
  }, [layout.id, layout.eventId, layout.event?.start]);

  const set = (p: Partial<FieldSite>) => onSite({ ...site, ...p });
  // No match picked: back to the theme's sun.
  const off = () => {
    set({ on: undefined, air: undefined });
    onSettings({ sun: undefined });
  };
  const onStart = site.on ? (slots.find((s) => s.key === site.on)?.start ?? (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(site.on) ? site.on : null)) : null;
  const mid = onStart ? addMinutes(onStart, MATCH_MIN / 2) : null;
  const sky = place && mid ? sunAt(venueMoment(mid, place.tz), place.lat, place.lon) : null;

  // The sun follows the match (needs the place and the field's angle); weather comes from the forecast.
  const sunKey = sky && north !== undefined ? `${Math.round(sky.bearing)},${Math.round(sky.el)},${north}` : '';
  useEffect(() => {
    if (!sky || north === undefined) return;
    const spot = sunSpotOf(sky, north);
    if (settings.sun?.az !== spot.az || settings.sun?.el !== spot.el) onSettings({ sun: spot, sunShadows2d: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sunKey]);
  useEffect(() => {
    if (!place || !onStart) return setWx('off');
    let live = true;
    setWx('wait');
    const day = onStart.slice(0, 10);
    hourly(place.lat, place.lon, day, addMinutes(onStart, MATCH_MIN).slice(0, 10))
      .then((h) => live && setWx(h ? overMatch(h, onStart) : 'far'))
      .catch(() => live && setWx(null));
    return () => {
      live = false;
    };
  }, [place?.lat, place?.lon, onStart]);

  const air = wx && typeof wx === 'object' ? wx : null;
  // Keep the match's air on the field, so the lanes in 2D and 3D bend with its wind (also later, with no signal).
  const kept = air ? { tempF: Math.round(air.tempF), rh: Math.round(air.rh * 100) / 100, elevFt: Math.round(air.elevFt), windMph: Math.round(air.windMph * 10) / 10, windFrom: Math.round(air.windFrom) } : undefined;
  const keptKey = wx === 'wait' ? null : JSON.stringify(kept ?? null);
  useEffect(() => {
    if (keptKey === null || keptKey === JSON.stringify(site.air ?? null)) return;
    set({ air: kept });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keptKey]);
  const drift = useMemo(() => (air && north !== undefined ? { down: driftAlong(air, north, 90), across: driftAlong(air, north, 0) } : null), [air, north]);

  const here = () => {
    setNote('Finding you…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        set({ place: { name: 'Here (this device’s location)', lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5), tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
        setNote(null);
      },
      () => setNote('Location is off for this app. Search the town instead.'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };
  const lookUp = () => {
    if (!q.trim()) return;
    setNote('Searching…');
    findPlace(q.trim())
      .then((r) => {
        setSearch(r);
        setNote(r.length ? null : 'Nothing found.');
      })
      .catch(() => setNote('No signal. Try again later.'));
  };

  const setUp = !!place && north !== undefined;
  const editing = !readOnly && (!setUp || changing);

  return (
    <>
    {top}
    <div className="wx-panel wx-time">
      {site.on && (
        <div className="wx-now">
          {!place ? (
            <div className="wx-note">Set where the field is to get the sun and weather.</div>
          ) : wx === 'wait' ? (
            <div className="wx-note">Getting the forecast…</div>
          ) : wx === 'far' ? (
            <div className="wx-note">Too far out for a forecast (about 16 days). The sun and shadows are set for that time.</div>
          ) : wx === null ? (
            <div className="wx-note">No forecast (no signal?). The sun and shadows are still right.</div>
          ) : air ? (
            <>
              <div className="wx-big">
                {Math.round(air.tempF)}°F · wind {Math.round(air.windMph)} mph from {compassName(air.windFrom)}
                {air.gustMph > air.windMph + 3 ? `, gusts ${Math.round(air.gustMph)}` : ''}
              </div>
              <div className="wx-note">
                Rain {Math.round(air.rainPct)}% · clouds {Math.round(air.cloudPct)}% · humidity {Math.round(air.rh * 100)}%
                {sky ? ` · sun ${Math.round(Math.max(0, sky.el))}° high${sky.el < 3 ? ' (after dark: drawn as daylight)' : ''}` : ''}
              </div>
              {drift ? <DriftTable down={drift.down} across={drift.across} /> : <div className="wx-note">Point north to see how the wind moves shots.</div>}
            </>
          ) : null}
        </div>
      )}

      <FieldDial north={north} onNorth={editing ? (n) => set({ north: n }) : undefined} wind={air} sun={settings.sun && site.on ? settings.sun : undefined} />

      {!SOLO && <div className="wc-head">Our matches (start to +1 hour)</div>}
      <div className="wx-matches">
        {SOLO ? <div className="wc-head">Date and time (the hour after it)</div> : slots.length === 0 && <div className="wx-note">No Uprising match times yet (Schedule). Pick a time instead:</div>}
        {slots.map((s) => (
          <button key={s.key} className={'wx-match' + (site.on === s.key ? ' on' : '')} aria-pressed={site.on === s.key} onClick={() => (site.on === s.key ? off() : set({ on: s.key }))}>
            {s.label}
          </button>
        ))}
        <label className="wx-line">
          <span className="wx-note">{slots.length ? 'Or a time' : 'Time'}</span>
          <input
            type="datetime-local"
            className="text-input slim"
            value={site.on && !slots.some((s) => s.key === site.on) ? site.on : ''}
            onChange={(e) => (e.target.value ? set({ on: e.target.value }) : off())}
          />
        </label>
      </div>

      <div className="wx-line wx-site">
        <span>
          <Ic n="place" /> <b>{place ? place.name : 'Where is this field?'}</b>
          {setUp && <span className="wx-note"> · north set</span>}
        </span>
        {setUp && !readOnly && (
          <button className="wx-small" onClick={() => setChanging(!changing)}>
            {changing ? 'Done' : 'Change'}
          </button>
        )}
      </div>
      {editing && (
        <>
          <div className="wx-line">
            <button className="wx-small" onClick={here}>Here</button>
            <input className="text-input slim wx-q" placeholder="Town" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && lookUp()} />
            <button className="wx-small" onClick={lookUp}>Find</button>
          </div>
          {search && search.length > 0 && (
            <div className="wx-pick">
              {search.map((p) => (
                <button key={`${p.lat},${p.lon}`} className="wx-small" onClick={() => (set({ place: p }), setSearch(null), setQ(''))}>{p.name}</button>
              ))}
            </div>
          )}
          <div className="wx-line">
            <span className="wx-note">North</span>
            <button className="wx-small" onClick={() => north !== undefined && set({ north: (north + 355) % 360 })} disabled={north === undefined}>−5°</button>
            <button className="wx-small" onClick={() => north !== undefined && set({ north: (north + 5) % 360 })} disabled={north === undefined}>+5°</button>
            <Compass onHeading={(h) => set({ north: Math.round(northFromHeading(h)) })} onNote={setNote} />
          </div>
          {north === undefined && <div className="wx-note">Drag the N arrow toward north. Or stand at the left base, point the top of the iPad or iPhone at the far base, and tap Compass.</div>}
        </>
      )}
      {note && <div className="wx-note">{note}</div>}
    </div>
    </>
  );
}

/** The field from above with its north arrow (drag it to turn), the wind, and the sun. */
function FieldDial({ north, onNorth, wind, sun }: { north?: number; onNorth?: (n: number) => void; wind: MatchWeather | null; sun?: { az: number; el: number } }) {
  const W = 300, H = 190, fw = 170, fh = (fw * FIELD_WIDTH) / FIELD_LENGTH, R = 90;
  const ref = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const at = (e: React.PointerEvent) => {
    const b = ref.current!.getBoundingClientRect();
    const dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2);
    if (Math.hypot(dx, dy) > 8) onNorth?.(Math.round((((Math.atan2(dx, dy) * 180) / Math.PI) + 360) % 360));
  };
  const tip = (az: number, r: number) => ({ x: azVec(az).x * r, y: azVec(az).y * r });
  const n = north !== undefined ? tip(north, R) : null;
  // Wind arrow: across the field in the way it blows, longer for stronger wind.
  const blow = wind && north !== undefined ? bearingToAz(wind.windFrom + 180, north) : null;
  const len = wind ? Math.min(120, 30 + wind.windMph * 5) : 0;
  // Sun like the Sun dial: toward the middle = high, toward the rim = low.
  const s = sun ? tip(sun.az, (R * (90 - sun.el)) / 90) : null;
  return (
    <svg
      ref={ref}
      className="wx-dial"
      viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`}
      width={W}
      height={H}
      onPointerDown={(e) => {
        if (!onNorth) return;
        drag.current = e.pointerId;
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        at(e);
      }}
      onPointerMove={(e) => drag.current === e.pointerId && at(e)}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <rect x={-fw / 2} y={-fh / 2} width={fw} height={fh} rx={4} className="wx-field" />
      {Array.from({ length: 14 }, (_, i) => (
        <line key={'v' + i} x1={-fw / 2 + ((i + 1) * fw) / 15} y1={-fh / 2} x2={-fw / 2 + ((i + 1) * fw) / 15} y2={fh / 2} className="wx-grid" />
      ))}
      {Array.from({ length: 11 }, (_, i) => (
        <line key={'h' + i} x1={-fw / 2} y1={-fh / 2 + ((i + 1) * fh) / 12} x2={fw / 2} y2={-fh / 2 + ((i + 1) * fh) / 12} className="wx-grid" />
      ))}
      <line x1={0} y1={-fh / 2} x2={0} y2={fh / 2} className="wx-mid" />
      {blow !== null && (() => {
        const v = azVec(blow);
        const a = { x: -v.x * len / 2, y: -v.y * len / 2 }, b = { x: v.x * len / 2, y: v.y * len / 2 };
        const side = { x: -v.y, y: v.x };
        return (
          <g className="wx-wind">
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
            <path d={`M${b.x + v.x * 10},${b.y + v.y * 10} L${b.x + side.x * 8},${b.y + side.y * 8} L${b.x - side.x * 8},${b.y - side.y * 8}Z`} />
          </g>
        );
      })()}
      {s && <circle cx={s.x} cy={s.y} r={10} className="wx-sun" />}
      {n ? (
        <g className="wx-north">
          <line x1={0} y1={0} x2={n.x * 0.82} y2={n.y * 0.82} />
          <circle cx={n.x} cy={n.y} r={13} />
          <text x={n.x} y={n.y} dominantBaseline="central" textAnchor="middle">N</text>
        </g>
      ) : (
        onNorth && <text y={4} textAnchor="middle" className="wx-hint">Tap toward north</text>
      )}
    </svg>
  );
}

/** Where a shot lands vs a calm 70°F day, at 50, 100, 150 ft, shooting down the field (→) and across (↓). */
function DriftTable({ down, across }: { down: Drift[]; across: Drift[] }) {
  const inch = (v: number) => `${Math.abs(v) < 0.5 ? 0 : Math.round(Math.abs(v))}″`;
  // Sideways moves shown as arrows on the 2D field: shooting → the shooter's right is ↓; shooting ↓ it's ←.
  const cell = (d: Drift, right: LineIcon, left: LineIcon) => (
    <td key={d.dist}>
      <div>{Math.abs(d.rightIn) < 0.5 ? '—' : <><Ic n={d.rightIn > 0 ? right : left} /> {inch(d.rightIn)}</>}</div>
      <div className="wx-note">{Math.abs(d.upIn) < 0.5 ? 'on height' : `${inch(d.upIn)} ${d.upIn > 0 ? 'high' : 'low'}`}</div>
    </td>
  );
  return (
    <table className="wx-drift">
      <thead>
        <tr>
          <th>Shot</th>
          {down.map((d) => (
            <th key={d.dist}>{d.dist} ft</th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th><Ic n="goRight" /> down</th>
          {down.map((d) => cell(d, 'goDown', 'goUp'))}
        </tr>
        <tr>
          <th><Ic n="goDown" /> across</th>
          {across.map((d) => cell(d, 'goLeft', 'goRight'))}
        </tr>
      </tbody>
    </table>
  );
}

type OrientationCtor = { requestPermission?: () => Promise<string> };

/** The iPad's compass: a second of readings while the top edge points down the field. */
function Compass({ onHeading, onNote }: { onHeading: (h: number) => void; onNote: (s: string | null) => void }) {
  const go = async () => {
    const D = (window as unknown as { DeviceOrientationEvent?: OrientationCtor }).DeviceOrientationEvent;
    if (!D) return onNote('No compass on this device. Drag the N arrow instead.');
    if (D.requestPermission && (await D.requestPermission().catch(() => 'denied')) !== 'granted') return onNote('Compass not allowed. Drag the N arrow instead.');
    onNote('Hold still, pointing down the field…');
    let x = 0, y = 0, n = 0;
    const read = (e: DeviceOrientationEvent) => {
      const h = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading ?? (e.absolute && e.alpha !== null ? (360 - e.alpha) % 360 : null);
      if (h === null || h === undefined) return;
      x += Math.sin((h * Math.PI) / 180);
      y += Math.cos((h * Math.PI) / 180);
      n++;
    };
    window.addEventListener('deviceorientation', read);
    window.addEventListener('deviceorientationabsolute' as 'deviceorientation', read);
    window.setTimeout(() => {
      window.removeEventListener('deviceorientation', read);
      window.removeEventListener('deviceorientationabsolute' as 'deviceorientation', read);
      if (!n) return onNote('No compass reading. Drag the N arrow instead.');
      onHeading((((Math.atan2(x, y) * 180) / Math.PI) + 360) % 360);
      onNote('Set from the compass. Nudge ±5° if it looks off.');
    }, 1200);
  };
  return (
    <button className="wx-small" onClick={() => void go()}>
      <Ic n="compass" /> Compass
    </button>
  );
}
