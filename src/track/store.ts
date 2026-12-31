import { del, get, set, update } from 'idb-keyval';
import type { Breakout, Match, Tournament, TrackPrefs } from './types';
import { loadLayout } from '../lib/store';
import type { Layout } from '../lib/types';
import { marksOf } from '../lib/marks';
import { FAN } from './runs';
import { dropOldFields } from './oldFields';
import { PRACTICE_ID } from './liveGame';
import { type Span, spansOf } from './sameGame';
import { keepPast, leftOf } from './takenOff';
import { forget, keep, putAll, saving, waitingFor, waitingIn } from './unsaved';

// Everything stays on this device (IndexedDB) so tracking works with no signal.
const K_TOURS = 'track:tournaments';
const K_MATCH_INDEX = 'track:matches';
const K_PREFS = 'track:prefs';
const matchKey = (id: string) => `track:match:${id}`;
const breakoutKey = (layoutId: string) => `track:breakouts:${layoutId}`;

export interface MatchSummary {
  id: string;
  key: string;
  tournamentId: string;
  teamA: string;
  teamB: string;
  scoreA: number;
  scoreB: number;
  points: number;
  staff?: string;
  imported?: boolean;
  updatedAt: number;
  sharedAt?: number;
  createdAt: number;
  dayOnly?: boolean;
  /** When Game over was tapped on this copy (unset = still being scouted). */
  endedAt?: number;
  /** When its points were played, and what was said about other logs: both tell which logs are one game (sameGame.ts). */
  spans?: Span[];
  same?: Match['same'];
  /** Summary format; older summaries lack some of this and are filled in once by listMatches. */
  v?: number;
}


/**
 * Every real tournament. Pass `practice` to include the practice one (screens that open a game by id), and `gone` for what's
 * left of deleted ones, when all that's needed is who was in a game (withNames in takenOff.ts).
 */
export async function loadTournaments(practice = false, gone = false): Promise<Tournament[]> {
  let t = ((await get(K_TOURS)) as Tournament[] | undefined) ?? [];
  // A damaged file brought in before v3.81 left a tournament with no teams list, which every list of teams crashed on.
  if (t.some((x) => !Array.isArray(x.teams))) {
    t = t.map((x) => (Array.isArray(x.teams) ? x : { ...x, teams: [] }));
    await set(K_TOURS, t);
  }
  // Teams added to an event before its layout (Dec 28): once the event has one, that's the tournament's, in Scout too. Until
  // Dec 28 it stayed on the default layout. A game keeps the layout it was scouted on (Match.layoutId).
  if (t.some((x) => !x.layoutId && x.id !== PRACTICE_ID)) {
    const events = await (await import('../events/store.ts')).loadAllEvents();
    t = t.map((x) => {
      const main = x.layoutId ? undefined : events.find((e) => e.tournamentId === x.id)?.layoutIds[0];
      return main ? { ...x, layoutId: main } : x;
    });
  }
  return t.filter((x) => (practice || x.id !== PRACTICE_ID) && (gone || !x.gone)).map(dropOldFields).sort((a, b) => b.updatedAt - a.updatedAt);
}

const scouted = async () => ((await get(K_MATCH_INDEX)) as MatchSummary[] | undefined) ?? [];

export async function saveTournament(t: Tournament): Promise<void> {
  const games = await scouted();
  const { past: _past, ...now } = t;
  await update<Tournament[]>(K_TOURS, (all = []) => {
    const past = keepPast(all.find((x) => x.id === t.id), t, games);
    return [...all.filter((x) => x.id !== t.id), { ...now, ...(past && { past }) }];
  });
}

export async function deleteTournament(id: string): Promise<void> {
  const games = await scouted();
  await update<Tournament[]>(K_TOURS, (all = []) => all.flatMap((t) => (t.id === id ? leftOf(t, games) : [t])));
}

export function summarize(m: Match): MatchSummary {
  let a = 0;
  let b = 0;
  for (const p of m.points) {
    if (p.winner === 'A') a++;
    if (p.winner === 'B') b++;
  }
  return {
    id: m.id,
    key: m.key,
    tournamentId: m.tournamentId,
    teamA: m.teamA,
    teamB: m.teamB,
    scoreA: a,
    scoreB: b,
    points: m.points.filter((p) => p.done).length,
    staff: m.staff,
    imported: m.imported,
    updatedAt: m.updatedAt,
    sharedAt: m.sharedAt,
    createdAt: m.createdAt,
    dayOnly: m.dayOnly,
    endedAt: m.endedAt,
    spans: spansOf(m.points),
    same: m.same,
    v: SUMMARY_V,
  };
}

const SUMMARY_V = 3;

/** Every real match. Pass `practice` to include practice games. */
export async function listMatches(practice = false): Promise<MatchSummary[]> {
  let idx = ((await get(K_MATCH_INDEX)) as MatchSummary[] | undefined) ?? [];
  // Summaries saved in an older format: read those matches once and save fresh summaries.
  if (idx.some((m) => m.v !== SUMMARY_V)) {
    idx = await Promise.all(idx.map(async (s) => (s.v === SUMMARY_V ? s : (await loadMatch(s.id).then((m) => m && summarize(m))) ?? { ...s, v: SUMMARY_V })));
    await set(K_MATCH_INDEX, idx);
  }
  const late = waitingIn<Match>(matchKey(''));
  if (late.length) idx = [...idx.filter((s) => !late.some((m) => m.id === s.id)), ...late.map(summarize)];
  return idx.filter((m) => practice || m.tournamentId !== PRACTICE_ID).sort((a, b) => b.createdAt - a.createdAt);
}

export async function loadMatch(id: string): Promise<Match | undefined> {
  return waitingFor<Match>(matchKey(id)) ?? ((await get(matchKey(id))) as Match | undefined);
}

export async function loadMatches(ids: string[]): Promise<Match[]> {
  const out: Match[] = [];
  for (const id of ids) {
    const m = await loadMatch(id);
    if (m) out.push(m);
  }
  return out;
}

/** A game, and its line in the list. */
const gamePuts = (m: Match) => ({
  [matchKey(m.id)]: m,
  [K_MATCH_INDEX]: (all: MatchSummary[] = []) => [...all.filter((s) => s.id !== m.id), summarize(m)],
});
export const saveMatch = (m: Match): Promise<void> => saving(matchKey(m.id), putAll(gamePuts(m)));
/** Saves the game being scouted. On a device that's out of room it waits (unsaved.ts). Says whether it's in. */
export const keepMatch = (m: Match) => keep(matchKey(m.id), m, gamePuts(m));

export async function deleteMatch(id: string): Promise<void> {
  forget(matchKey(id));
  await del(matchKey(id));
  let tour: string | undefined;
  // In one step, so another game that gets in meanwhile stays in the list.
  await update<MatchSummary[]>(K_MATCH_INDEX, (all = []) => {
    tour = all.find((s) => s.id === id)?.tournamentId;
    return all.filter((s) => s.id !== id);
  });
  // With the last game of a deleted tournament, what was kept of it goes too.
  if (((await get(K_TOURS)) as Tournament[] | undefined)?.some((t) => t.gone && t.id === tour)) await deleteTournament(tour!);
}

/** Whether Play's bots run the one from Plan. The rest of it lives in the layout itself. */
const planAiKey = (layoutId: string) => `track:plan-ai:${layoutId}`;

/** The breakouts drawn in Plan for this layout show up here as one Seattle Uprising breakout. */
export const PLAN_BREAKOUT = 'plan:';
export const isPlanBreakout = (b: { id: string }) => b.id.startsWith(PLAN_BREAKOUT);

/** Plan's runs, and which end they were drawn from: Track's breakouts are kept as if starting on the left. */
function planRuns(l: Layout | undefined) {
  const runs = l ? marksOf(l).filter((m) => m.layer === 'breakout' && m.points.length >= 4).slice(0, 5) : [];
  const fromRight = runs.reduce((n, m) => n + m.points[0], 0) / runs.length > 75;
  return { runs, fx: (x: number) => (fromRight ? 150 - x : x) };
}

/** Plan's shooting lanes, [from x, y, to x, y], from the same end as its breakout. */
export function planLanes(l: Layout): number[][] {
  const { runs, fx } = planRuns(l);
  return runs.length ? marksOf(l).filter((m) => m.layer === 'lane' && m.points.length === 4).map(({ points: [x, y, X, Y] }) => [fx(x), y, fx(X), Y]) : [];
}

async function planBreakout(layoutId: string): Promise<Breakout | null> {
  const l = await loadLayout(layoutId);
  const { runs, fx } = planRuns(l);
  if (!l || !runs.length) return null;
  const slots = runs.map((m, i) => ({
    label: m.name?.trim() || `Runner ${i + 1}`,
    steps: Array.from({ length: m.points.length / 2 }, (_, k) => ({ beat: k + 1, x: fx(m.points[k * 2]), y: m.points[k * 2 + 1] })),
  }));
  return { id: PLAN_BREAKOUT + layoutId, layoutId, name: 'From Plan', slots, ai: await get(planAiKey(layoutId)), updatedAt: l.updatedAt };
}

/**
 * Until v4.92, Teach the AI kept how often the bots run one, as a number, and showed each of its shots as a wide fan unless
 * it had been made narrower or wider. Those still run, and keep their fans.
 */
function fromTeach(b: Breakout): Breakout {
  if (typeof (b.ai as unknown) !== 'number') return b;
  return { ...b, ai: true, slots: b.slots.map((s) => ({ ...s, steps: s.steps.map((t) => (t.shots ? { ...t, shots: t.shots.map((q) => ({ fan: FAN.usual, ...q })) } : t)) })) };
}

/** Saved breakouts for a layout, every team's, plus the one drawn in Plan (ours). */
export async function loadBreakouts(layoutId: string): Promise<Breakout[]> {
  const [saved, plan] = await Promise.all([get(breakoutKey(layoutId)) as Promise<Breakout[] | undefined>, planBreakout(layoutId).catch(() => null)]);
  return [...(plan ? [plan] : []), ...(saved ?? [])].map(fromTeach);
}

export async function saveBreakouts(layoutId: string, list: Breakout[]): Promise<void> {
  // Plan's breakout lives in the layout itself, never in this list.
  await set(breakoutKey(layoutId), list.filter((b) => !isPlanBreakout(b)));
}

/** Whether Play's bots take turns with one. */
export async function saveInTurns(layoutId: string, id: string, ai: Breakout['ai']): Promise<void> {
  if (id.startsWith(PLAN_BREAKOUT)) return set(planAiKey(layoutId), ai);
  await saveBreakouts(layoutId, (await loadBreakouts(layoutId)).map((b) => (b.id === id ? { ...b, ai } : b)));
}

/** Adds a game's breakouts to the saved ones. They wait for room too. */
export const addBreakouts = (layoutId: string, made: Breakout[]) =>
  keep(`${breakoutKey(layoutId)}:${made[0].id}`, made, { [breakoutKey(layoutId)]: (all: Breakout[] = []) => [...all.filter((b) => !made.some((x) => x.id === b.id)), ...made] });

/** A copied field gets the breakouts saved with the first one, as its own. */
export async function copyBreakouts(from: string, to: string): Promise<void> {
  const list = (await loadBreakouts(from)).filter((b) => !isPlanBreakout(b));
  if (list.length) await saveBreakouts(to, list.map((b) => ({ ...b, layoutId: to })));
}

export async function loadPrefs(): Promise<TrackPrefs> {
  return waitingFor<TrackPrefs>(K_PREFS) ?? ((await get(K_PREFS)) as TrackPrefs | undefined) ?? { staff: [] };
}

export const savePrefs = (p: TrackPrefs): Promise<void> => saving(K_PREFS, set(K_PREFS, p));
export const keepPrefs = (p: TrackPrefs) => keep(K_PREFS, p, { [K_PREFS]: p });
