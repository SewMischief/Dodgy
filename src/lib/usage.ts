// Which days Dodgy was opened, which sections were used, and its version, for Goldy's Dodgy use page in Logistics
// (Goldy, Dec 26). Never what anyone writes or draws. App settings says so (DodgyMenu.tsx). Not in Field Day: each
// place that calls used() checks SOLO.
//
// Nothing waits on this and nothing shows if it fails. A day with no signal stays on this device and goes out later.
import { LOGISTICS } from './logistics.ts';
import { RELEASE } from './version.ts';
import { nameTyped } from './whoOpened.ts';

/** The server's list (team-logistics, src/usage.js). It leaves out any it doesn't know. */
export type Section = 'Home' | 'Prep' | 'Scout' | 'Review' | 'Library' | 'Fields' | 'Build' | 'Walk' | 'Plan' | 'Play' | 'Rules' | 'Team' | 'Profile';

export interface Day {
  sections: Section[];
  version: string;
  sent?: boolean;
}
export type Days = Record<string, Day>;

/** Not a "dodgy:" key, so it stays out of backups and never lands on another device. */
export const KEY = 'usage:days';
/** Passing through a page on the way to another one doesn't count. */
const STAY_MS = 3000;
/** The server takes a day up to 14 days late. */
const LATE_DAYS = 14;

const two = (n: number) => String(n).padStart(2, '0');
/** The day on this device's own clock. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** The days with this section added to today, and days too old to send left out. */
export function withUse(days: Days, section: Section, now = new Date(), version = RELEASE): Days {
  const today = dayOf(now);
  const oldest = dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - LATE_DAYS));
  const kept = Object.fromEntries(Object.entries(days).filter(([d]) => d >= oldest));
  const was = kept[today];
  if (was?.version === version && was.sections.includes(section)) return kept;
  return { ...kept, [today]: { version, sections: [...new Set([...(was?.sections ?? []), section])] } };
}

function load(): Days {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Days | null) ?? {};
  } catch {
    return {};
  }
}

/** The name typed on the lock screen, or in Your profile when the lock was opened without one. */
const myName = async () => nameTyped(localStorage) ?? (await (await import('./store')).loadSettings()).myName ?? '';

/** Sends each day that has something new. Sending one twice is safe: the server counts it once. */
export async function sendDays(days: Days, name: string, sent: (day: string, what: Day) => void, ask: typeof fetch = fetch): Promise<void> {
  for (const [day, what] of Object.entries(days)) {
    if (what.sent) continue;
    // Sent as plain text, so the browser doesn't ask the server first. keepalive lets it finish as Dodgy closes.
    const res = await ask(LOGISTICS + 'api/usage', { method: 'POST', body: JSON.stringify({ day, name, version: what.version, sections: what.sections }), keepalive: true, signal: AbortSignal.timeout(20_000) });
    // Refused for good (400, 403) counts as sent, so it isn't tried forever.
    if (res.ok || res.status === 400 || res.status === 403) sent(day, what);
    // 429: that day is full. The others may not be.
    else if (res.status !== 429) return;
  }
}

function send() {
  const days = load();
  if (Object.values(days).every((d) => d.sent)) return;
  void myName()
    .then((name) => sendDays(days, name, (day, what) => {
      // Something may have been added while it was on its way. Then that day goes again.
      const now = load();
      if (now[day]?.version === what.version && now[day].sections.length === what.sections.length) localStorage.setItem(KEY, JSON.stringify({ ...now, [day]: { ...what, sent: true } }));
    }))
    .catch(() => {}); // no signal: it waits
}

let here: Section | undefined;
let timer: number | undefined;
let watching = false;
let held = false;

/**
 * Called as a new version goes in. A request sent at that same moment keeps the old version busy, and the new one can
 * then wait for good. The day is saved here, so it goes out once Dodgy has reopened.
 */
export const holdDays = () => void (held = true);

function count() {
  window.clearTimeout(timer);
  if (!here) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(withUse(load(), here)));
    if (!held) send();
  } catch { /* storage is off or full: nothing is counted */ }
}

const wait = () => {
  window.clearTimeout(timer);
  timer = window.setTimeout(count, STAY_MS);
};

/** Says which section is open. */
export function used(section: Section): void {
  here = section;
  wait();
  if (watching) return;
  watching = true;
  // A Home Screen app stays open for days, so coming back to it counts for that day too.
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? wait() : count()));
  window.addEventListener('online', wait);
}
