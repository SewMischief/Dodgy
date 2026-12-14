import { norm } from '../lib/names';
import type { Bracket, Game, Team, Tournament } from './types';
import { newId } from '../lib/store';

/**
 * Schedules and scores pasted from pbleagues.com (Select all + Copy on the iPad).
 * Works with a team's roster page (its schedule rows only name the opponent) and with the
 * event's scores page (playoff lines like "Sun 7:30 AM • NXL Pro - Pit 1 … #8 CK Hurricanes 4 #9 …").
 * Teams are matched against the teams already in the tournament.
 */

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const SUNDAY_ROUNDS = ['Round of 16', 'Ocho-finals', 'Quarterfinals', 'Semifinals', 'Third place', 'Final'];

const TIME = /\b(\d{1,2}):(\d{2})\s*([AaPp])\.?\s*[Mm]\b/g;
const DAY = /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\.?,?(?:\s+(\d{1,2})\s+([A-Z][a-z]{2}))?/;

export interface PastedGame {
  round: string;
  day?: string;
  time?: string;
  field?: string;
  a: string; // team id
  b: string;
  sa?: number;
  sb?: number;
}

export interface PastedSchedule {
  games: PastedGame[];
  /** Lines that had a time but where two teams couldn't be found. */
  skipped: number;
  /** For a team's own roster page: the team it belongs to. */
  pageTeam?: string;
}

function roundOf(seg: string): string | undefined {
  const pre = seg.match(/\b([A-H])\s*[·•.\-–]\s*Prelim/i);
  if (pre) return 'Bracket ' + pre[1].toUpperCase();
  const br = seg.match(/\bBracket\s+([A-H])\b/i);
  if (br) return 'Bracket ' + br[1].toUpperCase();
  if (/ocho|octo/i.test(seg)) return 'Ocho-finals';
  if (/round of 16/i.test(seg)) return 'Round of 16';
  if (/quarter/i.test(seg)) return 'Quarterfinals';
  if (/semi/i.test(seg)) return 'Semifinals';
  if (/third|3rd place|consolation/i.test(seg)) return 'Third place';
  if (/\bfinals?\b/i.test(seg)) return 'Final';
  if (/prelim/i.test(seg)) return 'Prelims';
  return undefined;
}

/** All known team names found in the text, in order, without overlaps (longest names first). */
function findTeams(seg: string, teams: Team[]): Array<{ id: string; at: number; end: number }> {
  const low = seg.toLowerCase();
  const taken: Array<[number, number]> = [];
  const hits: Array<{ id: string; at: number; end: number }> = [];
  const named = teams.filter((t) => t.name.trim().length > 1).sort((a, b) => b.name.length - a.name.length);
  for (const t of named) {
    const n = t.name.trim().toLowerCase();
    let from = 0;
    for (;;) {
      const at = low.indexOf(n, from);
      if (at < 0) break;
      from = at + n.length;
      const end = at + n.length;
      // Whole words only.
      if (/[a-z0-9]/.test(low[at - 1] ?? '') || /[a-z0-9]/.test(low[end] ?? '')) continue;
      if (taken.some(([s, e]) => at < e && end > s)) continue;
      taken.push([at, end]);
      hits.push({ id: t.id, at, end });
    }
  }
  return hits.sort((a, b) => a.at - b.at);
}

/** Plain scores: numbers that aren't seeds (#8), places (10th), dates or times. */
function scoresIn(text: string): number[] {
  const clean = text
    .replace(TIME, ' ')
    .replace(/#\s*\d+/g, ' ')
    .replace(/\b\d+\s*(st|nd|rd|th)\b/gi, ' ')
    .replace(/\bpit\s*\d+/gi, ' ')
    .replace(/\b\d{1,2}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*/gi, ' ');
  return [...clean.matchAll(/(?<![\d:.])\b(\d{1,2})\b(?![\d:])/g)].map((m) => Number(m[1]));
}

export function parseSchedule(text: string, tour: Tournament): PastedSchedule {
  // Round headings ("Ocho-Finals", "Semifinals") sit on their own line above their games.
  const headings: Array<{ at: number; round: string }> = [];
  let flat = '';
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/\t+/g, '  ').trim();
    if (!line) continue;
    const r = line.length <= 30 && !/\d:\d\d/.test(line) && !findTeams(line, tour.teams).length ? roundOf(line) : undefined;
    if (r && r !== 'Prelims') {
      headings.push({ at: flat.length, round: r });
      flat += ' '.repeat(line.length) + '  ';
    } else flat += line + '  ';
  }
  const times = [...flat.matchAll(TIME)];
  // The team whose roster page this is: named near the top, before any game.
  const head = flat.slice(0, times[0]?.index ?? flat.length);
  const headTeams = findTeams(head, tour.teams);
  const pageTeam = /home\s*town/i.test(head) && headTeams.length ? headTeams[0].id : undefined;

  const out: PastedSchedule = { games: [], skipped: 0, pageTeam };
  let lastRound: string | undefined;
  let lastDay: string | undefined;
  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const start = t.index ?? 0;
    // The day usually sits just before the time ("Thu, 12 Nov  9:30 AM" or "Sun 7:30 AM").
    const before = flat.slice(Math.max(0, start - 18), start);
    let end = flat.length;
    if (i + 1 < times.length) {
      const next = times[i + 1].index ?? flat.length;
      const gap = flat.slice(Math.max(start + 1, next - 18), next);
      const dn = gap.match(DAY);
      end = dn?.index !== undefined ? Math.max(start + 1, next - 18) + dn.index : next;
    }
    const seg = flat.slice(start, end);
    const dm = before.match(DAY) ?? seg.match(DAY);
    const day = dm ? dm[1] + (dm[2] ? `, ${dm[2]} ${dm[3]}` : '') : lastDay;
    lastDay = day;
    const hr = Number(t[1]);
    const time = `${hr}:${t[2]} ${t[3].toUpperCase()}M`;
    const fm = seg.match(/(?:•\s*)?((?:NXL[^•\n]{0,30}?)?(?:Field|Pit)\s*\w+)/i) ?? seg.match(/\b(NXL [A-Z][\w-]*(?: [A-Z][\w-]*)?)/);
    const field = fm ? fm[1].replace(/\s+/g, ' ').trim() : undefined;
    const inline = seg.match(/\b([A-H])\s*[·•.\-–]\s*Prelim/i) ?? seg.match(/\bBracket\s+([A-H])\b/i);
    const heading = headings.filter((h) => h.at < start).pop()?.round;
    const round = inline ? 'Bracket ' + inline[1].toUpperCase() : heading ?? lastRound;
    if (round) lastRound = round;

    let found = findTeams(seg, tour.teams).filter((h, k, arr) => arr.findIndex((x) => x.id === h.id) === k);
    if (pageTeam && found.length === 1 && found[0].id !== pageTeam) found = [{ id: pageTeam, at: -1, end: -1 }, found[0]];
    if (found.length < 2) {
      out.skipped++;
      continue;
    }
    const [A, B] = found;
    let sa: number | undefined;
    let sb: number | undefined;
    if (A.at < 0) {
      // Roster page rows: "… Opponent  7  1": our score first.
      const sc = scoresIn(seg.slice(B.end));
      if (sc.length >= 2) [sa, sb] = sc;
    } else {
      const sA = scoresIn(seg.slice(A.end, B.at));
      const sB = scoresIn(seg.slice(B.end));
      if (sA.length && sB.length) {
        sa = sA[sA.length - 1];
        sb = sB[0];
      } else if (sB.length >= 2) [sa, sb] = sB;
    }
    out.games.push({ round: round ?? 'Prelims', day, time, field, a: A.id, b: B.id, sa, sb });
  }
  return out;
}

const pairKey = (round: string, a: string, b: string) => `${norm(round)}|${[a, b].sort().join('|')}`;

/**
 * Adds pasted games to the tournament: a game already there (same round and teams) gets the new
 * time, field and score; new games are added; brackets are created and filled from the rounds.
 */
export function mergeSchedule(tour: Tournament, pasted: PastedGame[]): { tour: Tournament; added: number; updated: number } {
  const games: Game[] = [...(tour.games ?? [])];
  let added = 0;
  let updated = 0;
  for (const p of pasted) {
    const key = pairKey(p.round, p.a, p.b);
    const i = games.findIndex((g) => pairKey(g.round, g.a, g.b) === key && (!g.time || !p.time || g.time === p.time));
    const scored = p.sa !== undefined && p.sb !== undefined;
    if (i >= 0) {
      const g = games[i];
      const flip = g.a !== p.a;
      games[i] = {
        ...g,
        day: p.day ?? g.day,
        time: p.time ?? g.time,
        field: p.field ?? g.field,
        ...(scored ? { sa: flip ? p.sb! : p.sa!, sb: flip ? p.sa! : p.sb!, upcoming: undefined } : {}),
      };
      updated++;
    } else {
      games.push({ round: p.round, a: p.a, b: p.b, sa: p.sa ?? 0, sb: p.sb ?? 0, day: p.day, time: p.time, field: p.field, upcoming: scored ? undefined : true });
      added++;
    }
  }
  return { tour: { ...tour, games, brackets: bracketsFromGames(tour.brackets ?? [], games) }, added, updated };
}

/** Makes sure every round in the games has a bracket holding its teams. Never removes anyone. */
export function bracketsFromGames(brackets: Bracket[], games: Game[]): Bracket[] {
  const out = brackets.map((b) => ({ ...b, teamIds: [...b.teamIds] }));
  for (const g of games) {
    if (g.round === 'Prelims') continue;
    let b = out.find((x) => norm(x.name) === norm(g.round));
    if (!b) {
      b = { id: newId(), name: g.round, kind: /^bracket /i.test(g.round) ? 'prelim' : 'sunday', teamIds: [] };
      out.push(b);
    }
    for (const id of [g.a, g.b]) {
      if (b.teamIds.includes(id)) continue;
      // One prelim bracket per team.
      if (b.kind === 'prelim' && out.some((x) => x.kind === 'prelim' && x !== b && x.teamIds.includes(id))) continue;
      b.teamIds.push(id);
    }
  }
  return out;
}

/** Sort key: day of the week, then time. Games without a day go last. */
export function whenKey(g: Game): number {
  const d = g.day ? DAYS.findIndex((x) => g.day!.startsWith(x)) : -1;
  const m = g.time?.match(/(\d{1,2}):(\d{2})\s*([AP])M/i);
  let min = 0;
  if (m) {
    min = (Number(m[1]) % 12) * 60 + Number(m[2]);
    if (m[3].toUpperCase() === 'P') min += 720;
  }
  return (d < 0 ? 9 : d) * 2000 + min;
}
