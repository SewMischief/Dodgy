// Checks a layout or notes file from someone else before it is saved on this iPad.
// Anything that isn't the right kind of value is dropped, so a broken or odd file can't
// leave a screen that crashes every time it opens. Values are kept as they are otherwise.
import type { LogFix, Match, Player, Team, Tournament } from '../track/types';
import type { EventInfo, LayoutNote, Mark, MarkLayer, NoteAuthor, Orientation, PlacedBunker, Zone } from './types';
import { DEFAULT_LIBRARY, migrateBunkers } from './library';
import { cleanHand } from './marks';
import { cleanAbout } from '../notes/about';
import { cleanSite } from '../weather/site';
import { cleanStartBoxes } from './startBoxes';
import { cleanNameAt } from './nameLabels';
import { PUB_MAX } from './publicNames';

const MAX_ITEMS = 2000;
const MAX_POINTS = 2000;
const MAX_TEXT = 20000;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** A real number within a sane range (no NaN, Infinity, or numbers big enough to hang the 3D view). */
const num = (v: unknown, lim = 100000): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;
const str = (v: unknown, max = 500): string | undefined => (typeof v === 'string' ? v.slice(0, max) : undefined);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, MAX_ITEMS) : []);
const nums = (v: unknown): number[] | null => {
  if (!Array.isArray(v) || v.length > MAX_POINTS) return null;
  return v.every((n) => num(n)) ? (v as number[]) : null;
};
/** Only plain #rgb / #rrggbb / rgb()-style colors. */
const color = (v: unknown, fallback: string): string => (typeof v === 'string' && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(v.trim()) ? v.trim() : fallback);
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

const TYPE_IDS = new Set(DEFAULT_LIBRARY.map((t) => t.id));
const ORIENTATIONS: Orientation[] = ['upright', 'lying', 'onEnd'];
const LAYERS: MarkLayer[] = ['bounce', 'lane', 'breakout'];

export function cleanBunkers(v: unknown): PlacedBunker[] {
  const out: PlacedBunker[] = [];
  for (const b of list(v)) {
    if (!isObj(b) || typeof b.id !== 'string' || typeof b.typeId !== 'string' || !num(b.x) || !num(b.y)) continue;
    const p: PlacedBunker = {
      id: b.id.slice(0, 100),
      typeId: b.typeId.slice(0, 100),
      x: b.x,
      y: b.y,
      rot: num(b.rot) ? b.rot : 0,
      orientation: ORIENTATIONS.includes(b.orientation as Orientation) ? (b.orientation as Orientation) : 'upright',
    };
    if (typeof b.name === 'string') p.name = b.name.slice(0, 200);
    if (typeof b.name2 === 'string') p.name2 = b.name2.slice(0, 200);
    if (typeof b.pub === 'string') p.pub = b.pub.slice(0, PUB_MAX);
    if (cleanNameAt(b.nameAt)) p.nameAt = cleanNameAt(b.nameAt);
    if (b.flip === true) p.flip = true;
    if (b.over === true) p.over = true;
    if (num(b.air, 1)) p.air = b.air;
    if (typeof b.twinId === 'string') p.twinId = b.twinId.slice(0, 100);
    if (b.set === true) p.set = true;
    // Its own colors, plain hex only (the color picker's kind).
    if (isHex(b.body)) p.body = b.body;
    if (isHex(b.cap)) p.cap = b.cap;
    out.push(p);
  }
  // Old bunker names become today's, then anything this app doesn't know is left out.
  return migrateBunkers({ bunkers: out }).bunkers.filter((b) => TYPE_IDS.has(b.typeId));
}

export function cleanZones(v: unknown): Zone[] {
  const out: Zone[] = [];
  for (const z of list(v)) {
    if (!isObj(z) || typeof z.id !== 'string') continue;
    const points = nums(z.points);
    if (!points || points.length < 2 || points.length % 2) continue;
    const zone: Zone = { id: z.id.slice(0, 100), name: str(z.name, 200) ?? '', points, color: color(z.color, '#5aa2ff') };
    if (typeof z.name2 === 'string') zone.name2 = z.name2.slice(0, 200);
    if (cleanNameAt(z.nameAt)) zone.nameAt = cleanNameAt(z.nameAt);
    out.push(zone);
  }
  return out;
}

export function cleanMarks(v: unknown): Mark[] {
  const out: Mark[] = [];
  for (const m of list(v)) {
    if (!isObj(m) || typeof m.id !== 'string' || !LAYERS.includes(m.layer as MarkLayer)) continue;
    const points = nums(m.points);
    if (!points || points.length < 4 || points.length % 2) continue;
    const mark: Mark = { id: m.id.slice(0, 100), layer: m.layer as MarkLayer, points };
    const heights = nums(m.heights);
    if (heights && heights.length === points.length / 2) mark.heights = heights;
    const hand = mark.heights && cleanHand(nums(m.hand), points.length / 2);
    if (hand) mark.hand = hand;
    if (m.lob === true && mark.layer === 'lane') mark.lob = true;
    if (typeof m.name === 'string') mark.name = m.name.slice(0, 200);
    if (m.locked === true) mark.locked = true;
    if (typeof m.by === 'string' && m.by.trim()) mark.by = m.by.trim().slice(0, 60);
    // A clock that's ahead would keep every later change out.
    if (num(m.at, 1e13) && m.at > 0) mark.at = Math.min(m.at, Date.now());
    out.push(mark);
  }
  return out;
}

/** What's drawn, whoever drew it, and locked here or not. */
export const drawnOf = (m: Mark) => JSON.stringify(cleanMarks([{ ...m, by: undefined, locked: undefined, at: undefined }]));
/** Lines that came in a file, remembering how they came. */
export const cameIn = (marks: Mark[]): Mark[] => marks.map((m) => ({ ...m, got: drawnOf(m) }));

export function cleanEvent(v: unknown): EventInfo | undefined {
  if (!isObj(v)) return undefined;
  const e: EventInfo = {};
  for (const k of ['name', 'place', 'start', 'end'] as const) {
    const s = str(v[k], 200);
    if (s !== undefined) e[k] = s;
  }
  const notes = str(v.notes, MAX_TEXT);
  if (notes !== undefined) e.notes = notes;
  return Object.keys(e).length ? e : undefined;
}

function cleanAuthor(v: unknown): NoteAuthor | undefined {
  if (!isObj(v) || typeof v.initials !== 'string') return undefined;
  const a: NoteAuthor = { initials: v.initials.slice(0, 10) };
  if (v.staff === true) a.staff = true;
  const n = typeof v.number === 'number' ? String(v.number) : str(v.number, 10);
  if (n) a.number = n;
  return a;
}

/** Team notes from a file: each needs an id and text; everything else is checked or left out. */
export function cleanNotes(v: unknown): LayoutNote[] {
  const out: LayoutNote[] = [];
  const now = Date.now();
  for (const n of list(v)) {
    if (!isObj(n) || typeof n.id !== 'string' || typeof n.text !== 'string') continue;
    const at = num(n.at, 1e13) ? n.at : now;
    const note: LayoutNote = { id: n.id.slice(0, 100), text: n.text.slice(0, MAX_TEXT), at, team: true };
    if (n.done === true) note.done = true;
    const by = cleanAuthor(n.by);
    if (by) note.by = by;
    const about = cleanAbout(n.about);
    if (about) note.about = about;
    if (num(n.edited, 1e13)) note.edited = n.edited;
    out.push(note);
  }
  return out;
}

/**
 * A whole layout that came inside a tournament or archive file: keeps its id and dates,
 * and checks everything that is drawn. Returns undefined when it isn't a layout at all.
 */
export function cleanLayout<T>(v: T): T | undefined {
  if (!isObj(v) || typeof v.id !== 'string' || !Array.isArray(v.bunkers)) return undefined;
  const now = Date.now();
  const l: Record<string, unknown> = {
    ...v,
    name: str(v.name, 200) ?? 'Imported layout',
    createdAt: num(v.createdAt, 1e13) ? v.createdAt : now,
    updatedAt: num(v.updatedAt, 1e13) ? v.updatedAt : now,
    bunkers: cleanBunkers(v.bunkers),
    zones: cleanZones(v.zones),
    marks: cleanMarks(v.marks),
    notes: cleanNotes(Array.isArray(v.notes) ? v.notes.filter((n) => isObj(n) && n.team === true) : []),
    event: cleanEvent(v.event),
  };
  if (!num(l.air, 1)) delete l.air;
  const bd = v.backdrop;
  const okBackdrop = isObj(bd) && typeof bd.photo === 'string' && ['w', 'h', 'x', 'y', 'ftPerPx', 'rot', 'fade'].every((k) => num(bd[k]));
  if (!okBackdrop) delete l.backdrop;
  const site = cleanSite(v.site);
  if (site) l.site = site;
  else delete l.site;
  const boxes = cleanStartBoxes(v.startBoxes);
  if (boxes) l.startBoxes = boxes;
  else delete l.startBoxes;
  return l as T;
}

const named = (v: unknown): v is Record<string, unknown> & { id: string; name: string } => isObj(v) && typeof v.id === 'string' && typeof v.name === 'string';

const cleanTeams = (v: unknown[]): Team[] => v.filter(named).map((tm) => ({ ...tm, players: list(tm.players).filter(named) as unknown as Player[] }) as Team);

/** A tournament from a file. Undefined when it's damaged: every screen that lists teams would crash on one without them. */
export function cleanTournament(v: unknown): Tournament | undefined {
  if (!named(v) || !Array.isArray(v.teams)) return undefined;
  const t: Record<string, unknown> = {
    ...v,
    teams: cleanTeams(v.teams),
    createdAt: num(v.createdAt, 1e13) ? v.createdAt : Date.now(),
    updatedAt: num(v.updatedAt, 1e13) ? v.updatedAt : Date.now(),
  };
  delete t.had;
  // An event sent is never a deleted one. A log's can be: see importAny in io.ts.
  delete t.gone;
  if (v.past !== undefined) t.past = cleanTeams(list(v.past));
  const got = Object.entries(isObj(v.got) ? v.got : {}).filter((e) => isObj(e[1]) && num(e[1].at, 1e13) && isObj(e[1].players) && Array.isArray(e[1].games) && Object.values(e[1].players).every(Array.isArray));
  if (got.length) t.got = Object.fromEntries(got);
  else delete t.got;
  if (v.scheduleAt !== undefined && !(num(v.scheduleAt, 1e13) && v.scheduleAt <= Date.now() + 86_400_000)) delete t.scheduleAt;
  if (v.games !== undefined) t.games = list(v.games).filter((g) => isObj(g) && typeof g.a === 'string' && typeof g.b === 'string' && num(g.sa) && num(g.sb));
  if (v.brackets !== undefined) t.brackets = list(v.brackets).filter((b) => named(b) && Array.isArray(b.teamIds));
  return t as unknown as Tournament;
}

/** How whole logs are read in the combined game, without anything damaged. */
function cleanFixes(v: unknown): Record<string, LogFix> {
  const text = (x: unknown) => typeof x === 'string';
  return Object.fromEntries(
    Object.entries(isObj(v) ? v : {}).filter((e): e is [string, Record<string, unknown>] => isObj(e[1])).map(([id, f]) => [id, {
      ...(typeof f.off === 'boolean' && { off: f.off }),
      ...(Array.isArray(f.swap) && { swap: f.swap.filter((p) => Array.isArray(p) && p.length === 2 && p.every(text)) }),
      ...(Array.isArray(f.keep) && { keep: f.keep.filter(text) }),
    } as LogFix]),
  );
}

/** A tracked match from a file. Undefined when it's damaged; damaged answers are left out, and the log still counts. */
export function cleanMatch(v: unknown): Match | undefined {
  const texts = ['id', 'key', 'tournamentId', 'teamA', 'teamB'];
  if (!isObj(v) || !texts.every((k) => typeof v[k] === 'string') || !Array.isArray(v.points)) return undefined;
  const whole = v.points.every((p) => isObj(p) && ['lineupA', 'lineupB', 'events', 'beats'].every((k) => Array.isArray(p[k])) && (p.events as unknown[]).every(isObj) && (p.steps === undefined || (isObj(p.steps) && Object.values(p.steps).every(Array.isArray))));
  if (!whole) return undefined;
  const m: Record<string, unknown> = { ...v };
  m.points = (v.points as Record<string, unknown>[]).map((p) => ('startBoxes' in p ? { ...p, startBoxes: cleanStartBoxes(p.startBoxes) } : p));
  if (v.fixes !== undefined) m.fixes = cleanFixes(v.fixes);
  if (v.picks !== undefined) m.picks = Object.fromEntries(Object.entries(isObj(v.picks) ? v.picks : {}).filter(([, x]) => typeof x === 'string'));
  if (v.same !== undefined) m.same = Object.fromEntries(Object.entries(isObj(v.same) ? v.same : {}).filter(([, x]) => isObj(x) && typeof x.yes === 'boolean' && num(x.at, 1e13)));
  return m as unknown as Match;
}
