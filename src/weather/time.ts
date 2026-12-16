// Match times are the venue's own clock ("Sat 9:00 AM"). These turn them into real moments, using the
// venue's time zone name (from the place search or the device), so the sun is right even across time zones.

/** Minutes the zone is ahead of UTC at that moment. */
export function zoneOffset(tz: string, utcMs: number): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(utcMs))
      .map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUtc - utcMs) / 60000);
}

/** "2026-03-14T09:00" on the venue's clock, as a real moment. */
export function venueMoment(local: string, tz: string): Date {
  const [d, t = '00:00'] = local.split('T');
  const [y, m, day] = d.split('-').map(Number);
  const [h, mi] = t.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, day, h, mi);
  let at = guess - zoneOffset(tz, guess) * 60000;
  at = guess - zoneOffset(tz, at) * 60000;
  return new Date(at);
}

/** "9:00 AM" or "1:30 pm" → "09:00" / "13:30". */
export function to24(time: string): string | null {
  const m = time.match(/(\d{1,2}):(\d{2})\s*([AaPp])?/);
  if (!m) return null;
  let h = +m[1] % 12;
  if (!m[3]) h = +m[1];
  else if (/p/i.test(m[3])) h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The date of a weekday ("Sat") in an event that starts on `start` (YYYY-MM-DD): the first one on or after it. */
export function dateOfDay(start: string, day: string): string | null {
  const want = DAYS.findIndex((d) => day.toLowerCase().startsWith(d.toLowerCase()));
  const [y, m, d] = start.split('-').map(Number);
  if (want < 0 || !y || !m || !d) return null;
  const s = new Date(Date.UTC(y, m - 1, d));
  s.setUTCDate(s.getUTCDate() + ((want - s.getUTCDay() + 7) % 7));
  return s.toISOString().slice(0, 10);
}

/** Adds minutes to "YYYY-MM-DDTHH:MM" (clock math only). */
export function addMinutes(local: string, min: number): string {
  const [d, t] = local.split('T');
  const [y, m, day] = d.split('-').map(Number);
  const [h, mi] = t.split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, day, h, mi + min)).toISOString().slice(0, 16);
}
