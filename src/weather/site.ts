// Checks a field's site when it comes in from a shared file (list build A3).
import type { FieldSite } from '../lib/types';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, lim: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;

/** The field's place, angle, and match weather pick (list build A3). */
export function cleanSite(v: unknown): FieldSite | undefined {
  if (!isObj(v)) return undefined;
  const out: FieldSite = {};
  const p = v.place;
  if (isObj(p) && num(p.lat, 90) && num(p.lon, 180) && typeof p.tz === 'string') {
    let tz = p.tz.slice(0, 60);
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
    } catch {
      tz = 'UTC';
    }
    out.place = { name: typeof p.name === 'string' ? p.name.slice(0, 120) : 'Field', lat: p.lat, lon: p.lon, tz };
  }
  if (typeof v.north === 'number' && Number.isFinite(v.north)) out.north = ((v.north % 360) + 360) % 360;
  if (typeof v.on === 'string' && v.on) out.on = v.on.slice(0, 200);
  const a = v.air;
  if (isObj(a) && num(a.tempF, 200) && num(a.rh, 1) && num(a.elevFt, 30000) && num(a.windMph, 200) && num(a.windFrom, 360))
    out.air = { tempF: a.tempF, rh: Math.abs(a.rh), elevFt: a.elevFt, windMph: Math.abs(a.windMph), windFrom: a.windFrom };
  return Object.keys(out).length ? out : undefined;
}
