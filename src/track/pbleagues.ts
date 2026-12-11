import { parseRoster } from './TournamentScreen';

/** What we could read out of text copied from a pbleagues.com team roster page. */
export interface PastedRoster {
  team: string;
  home: string;
  players: Array<{ name: string; number: string }>;
  coaches: string[];
  staff: string[];
}

type Role = 'players' | 'coaches' | 'staff';

// Words from the page around the roster that look like names but aren't.
const JUNK = new Set(
  [
    'name surname', 'checked in', 'reg fee', 'home town', 'home field', 'team website', 'legacy roster page', 'legacy team page',
    'promoter information', 'contact us', 'my profile', 'my teams', 'create account', 'sign in', 'log in', 'team events',
    'past events', 'registration date', 'pb leagues', 'nxl pro', 'pro x ball', 'semi pro', 'division', 'schedule',
  ].map((s) => s.replace(/[^a-z ]/g, '')),
);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();

function looksLikeName(cell: string): boolean {
  if (cell.length < 3 || cell.length > 40) return false;
  if (!/^[\p{L}][\p{L}'’.\- ]*[\p{L}.]$/u.test(cell)) return false;
  if (!/\s/.test(cell)) return false; // first and last name
  return !JUNK.has(norm(cell));
}

/** A row from the game schedule (times, rounds, fields) ends the roster. */
const scheduleRow = (line: string) => /\b\d{1,2}:\d{2}\b|prelims|semis|finals|\b(mon|tue|wed|thu|fri|sat|sun)\b,/i.test(line);

/**
 * Reads a roster page that was copied with Select all + Copy on the iPad.
 * The page has Coaches (n), Players (n) and Staff (n) tables with a Role column.
 * Plain lists ("12 John Smith", one per line) also work: they all become players.
 */
export function parsePbLeagues(text: string): PastedRoster {
  const out: PastedRoster = { team: '', home: '', players: [], coaches: [], staff: [] };
  const lines = text.replace(/\r/g, '').split('\n').map((l) => l.trim());
  const limits: Partial<Record<Role, number>> = {};
  let section: Role | null = null;
  let sawSections = false;
  let lastNameLike = '';
  const seen = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cells = line.split(/\t| {2,}/).map((c) => c.trim()).filter(Boolean);
    const head = line.match(/^(coaches|players|staff)\s*\((\d+)\)/i);
    if (head) {
      section = head[1].toLowerCase() as Role;
      limits[section] = Number(head[2]);
      sawSections = true;
      continue;
    }
    if (/^home\s*town/i.test(line)) {
      const rest = line.replace(/^home\s*town:?/i, '').trim();
      out.home = rest || lines.slice(i + 1).find((l) => l) || '';
      if (!out.team && lastNameLike) out.team = lastNameLike;
      continue;
    }
    if (sawSections && scheduleRow(line)) {
      section = null;
      continue;
    }
    // The team name is the heading just above "Home Town".
    if (!sawSections && cells[0].length <= 40 && /\p{L}/u.test(cells[0]) && !JUNK.has(norm(cells[0]))) lastNameLike = cells[0];
    // The role column, when the row came through on one line.
    const roleCell = cells.find((c) => /^(player|coach|staff)$/i.test(c));
    const role: Role | null = roleCell ? ((roleCell.toLowerCase() === 'coach' ? 'coaches' : roleCell.toLowerCase() === 'staff' ? 'staff' : 'players') as Role) : section;
    const name = cells.find(looksLikeName);
    if (!name) continue;
    if (!role) continue;
    const list = role === 'players' ? out.players.map((p) => p.name) : out[role];
    const limit = limits[role];
    if (limit !== undefined && list.length >= limit) continue;
    const key = role + ':' + norm(name);
    if (seen.has(key)) continue;
    seen.add(key);
    if (role === 'players') out.players.push({ name, number: '' });
    else out[role].push(name);
  }

  // Not a PBLeagues page: treat it as a plain list of players.
  if (!sawSections && out.players.length + out.coaches.length + out.staff.length === 0) {
    out.players = parseRoster(text).filter((p) => p.name.length > 1);
  }
  return out;
}
