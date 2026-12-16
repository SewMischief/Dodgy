// Weather from Open-Meteo (open-meteo.com): free, no key, no account (Goldy: never paid APIs or keys).
// Forecasts reach about 16 days ahead; past that, only the sun is known. Answers are kept on the device for an hour,
// so a match can be looked at again with no signal.

import type { MatchAir } from './drift.ts';

export interface Place {
  name: string;
  lat: number;
  lon: number;
  tz: string;
}

/** Search a town or venue name. */
export async function findPlace(q: string): Promise<Place[]> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error('Place search failed');
  const j = (await r.json()) as { results?: Array<{ name: string; admin1?: string; country_code?: string; latitude: number; longitude: number; timezone: string }> };
  return (j.results ?? []).map((p) => ({ name: [p.name, p.admin1, p.country_code].filter(Boolean).join(', '), lat: p.latitude, lon: p.longitude, tz: p.timezone }));
}

export interface Hourly {
  /** Venue clock, "YYYY-MM-DDTHH:00". */
  time: string[];
  temp: number[];
  rh: number[];
  wind: number[];
  windFrom: number[];
  gust: number[];
  rain: number[];
  cloud: number[];
  /** Ground height, ft. */
  elevFt: number;
}

const HOURLY = 'temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation_probability,cloud_cover';
const KEEP_MS = 3600_000;

/** Hourly weather for the venue's days `from` to `to` (YYYY-MM-DD). null when the dates are past the forecast's reach. */
export async function hourly(lat: number, lon: number, from: string, to: string): Promise<Hourly | null> {
  const key = `dodgy:wx:${lat.toFixed(3)},${lon.toFixed(3)}:${from}:${to}`;
  const kept = localStorage.getItem(key);
  if (kept) {
    const { at, data } = JSON.parse(kept) as { at: number; data: Hourly | null };
    if (Date.now() - at < KEEP_MS || !navigator.onLine) return data;
  }
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=${HOURLY}` +
    `&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=auto&start_date=${from}&end_date=${to}`;
  const r = await fetch(url);
  let data: Hourly | null = null;
  if (r.ok) {
    const j = (await r.json()) as { elevation: number; hourly: Record<string, number[] & string[]> };
    const h = j.hourly;
    data = {
      time: h.time,
      temp: h.temperature_2m,
      rh: h.relative_humidity_2m,
      wind: h.wind_speed_10m,
      windFrom: h.wind_direction_10m,
      gust: h.wind_gusts_10m,
      rain: h.precipitation_probability,
      cloud: h.cloud_cover,
      elevFt: j.elevation / 0.3048,
    };
  } else if (r.status !== 400) throw new Error('Weather failed');
  localStorage.setItem(key, JSON.stringify({ at: Date.now(), data }));
  return data;
}

export interface MatchWeather extends MatchAir {
  gustMph: number;
  rainPct: number;
  cloudPct: number;
}

/** The weather over a match: its start hour to an hour later (matches last about an hour, Goldy). */
export function overMatch(h: Hourly, start: string): MatchWeather | null {
  const hour = start.slice(0, 13) + ':00';
  const i = h.time.indexOf(hour);
  if (i < 0) return null;
  const idx = [i, Math.min(h.time.length - 1, i + 1)];
  const avg = (a: number[]) => idx.reduce((s, k) => s + (a[k] ?? 0), 0) / idx.length;
  // Wind direction averages as arrows, so 350° and 10° give north, not south.
  let x = 0, y = 0;
  for (const k of idx) {
    x += h.wind[k] * Math.sin((h.windFrom[k] * Math.PI) / 180);
    y += h.wind[k] * Math.cos((h.windFrom[k] * Math.PI) / 180);
  }
  return {
    tempF: avg(h.temp),
    rh: avg(h.rh) / 100,
    elevFt: h.elevFt,
    windMph: avg(h.wind),
    windFrom: ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360,
    gustMph: Math.max(...idx.map((k) => h.gust[k] ?? 0)),
    rainPct: Math.max(...idx.map((k) => h.rain[k] ?? 0)),
    cloudPct: avg(h.cloud),
  };
}
