// Broadcast time (Plan B step 3): a point can carry its time in the game's stream (like YouTube 1:23:45), typed or
// pasted, so Review can open the video at that moment. Pure helpers, no network.

/** Seconds from "1:23:45", "83:45", "5025", "1h23m45s", or a link with ?t= / &t= / #t=. Undefined if unreadable. */
export function parseStreamTime(text: string): number | undefined {
  const s = text.trim();
  if (!s) return undefined;
  const t = /[?&#]t=([0-9hms:]+)/i.exec(s);
  const v = (t ? t[1] : s).toLowerCase();
  if (/^\d+$/.test(v)) return Number(v);
  const hms = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(v);
  if (hms && (hms[1] || hms[2] || hms[3])) return Number(hms[1] ?? 0) * 3600 + Number(hms[2] ?? 0) * 60 + Number(hms[3] ?? 0);
  const parts = v.split(':');
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return undefined;
  const n = parts.map(Number);
  if (n.slice(1).some((x) => x > 59)) return undefined;
  return n.reduce((a, x) => a * 60 + x, 0);
}

/** 5025 → "1:23:45", 225 → "3:45". */
export function fmtStreamTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const two = (x: number) => String(x).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** The video link set to start at `sec`. YouTube links get t=…s; any other link gets #t=… (a media fragment). */
export function videoAt(url: string, sec: number): string | undefined {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return undefined;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return undefined;
  if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$/i.test(u.hostname)) {
    u.searchParams.set('t', `${Math.floor(sec)}s`);
    u.hash = '';
  } else u.hash = `t=${Math.floor(sec)}`;
  return u.toString();
}
